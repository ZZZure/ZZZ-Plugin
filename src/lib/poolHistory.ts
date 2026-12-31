import type { CalendarData } from './calendar.js'
import { getMapData } from '../utils/file.js'

export const kinds = ['独家频段', '音擎频段', '独家重映', '音擎回响'] as const
export type Kind = typeof kinds[number]
export type Banner = {
  version: string
  kind: Kind
  start: string
  end: string
  s: string[]
  a: string[]
}
type Source = '本地收录' | '官方调频' | '官方日历'
export type Period = Banner & { from: number, to: number, source: Source }

export const isWeapon = (kind: Kind) => kind.startsWith('音擎')
export const versionOf = (item: Banner) => item.version.replace(/(上半|下半)$/, '')
export const beijingTime = (ms: number) => new Date(ms + 28800000).toISOString().slice(0, 19).replace('T', ' ')

export function calendarBanners(data: CalendarData): Banner[] {
  return data.card_pool_list.flatMap(row => {
    if (typeof row?.name !== 'string') return []
    const match = row.name.match(/^(.+?)\s*[-－]\s*限时频段$/)
    const start = Number(row?.start_time)
    const end = Number(row?.end_time)
    if (!match || !(start > 0 && end > start && end < 1e10)) return []
    return [{
      version: data.version_info.version, kind: '独家频段',
      start: beijingTime(start * 1000), end: beijingTime(end * 1000),
      s: match[1].split('/').map(name => name.trim()).filter(Boolean), a: []
    }]
  })
}

const channels = {
  GACHA_TYPE_CHARACTER_UP: '独家频段', GACHA_TYPE_WEAPON_UP: '音擎频段',
  GACHA_TYPE_CHARACTER_RETURN: '独家重映', GACHA_TYPE_WEAPON_RETURN: '音擎回响'
} as const

type PublicGroup = {
  gacha_type: keyof typeof channels, version: string, start_ts: number, end_ts: number
  cur_item_list?: { item_id: string, name: string, rarity: string }[]
}

// 只投影展示物品，不缓存响应、玩家记录、次数或 UID。
export function publicBanners(groups: PublicGroup[]): Banner[] {
  return groups.flatMap(group => {
    if (typeof group?.version !== 'string' || !Array.isArray(group.cur_item_list)) return []
    const kind = channels[group.gacha_type]
    const { start_ts: from, end_ts: to } = group
    const version = group.version?.split('~')[0]
    if (!kinds.includes(kind) || !(from > 0 && to > from && to < 1e10) || !/^\d+\.\d+$/.test(version)) return []
    const s = group.cur_item_list.filter(item => item?.rarity === 'S').map(item =>
      (isWeapon(kind) ? getMapData('WeaponId2Data')[item.item_id]?.Name
        : getMapData('PartnerId2Data')[item.item_id]?.name) || item.name
    ).filter(Boolean)
    if (!s.length) return []
    return [{ kind, version, start: beijingTime(from * 1000), end: beijingTime(to * 1000), s, a: [] }]
  })
}

const cacheKey = (kind: Kind) => 'ZZZ:PUBLIC:POOL:' + kind

export async function rememberBanners(groups: PublicGroup[]) {
  const rows = publicBanners(groups)
  for (const kind of new Set(rows.map(row => row.kind))) {
    await redis.set(cacheKey(kind), JSON.stringify(rows.filter(row => row.kind === kind)), { EX: 14 * 86400 })
  }
}

export async function readBanners(): Promise<Banner[]> {
  try {
    const values: (string | null)[] = await redis.mGet(kinds.map(cacheKey))
    return values.flatMap(value => value ? JSON.parse(value) : [])
  } catch {
    return []
  }
}

// 本地核对过的单池时间优先，调频统计次之。合并日历中同期开启的多个角色时逐个去重。
export function mergeBanners(local: Banner[], official: Banner[], calendar: Banner[]) {
  const result: Period[] = []
  function add(list: Banner[], source: Source) {
    if (!Array.isArray(list)) return
    for (const row of list) {
      if (!row || !kinds.includes(row.kind) || !/^\d+\.\d+(上半|下半)?$/.test(row.version)
        || typeof row.start !== 'string' || typeof row.end !== 'string'
        || !Array.isArray(row.s) || !Array.isArray(row.a)
        || ![...row.s, ...row.a].every(name => typeof name === 'string' && name.trim())) continue
      const from = Date.parse(row.start.replace(' ', 'T') + '+08:00')
      const to = Date.parse(row.end.replace(' ', 'T') + '+08:00')
      if (!(from < to)) continue
      const s = [...new Set(row.s)].filter(name => !result.some(x => x.kind === row.kind && x.s.includes(name) && x.from <= to && x.to >= from))
      if (s.length) result.push({ ...row, s, from, to, source })
    }
  }
  add(local, '本地收录')
  add(official, '官方调频')
  add(calendar, '官方日历')
  return result.sort((a, b) => a.from - b.from || a.to - b.to || kinds.indexOf(a.kind) - kinds.indexOf(b.kind))
}

