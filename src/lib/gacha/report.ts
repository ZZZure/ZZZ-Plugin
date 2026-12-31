import type { Mys, ZZZ } from '#interface'
import { getMapData } from '../../utils/file.js'
import { idToName as elementName } from '../convert/element.js'
import { panelTheme } from '../panelTheme.js'
import {
  CUSTOM_FM_LEAK_LIMIT_LIST, FLOORS_MAP, HOMO_TAG, NORMAL_LIST, type GachaType
} from './const.js'
import type { GachaHistory, GachaItem, HistoryPool } from './history.js'
import { getLevelFromList } from './tool.js'

type Pull = Mys.Gacha['list'][number]
type Records = Partial<ZZZ.DBMap['gacha']>

// 分类只决定显示哪些池。重映、回响的保底和统计各自独立。
const groups = [
  { title: '角色', aliases: ['代理人'], pools: ['独家频段', '独家重映'], tone: 'agent' },
  { title: '音擎', aliases: ['武器'], pools: ['音擎频段', '音擎回响'], tone: 'weapon' },
  { title: '常驻', aliases: [], pools: ['常驻频段'], tone: 'standard' },
  { title: '邦布', aliases: [], pools: ['邦布频段'], tone: 'buddy' }
] satisfies { title: string, aliases: string[], pools: GachaType[], tone: string }[]

const channels = new Map<string, GachaType[]>()
for (const group of groups) {
  for (const key of [group.title, ...group.aliases]) channels.set(key, group.pools)
  for (const pool of group.pools) channels.set(pool, [pool])
}
channels.set('重映', ['独家重映'])
channels.set('回响', ['音擎回响'])

const action = '抽卡(?:分析|记录|统计)'
export const gachaReportPattern = '(?:(全部|' + [...channels.keys()].join('|') + ')' + action + '|' + action + '\\s*(\\d*))$'
const reportCommand = new RegExp('^' + gachaReportPattern)

const hour = 60 * 60 * 1000

function isRecent(item: GachaItem & { uid?: string }, now: number) {
  if (item.item_type !== '代理人' && item.item_type !== '音擎') return false
  if (!item.time) return false
  // 抽卡时间是服务器当地时间。旧记录和 Cookie 记录没有时区，按 UID 区服补齐。
  const region = String(item.uid).slice(0, -8)
  const offset = item.region_time_zone ?? (region === '10' ? -5 : region === '15' ? 1 : 8)
  const time = Date.parse(item.time.replace(' ', 'T') + 'Z') - offset * hour
  return time <= now && now - time <= 12 * hour
}

function isUp(item: Pull) {
  // 沿用定制调频开放后可歪限定代理人、音擎的判定。
  return !NORMAL_LIST.includes(item.name) &&
    !(item.time > '2026-07-29 00:00:00' && CUSTOM_FM_LEAK_LIMIT_LIST.includes(Number(item.item_id)))
}

function luck(name: GachaType, avg: number) {
  if (name === '常驻频段') return getLevelFromList(avg, [53, 60, 68, 73, 75])
  if (name === '邦布频段') return getLevelFromList(avg, [51, 55, 61, 68, 70])
  if (name.startsWith('音擎')) return getLevelFromList(avg, [62, 75, 88, 99, 111])
  return getLevelFromList(avg, [74, 87, 99, 105, 120])
}

/** 核对每个 S 的累计位置，确保明细没有缺口。链接可能比官方统计先更新。 */
function alignDetails(pulls: Pull[], history?: HistoryPool) {
  if (!history?.count) return { extra: pulls.length, complete: true }
  const { count, hits, pity } = history
  const sameHit = (pull: Pull, item: GachaItem) =>
    pull.rank_type === '4' && String(pull.item_id) === item.item_id && pull.time === item.time

  if (pulls.length >= count) {
    const extra = pulls.length - count
    let index = 0
    let valid = true
    for (let i = 1; i <= count; i++) {
      const pull = pulls[pulls.length - i]
      const hit = hits[index]
      if (hit?.sort === i) {
        if (!sameHit(pull, hit.item)) valid = false
        index++
      } else if (pull.rank_type !== '2' && pull.rank_type !== '3') {
        valid = false
      }
      if (!valid) break
    }
    if (valid && index === hits.length) return { extra, complete: true }
  }

  // 明细有断层时只拼接能和最近一次出金及其后垫抽对齐的新记录。
  const last = hits.at(-1)
  const offset = last ? pulls.findIndex(pull => sameHit(pull, last.item)) : -1
  const extra = offset - pity
  if (extra > 0 && pulls.slice(extra, offset).every(pull => pull.rank_type !== '4')) {
    return { extra, complete: false }
  }
  return { extra: 0, complete: false }
}

