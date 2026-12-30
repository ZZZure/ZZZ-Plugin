import type { Mys, ZZZ } from '#interface'
import { getMapData } from '../../utils/file.js'
import { idToName as elementName } from '../convert/element.js'
import { panelTheme } from '../panelTheme.js'
import {
  CUSTOM_FM_LEAK_LIMIT_LIST, EMOJI, FLOORS_MAP, HOMO_TAG, NORMAL_LIST, type GachaType
} from './const.js'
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

function isRecent(item: Pull, now: number) {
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

function analyzePool(name: GachaType, pulls: Pull[], now: number) {
  const limited = name !== '常驻频段' && name !== '邦布频段'
  const mainBanner = name === '独家频段' || name === '音擎频段'
  const [early, late] = FLOORS_MAP[name]
  const hits = []
  let pity = 0
  let aCount = 0
  // 记录从新到旧保存，从最早一抽开始计算每次出 S 消耗的抽数。
  for (let i = pulls.length - 1; i >= 0; i--) {
    const item = pulls[i]
    pity++
    if (item.rank_type === '3') aCount++
    if (item.rank_type !== '4') continue
    hits.push({
      item, count: pity, up: limited && isUp(item), isNew: isRecent(item, now),
      color: pity <= early ? 'early' : pity >= late ? 'late' : '',
      icon: '', tone: '', portraitClass: item.item_type === '代理人' ? '' : 'rarity-S'
    })
    pity = 0
  }
  const sCount = hits.length
  const upCount = hits.filter(hit => hit.up).length
  const completed = pulls.length - pity
  const avgS = sCount ? (completed / sCount).toFixed(1) : '—'
  const avgUp = upCount ? (completed / upCount).toFixed(1) : '—'
  const noWai = upCount ? Math.max(0, (2 - Number(avgUp) / Number(avgS)) * 100).toFixed(0) + '%' : '—'
  const level = luck(name, Number(limited ? avgUp : avgS) || 0)
  const emoji = EMOJI[level][sCount % EMOJI[level].length]
  return {
    name, limited, count: pulls.length, pity, sCount, aCount, upCount, avgS, avgUp, noWai,
    nonUpCount: sCount - upCount, showUp: mainBanner || (limited && sCount > 0),
    recentLimit: mainBanner ? 6 : 3,
    first: pulls.at(-1)?.time?.slice(0, 10), last: pulls[0]?.time?.slice(0, 10),
    tag: sCount ? HOMO_TAG[level] : '', emoji, hits: hits.reverse()
  }
}

export function buildGachaReport(message: string, records: Records | null, now = Date.now()) {
  const match = reportCommand.exec(message)
  if (!match) return '发送 %抽卡分析 查看可选卡池。'
  const [, prefix, suffix] = match
  const category = prefix || (suffix ? groups[Number(suffix) - 1]?.title : '')
  if (category === undefined) return '请选择 %抽卡分析1 至 %抽卡分析4，发送 %抽卡分析 查看总览。'
  const mode = category === '全部' ? 'all' : category ? 'detail' : 'overview'
  const names = channels.get(category)
  const pools = groups.flatMap(group => group.pools
    .filter(name => !names || names.includes(name))
    .map(name => ({ ...analyzePool(name, records?.[name] ?? [], now), tone: group.tone, group: group.title })))
  const folder = mode === 'overview' ? groups.map((group, i) => ({
    title: group.title, tone: group.tone, id: i + 1, pools: pools.filter(p => p.group === group.title)
  })) : []
  const count = pools.reduce((n, p) => n + p.count, 0)
  if (!count) {
    if (names && records && Object.values(records).some(items => items.length)) {
      return '暂未保存' + category + '抽卡记录，可发送 %抽卡分析 查看其他卡池。'
    }
    return '未查询到抽卡记录，请先发送 %更新抽卡记录 或私聊发送 %抽卡链接。'
  }
  const sCount = pools.reduce((n, p) => n + p.sCount, 0)
  const aCount = pools.reduce((n, p) => n + p.aCount, 0)
  const dates = pools.flatMap(p => p.first && p.last ? [p.first, p.last] : []).sort()
  if (mode === 'overview') {
    for (const pool of pools) pool.hits = pool.hits.slice(0, pool.recentLimit)
  }
  return {
    mode, category, folder, pools, count, sCount, aCount, bCount: count - sCount - aCount,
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
export async function loadGachaIcons(report: GachaReport, getIcon: (item: Pull) => Promise<string>) {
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