export function versionBanners(data: Period[], version: string, phase = '') {
  const all = data.filter(p => versionOf(p) === version)
  if (!phase) return all
  const half = all.filter(p => p.version.endsWith(phase))
  // 全版本池同时出现在上、下半期。没有标记上下半的官方预告按实际交集展示。
  return all.filter(p => p.version.endsWith(phase) || (p.version === version &&
    (!half.length || half.some(h => p.from <= h.to && p.to >= h.from))))
}

const periodKey = (p: Period) => [p.kind, p.from, p.to].join('/')

export function lastAppearances(data: Period[], weapon: boolean, rarity: 'S' | 'A', now: number) {
  const stats = new Map<string, { end: number, periods: Set<string> }>()
  for (const row of data) {
    if (row.from > now || isWeapon(row.kind) !== weapon) continue
    const key = periodKey(row)
    for (const name of rarity === 'S' ? row.s : row.a) {
      const entry = stats.get(name) ?? { end: row.to, periods: new Set<string>() }
      entry.end = Math.max(entry.end, row.to)
      entry.periods.add(key)
      stats.set(name, entry)
    }
  }
  return [...stats].sort(([, a], [, b]) => a.end - b.end)
    .map(([name, { end, periods }]) => ({
      name, count: periods.size, days: Math.max(0, Math.floor((now - end) / 86400000))
    }))
}

export function timeRange(p: Period) {
  return p.start.slice(0, 16) + ' ～ ' + p.end.slice(0, 16)
}

const stateOf = (p: Period, now: number) => p.from > now ? '预告' : p.to >= now ? '进行中' : '已结束'

// 同日开池可能有不同的结束时间。按类型分行，保持角色和音擎各自的展示顺序。
export function poolSections(pools: Period[], now: number) {
  const groups = new Map<string, Period[]>()
  for (const p of pools) {
    const key = [p.version, p.from, stateOf(p, now)].join('/')
    const group = groups.get(key) ?? []
    group.push(p)
    groups.set(key, group)
  }
  return [...groups.values()].map(rows => {
    const p = rows[0]
    const split = rows.some(row => row.to !== p.to)
    const lines = [false, true].map(weapon => rows.filter(row => isWeapon(row.kind) === weapon)
      .flatMap(row => row.s.map(name => ({
        name, weapon, kind: row.kind, a: row.a.join(' / '), end: split ? row.end.slice(0, 16) : ''
      })))).filter(line => line.length)
    return {
      version: p.version, dates: split ? p.start.slice(0, 16) + ' 开启' : timeRange(p),
      state: stateOf(p, now), future: p.from > now, lines
    }
  })
}

// 同一档期多个 S 级频段共享 A 级 UP，按档期计一次，保留全部同池名单。
export function appearances(pools: Period[], name: string, now: number) {
  const groups = new Map<string, Period[]>()
  for (const p of pools) {
    if (!p.s.includes(name) && !p.a.includes(name)) continue
    const key = periodKey(p)
    const group = groups.get(key) ?? []
    group.push(p)
    groups.set(key, group)
  }
  const rows = [...groups.values()].map((group, index) => {
    const p = group[0]
    const rank = p.s.includes(name) ? 'S' : 'A'
    const peers = [...new Set(group.flatMap(row => [...row.s, ...row.a]))].filter(n => n !== name)
    return {
      version: p.version, kind: p.kind, rank, dates: timeRange(p), peers: peers.join(' / '),
      state: stateOf(p, now), index: index + 1, from: p.from, to: p.to
    }
  }).reverse()
  const latest = rows.find(row => row.from <= now)
  const days = latest && latest.to < now ? Math.floor((now - latest.to) / 86400000) : undefined
  const summary = days !== undefined ? '距上期结束 ' + days + ' 天' : latest ? '正在 UP' : '即将开启'
  return { rows, summary }
}

/** 日期相同的角色、音擎左右并列。不同截止时间的跨版本池保留独立行。 */
export function bannerTimeline(data: Period[], now: number) {
  const grouped = new Map<string, Period[]>()
  for (const row of data) {
    const key = [row.version, row.from, row.to, row.kind === '独家重映' || row.kind === '音擎回响'].join(':')
    const group = grouped.get(key) ?? []
    group.push(row)
    grouped.set(key, group)
  }
  return [...grouped.values()].sort(([a], [b]) => b.from - a.from || b.to - a.to).map(group => {
    const p = group[0]
    return {
      version: p.version, state: stateOf(p, now), dates: timeRange(p),
      repeat: p.kind === '独家重映' || p.kind === '音擎回响',
      lines: [false, true].map(weapon => group.filter(item => isWeapon(item.kind) === weapon))
    }
  })
}
