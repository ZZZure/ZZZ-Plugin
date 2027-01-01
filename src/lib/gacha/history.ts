import { rememberBanners } from '../poolHistory.js'
import type { Mys } from '#interface'
import { gacha_type_meta_data_ck, type GachaType } from './const.js'

// 活动接口的卡池编号与链接中的 gacha_type 不同。
const channels: Record<GachaType, number> = {
  独家频段: 2, 独家重映: 102, 音擎频段: 3, 音擎回响: 103, 常驻频段: 1, 邦布频段: 5
}
export const poolNames = Object.keys(channels) as GachaType[]
const kinds = { ItemType_Avatar: '代理人', ItemType_Weapon: '音擎', ItemType_Bangboo: '邦布' }

export type GachaItem = Pick<Mys.Gacha['list'][number], 'item_id' | 'name' | 'item_type' | 'time' | 'region_time_zone'>
export interface HistoryHit {
  sort: number
  count: number
  up: boolean
  item: GachaItem
}
export interface HistoryPool {
  count: number
  pity: number
  hits: HistoryHit[] // 按累计抽数升序，允许同秒同物品多次出金
}
export type GachaHistory = Partial<Record<GachaType, HistoryPool>>

interface Stat {
  gacha_type: string
  total_count: string
  s_count: string
  up_count: string
  next_s_cur_times: number
  has_data_vers: string[]
}
interface OfficialRecord {
  sort: string
  count: string
  is_up: boolean
  record_time: string
  rarity: string
  item_type: keyof typeof kinds
  item_id: string
  name: string
}
interface Responses {
  index: { cur_ver: string, type_stats: Stat[] }
  cur_pool_stat: { list: { gacha_type: string, version: string, cur_records: OfficialRecord[] }[] }
  hist_pool_stat: Responses['cur_pool_stat']
}

export type ReadHistory = <K extends keyof Responses>(method: K, params?: Record<string, string>) => Promise<Responses[K]>

/** 仅向国服官方活动域名发送当前 UID 绑定的 Cookie，不跟随重定向。 */
export function historyClient(uid: string, cookie: string): ReadHistory {
  let lastRequest = 0
  return async (method, params) => {
    const wait = lastRequest + 350 - Date.now()
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait))
    lastRequest = Date.now()
    const url = new URL('https://act-api-takumi.mihoyo.com/event/nap_gacha_record/api/zzz/' + method)
    url.search = new URLSearchParams({ uid, region: 'prod_gf_cn', ...params }).toString()
    const response = await fetch(url, {
      headers: { Cookie: cookie, Accept: 'application/json', Referer: 'https://act.mihoyo.com/', Origin: 'https://act.mihoyo.com' },
      signal: AbortSignal.timeout(6000), redirect: 'error'
    })
    if (!response.ok) throw new Error('调频历史请求失败')
    const result = await response.json()
    if (result?.retcode !== 0 || !result.data) throw new Error('调频历史暂不可用')
    if (method === 'cur_pool_stat' && Array.isArray(result.data.list)) {
      await rememberBanners(result.data.list).catch(() => logger.debug('[ZZZ-Plugin] 卡池展示数据缓存不可用'))
    }
    return result.data
  }
}

function integer(raw: string | number) {
  if (!/^\d+$/.test(String(raw)) || !Number.isSafeInteger(Number(raw))) throw new Error('调频历史数值异常')
  return Number(raw)
}

function parseHit(record: OfficialRecord): HistoryHit {
  const item_type = kinds[record.item_type]
  const timestamp = integer(record.record_time)
  if (record.rarity !== 'S' || !timestamp || !item_type || !record.name || !record.item_id || typeof record.is_up !== 'boolean') {
    throw new Error('出金记录字段不完整')
  }
  return {
    sort: integer(record.sort), count: integer(record.count), up: record.is_up,
    item: {
      item_id: String(record.item_id), name: record.name, item_type, region_time_zone: 8,
      time: new Date((timestamp + 8 * 3600) * 1000).toISOString().slice(0, 19).replace('T', ' ')
    }
  }
}

async function loadPool(read: ReadHistory, name: GachaType, version: string, stat: Stat, previous?: HistoryPool) {
  const count = integer(stat.total_count)
  const pity = integer(stat.next_s_cur_times)
  const expected = integer(stat.s_count)
  const limited = name !== '常驻频段' && name !== '邦布频段'
  const up = limited ? integer(stat.up_count) : 0
  if (count < (previous?.count ?? 0) || expected < (previous?.hits.length ?? 0) || pity > count) {
    throw new Error('调频历史发生回退')
  }

  // 只有各段抽数、累计位置、出金数量、UP 数与垫抽全部吻合，才替换已有数据。
  const records = new Map(previous?.hits.map(hit => [hit.sort, hit]))
  function complete(): HistoryPool | undefined {
    if (records.size !== expected) return
    const hits = [...records.values()].sort((a, b) => a.sort - b.sort)
    if (limited && hits.filter(hit => hit.up).length !== up) return
    let position = 0
    for (const hit of hits) {
      if (!hit.count || position + hit.count !== hit.sort) return
      position = hit.sort
    }
    if (position + pity === count) return { count, pity, hits }
  }
  // 出金数未变时仅更新垫抽。跨版本补拉时，从最近一页开始，直到与本地历史衔接。
  const cached = complete()
  if (cached) return previous?.count === count ? previous : cached
  const versions = stat.has_data_vers.filter(v => v !== version)
  const gacha_type = String(channels[name])
  function collect(page: Responses['cur_pool_stat']) {
    for (const group of page.list) {
      if (group.gacha_type !== stat.gacha_type) throw new Error('调频历史卡池不一致')
      // cur_item_list 是卡池展示内容，只有 cur_records 是玩家抽到的物品。
      for (const entry of group.cur_records) {
        const hit = parseHit(entry)
        const old = records.get(hit.sort)
        if (old && (old.item.item_id !== hit.item.item_id || old.item.time !== hit.item.time || old.count !== hit.count)) {
          throw new Error('同一抽次的出金记录冲突')
        }
        records.set(hit.sort, hit)
      }
    }
    return complete()
  }
  let result = collect(await read('cur_pool_stat', { gacha_type }))
  for (let offset = 0; !result && offset < versions.length; offset += 8) {
    const vers = versions.slice(offset, offset + 8).join(',')
    result = collect(await read('hist_pool_stat', { gacha_type, vers }))
  }
  if (result) return result
  throw new Error('出金记录与总览不一致')
}

export async function fetchHistory(read: ReadHistory, previous: GachaHistory) {
  const { cur_ver, type_stats } = await read('index')
  if (!cur_ver || !Array.isArray(type_stats) || !type_stats.length) throw new Error('调频总览不可用')
  const pools = { ...previous }
  const failed: GachaType[] = []
  for (const name of poolNames) {
    const stat = type_stats.find(row => row.gacha_type === gacha_type_meta_data_ck[name][0])
    try {
      if (!stat) throw new Error('调频总览缺少卡池')
      pools[name] = await loadPool(read, name, cur_ver, stat, previous[name])
    } catch {
      failed.push(name)
    }
  }
  return { pools, failed }
}
