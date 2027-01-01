import type MysZZZApi from './mysapi.js'
import type { Config, ZZZ } from '#interface'
import {
  gacha_type_meta_data,
  gacha_type_meta_data_ck,
  item_type_ck,
  rarity_ck,
  type GachaType,
} from './gacha/const.js'
import { getZZZGachaLogByAuthkey } from './gacha/core.js'
import { getGachaLog, saveGachaLog, getGachaHistory, saveGachaHistory } from './db.js'
import { historyClient, poolNames } from './gacha/history.js'
import { syncGacha } from './gacha/sync.js'
import { sleep } from '../utils/time.js'

/** 群聊中的抽卡链接导入权限，不影响私聊和绑定账号更新。 */
export function gachaLinkAllowed(config: Config.gacha, group: number | string) {
  const list = config.allow_group ? config.black_list : config.white_list
  const listed = list?.some(id => String(id) === String(group)) ?? false
  return config.allow_group ? !listed : listed
}

type Pulls = ZZZ.DBMap['gacha'][GachaType]

/** 两种接口都是从新到旧分页，接口进度不同时，首条旧记录可能出现在本地列表中间。 */
async function updateDetails(
  uid: string, names: GachaType[], types: Record<GachaType, string[]>,
  read: (type: string, page: number, endId: string) => Promise<Pulls>
) {
  const data = getGachaLog(uid) ?? {} as ZZZ.DBMap['gacha']
  const count: Partial<Record<GachaType, number>> = {}
  for (const name of names) {
    const previous = data[name] ?? []
    const saved = new Set(previous.map(item => String(item.id)))
    const seen = new Set<string>()
    const added: Pulls = []
    for (const type of types[name]) {
      let endId = '0'
      const cursors = new Set([endId])
      pages: for (let page = 1; ; page++) {
        const list = await read(type, page, endId)
        if (!list.length) break
        for (const item of list) {
          if (String(item.uid) !== String(uid)) throw new Error('抽卡记录与链接中的角色不一致，已取消更新')
          if (!item.id || typeof item.time !== 'string' || !item.time || !item.rank_type) {
            throw new Error('抽卡记录字段不完整，已取消更新')
          }
          const id = String(item.id)
          if (saved.has(id)) break pages
          // 同页或跨页的重复行只跳过该行，继续读取尚未收录的记录。
          if (seen.has(id)) continue
          seen.add(id)
          added.push(item)
        }
        endId = String(list[list.length - 1].id)
        if (cursors.has(endId)) throw new Error('抽卡记录分页异常，已取消更新')
        cursors.add(endId)
        await sleep(1000)
      }
    }
    count[name] = added.length
    data[name] = added.length ? [...added, ...previous] : previous
  }
  if (names.some(name => count[name])) saveGachaLog(uid, data)
  return { data, count }
}

export function updateGachaLog(authKey: string, uid: string, region?: string, game_biz?: string) {
  return updateDetails(uid, Object.keys(gacha_type_meta_data) as GachaType[], gacha_type_meta_data, async (type, page, endId) => {
    const log = await getZZZGachaLogByAuthkey(authKey, type, type[0], page, endId, region, game_biz)
    return log.list
  })
}

export function updateGachaLog_ck(api: MysZZZApi, uid: string, deviceFp: string, names = poolNames) {
  return updateDetails(uid, names, gacha_type_meta_data_ck, async (type, _page, endId) => {
    const log = await api.getFinalData('zzzGacha_Record', { deviceFp, type, endId })
    if (!Array.isArray(log?.gacha_item_list)) throw new Error('抽卡记录接口返回的数据格式异常，请稍后重试')
    return log.gacha_item_list.map(item => {
      const date = item.date
      const rank = item.rarity && rarity_ck[item.rarity]
      if (!date || !rank || !item.item_name) throw new Error('抽卡记录字段不完整，已取消更新')
      const pad = (value: number) => String(value).padStart(2, '0')
      return {
        uid, gacha_id: '0', gacha_type: '2', item_id: item.item_id, count: '1',
        time: `${date.year}-${pad(date.month)}-${pad(date.day)} ${pad(date.hour)}:${pad(date.minute)}:${pad(date.second)}`,
        name: item.item_name, lang: 'zh-cn',
        item_type: item_type_ck[item.item_type as keyof typeof item_type_ck],
        rank_type: rank, id: item.id, square_icon: ''
      }
    })
  })
}

export function refreshGacha(api: MysZZZApi, uid: string, deviceFp: string, supplement: boolean) {
  return syncGacha({
    read: api.server === 'prod_gf_cn' ? historyClient(uid, api.cookie) : undefined,
    previous: getGachaHistory(uid),
    save: pools => saveGachaHistory(uid, pools),
    supplement,
    async details(names) {
      const { data, count } = await updateGachaLog_ck(api, uid, deviceFp, names)
      return Object.fromEntries(names.map(name => [name, { added: count[name] ?? 0, total: data[name].length }]))
    }
  })
}