function analyzePool(name: GachaType, pulls: Pull[], now: number, history?: HistoryPool) {
  const limited = name !== '常驻频段' && name !== '邦布频段'
  const mainBanner = name === '独家频段' || name === '音擎频段'
  const [early, late] = FLOORS_MAP[name]
  const { extra, complete } = alignDetails(pulls, history)
  const count = (history?.count ?? 0) + extra
  const makeHit = (item: GachaItem, count: number, up: boolean) => ({
    item, count, up: limited && up, isNew: isRecent(item, now),
    color: count <= early ? 'early' : count >= late ? 'late' : '',
    icon: '', tone: '', portraitClass: item.item_type === '代理人' ? '' : 'rarity-S'
  })
  const hits = (history?.hits ?? []).map(hit => makeHit(hit.item, hit.count, hit.up))
  let pity = history?.pity ?? 0
  for (let i = extra - 1; i >= 0; i--) {
    const item = pulls[i]
    pity++
    if (item.rank_type !== '4') continue
    hits.push(makeHit(item, pity, isUp(item)))
    pity = 0
  }
  // 官方历史只提供 S 级记录，缺失的逐抽明细不能计入 B 级。
  let aCount = 0
  let bCount = 0
  for (const pull of pulls) {
    if (pull.rank_type === '3') aCount++
    if (pull.rank_type === '2') bCount++
  }
  const sCount = hits.length
  const upCount = hits.filter(hit => hit.up).length
  const completed = count - pity
  const avgS = sCount ? (completed / sCount).toFixed(1) : '—'
  const avgUp = upCount ? (completed / upCount).toFixed(1) : '—'
  // 按时间顺序统计小保底。歪后的下一金是大保底，末尾未兑现的大保底不抵扣已发生的失败。
  // 仅有逐抽片段时，第一金若为 UP 无法判明保底状态，跳过这一金。
  let trials = 0
  let wins = 0
  if (limited) {
    for (const [index, hit] of hits.entries()) {
      if (index ? !hits[index - 1].up : !history && hit.up) continue
      trials++
      if (hit.up) wins++
    }
  }
  const noWai = trials ? Number((100 * wins / trials).toFixed(1)) + '%' : '—'
  const average = limited ? avgUp : avgS
  const tag = average === '—' ? undefined : HOMO_TAG[luck(name, Number(average))]
  return {
    name, limited, count, complete, pity, sCount, aCount, bCount, upCount, avgS, avgUp, noWai,
    nonUpCount: sCount - upCount, showUp: mainBanner || (limited && sCount > 0),
    recentLimit: mainBanner ? 6 : 3,
    first: complete ? pulls.at(-1)?.time?.slice(0, 10) : undefined,
    last: complete ? pulls[0]?.time?.slice(0, 10) : undefined,
    tag, hits: hits.reverse()
  }
}

export function buildGachaReport(message: string, records: Records | null, now = Date.now(), history: GachaHistory = {}) {
  const match = reportCommand.exec(message)
  if (!match) return '发送 %抽卡分析 查看可选卡池。'
  const [, prefix, suffix] = match
  const category = prefix || (suffix ? groups[Number(suffix) - 1]?.title : '')
  if (category === undefined) return '请选择 %抽卡分析1 至 %抽卡分析4，发送 %抽卡分析 查看总览。'
  const mode = category === '全部' ? 'all' : category ? 'detail' : 'overview'
  const names = channels.get(category)
  const pools = groups.flatMap(group => group.pools
    .filter(name => !names || names.includes(name))
    .map(name => ({ ...analyzePool(name, records?.[name] ?? [], now, history[name]), tone: group.tone, group: group.title })))
  const folder = mode === 'overview' ? groups.map((group, i) => ({
    title: group.title, tone: group.tone, id: i + 1, pools: pools.filter(p => p.group === group.title)
  })) : []
  const count = pools.reduce((n, p) => n + p.count, 0)
  if (!count) {
    if (names && (Object.values(records ?? {}).some(items => items.length) || Object.values(history).some(pool => pool.count))) {
      return '暂未保存' + category + '抽卡记录，可发送 %抽卡分析 查看其他卡池。'
    }
    return '未查询到抽卡记录，请先发送 %更新抽卡记录 或私聊发送 %抽卡链接。'
  }
  const sCount = pools.reduce((n, p) => n + p.sCount, 0)
  const complete = pools.every(p => p.complete)
  const aCount = pools.reduce((n, p) => n + p.aCount, 0)
  const bCount = pools.reduce((n, p) => n + p.bCount, 0)
  const dates = pools.flatMap(p => p.first && p.last ? [p.first, p.last] : []).sort()
  if (mode === 'overview') {
    for (const pool of pools) pool.hits = pool.hits.slice(0, pool.recentLimit)
  }
  return {
    mode, category, folder, pools, count, sCount, complete,
    aCount: complete ? aCount : '≥' + aCount, bCount: complete ? bCount : '≥' + bCount,
    first: dates[0], last: dates.at(-1)
  }
}

export type GachaReport = Exclude<ReturnType<typeof buildGachaReport>, string>

/** 常驻池混有音擎，仅在有代理人出货时读取一次当前 UID 的本地面板。 */
export function applyGachaThemes(
  report: GachaReport,
  getPanels: () => Pick<Mys.Avatar, 'id' | 'vertical_painting_color'>[]
) {
  const agents = report.pools.flatMap(pool => pool.hits).filter(hit => hit.item.item_type === '代理人')
  if (!agents.length) return
  const panels = getPanels()
  const colors = new Map<string, string>()
  for (const panel of Array.isArray(panels) ? panels : []) {
    const color = panelTheme(panel?.vertical_painting_color)?.base
    if (color) colors.set(String(panel.id), color)
  }
  for (const hit of agents) {
    const id = String(hit.item.item_id)
    hit.tone = colors.get(id) || ''
    if (!hit.tone) hit.portraitClass = elementName(getMapData('PartnerId2Data')[id]?.ElementType)
  }
}

/** 图标按类型与 ID 复用，仅获取本次截图可见的条目。单个缺图不影响其他记录。 */
export async function loadGachaIcons(report: GachaReport, getIcon: (item: GachaItem) => Promise<string>) {
  const cache = new Map<string, Promise<string>>()
  const queue = report.pools.flatMap(pool => pool.hits)
  async function worker() {
    for (let hit = queue.pop(); hit; hit = queue.pop()) {
      const key = hit.item.item_type + ':' + hit.item.item_id
      const icon = cache.get(key) ?? getIcon(hit.item).catch(() => '')
      cache.set(key, icon)
      hit.icon = await icon
    }
  }
  await Promise.all(Array.from({ length: Math.min(queue.length, 6) }, worker))
}
