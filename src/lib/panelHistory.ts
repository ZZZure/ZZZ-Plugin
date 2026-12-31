import type { Mys, ZZZAvatarInfo } from '#interface'

export type Entry = { time?: number, panel: Mys.Avatar, locked?: boolean }
export type PanelHistory = Record<number, { updated: number, entries: Entry[] }>
export const historyLimit = 10
export function retention(value?: number) {
  return Number.isInteger(value) ? Math.min(30, Math.max(1, Number(value))) : historyLimit
}

export function trimHistory(entries: Entry[], limit: number) {
  let count = 0
  return entries.filter(item => item.locked || ++count <= limit)
}

// 去掉冗长的技能说明、影画故事和皮肤列表，保留重算伤害和评分需要的角色数据。
function compact(data: Mys.Avatar): Mys.Avatar {
  return {
    ...data, isNew: undefined, equip_plan_info: null, skin_list: [],
    ranks: (data.ranks ?? []).map(rank => ({ ...rank, desc: '' })),
    skills: (data.skills ?? []).map(skill => ({ ...skill, items: [] }))
  }
}

// 只比较养成数值，忽略皮肤、立绘、描述、推荐方案和接口顺序。
function buildKey(panel: Mys.Avatar) {
  const value = (raw: string) => {
    const text = String(raw ?? '').replaceAll(',', '').trim()
    if (!text) return ''
    const n = Number(text.replace(/%$/, ''))
    return Number.isFinite(n) ? String(n) + (text.endsWith('%') ? '%' : '') : text
  }
  const properties = (list: Mys.Property[] = []) =>
    list.map(p => [p.property_id, value(p.base)]).sort()
  const weapon = panel.weapon
  return JSON.stringify([
    panel.id, panel.level, panel.rank, panel.skill_awaken?.awaken_level ?? 0,
    (panel.skills ?? []).map(skill => [skill.skill_type, skill.level]).sort(),
    (panel.properties ?? []).map(p => [p.property_id, value(p.base), value(p.add), value(p.final)]).sort(),
    weapon && [weapon.id, weapon.level, weapon.star, properties(weapon.main_properties), properties(weapon.properties)],
    (panel.equip ?? []).map(d => [
      d.equipment_type, d.equip_suit?.suit_id ?? d.id, d.rarity, d.level,
      properties(d.main_properties), properties(d.properties)
    ]).sort()
  ])
}

// 兼容旧档中最后一次快照与当前面板重合的情况，不改变用户可操作的历史编号。
export function sameBuild(a: Mys.Avatar, b: Mys.Avatar) {
  return buildKey(a) === buildKey(b)
}

export function archivePanels(saved: PanelHistory, previous: Mys.Avatar[], updated: Mys.Avatar[], now: number, limit = historyLimit) {
  const result = { ...saved }
  const old = new Map(previous.map(panel => [panel.id, panel]))
  for (const next of updated) {
    const { id } = next
    const current = saved[id]
    const entries = [...(current?.entries ?? [])]
    const before = old.get(id)
    const changed = before && !sameBuild(before, next)
    // 当前面板的时间单独存在 updated。仅发生实际变化时才将被替换的面板移入历史。
    // 兼容旧版首条已是当前面板的情况，刷新时间时保留锁定状态和原始快照。
    if (entries.length && sameBuild(entries[0].panel, before ?? next)) {
      entries[0] = { ...entries[0], time: changed ? current.updated ?? entries[0].time : now }
    } else if (changed) {
      entries.unshift({ time: current?.updated, panel: compact(before) })
    }
    result[id] = { updated: now, entries: changed ? trimHistory(entries, limit) : entries }
  }
  return result
}

export function panelTime(time?: number) {
  if (!time) return '保存时间未知'
  return new Date(time + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ')
}

type Value = string | number | undefined
export function compareValue(label: string, current: Value, reference: Value, digits = 2) {
  const left = String(current ?? '—')
  const right = String(reference ?? '—')
  const percent = left.endsWith('%')
  const parse = (text: string) => Number(text.replaceAll(',', '').replace(/%$/, ''))
  const delta = Number((parse(left) - parse(right)).toFixed(digits))
  const valid = percent === right.endsWith('%') && Number.isFinite(delta)
  return {
    label, left, right,
    delta: valid ? (delta > 0 ? '+' : '') + delta + (percent ? '%' : '') : '—',
    tone: valid && delta ? delta > 0 ? 'up' : 'down' : ''
  }
}

export function comparePanels(left: ZZZAvatarInfo, right: ZZZAvatarInfo) {
  const props = (panel: ZZZAvatarInfo) => new Map(panel.properties.filter(item => item.property_name).map(item => [item.property_name, item.final]))
  const a = props(left), b = props(right)
  const attributes = [...new Set([...a.keys(), ...b.keys()])].map(key => compareValue(key, a.get(key), b.get(key)))
  const leftDiscs = left.equip_final, rightDiscs = right.equip_final
  const score = (disc?: typeof leftDiscs[number]) => typeof disc?.score === 'number' ? disc.score.toFixed(2) : undefined
  const discs = Array.from({ length: 6 }, (_, i) => {
    const l = leftDiscs[i], r = rightDiscs[i]
    const main = (disc?: typeof l) => disc?.main_properties?.map(p => p.short_name + ' ' + p.base).join(' / ') || '—'
    const side = (disc?: typeof l) => ({
      set: disc?.equip_suit?.name || '未装配', main: main(disc), score: score(disc) ?? '—',
      subs: (disc?.properties ?? []).map(p => ({ name: p.property_name, value: p.base, count: p.count }))
    })
    return {
      ...compareValue(String(i + 1), score(l), score(r)),
      sides: [side(l), side(r)], changed: l?.equip_suit?.name !== r?.equip_suit?.name || main(l) !== main(r)
    }
  })
  return { attributes, discs }
}

type Snapshot = { index: number; score: string; value?: string; skill?: string; time: string }
export function trend(rows: Snapshot[], damage: boolean) {
  const points = rows.slice().reverse().map((row, i) => ({
    ...row, x: 32 + i * 816 / Math.max(1, rows.length - 1),
    n: Number(damage ? row.skill === rows[0].skill ? row.value : undefined : row.score)
  }))
  const values = points.map(row => row.n).filter(Number.isFinite)
  if (!values.length) return
  const min = Math.min(...values), max = Math.max(...values)
  let move = true
  let path = ''
  const dots = points.flatMap(p => {
    if (!Number.isFinite(p.n)) {
      move = true
      return []
    }
    const y = min === max ? 67 : 112 - (p.n - min) * 90 / (max - min)
    path += (move ? 'M' : 'L') + p.x + ',' + y
    move = false
    return [{ x: p.x, y, peak: p.n === max }]
  })
  return { min, max, dots, path, first: rows.at(-1)?.index, size: rows.length, label: damage ? rows[0].skill + ' · 期望伤害' : '驱动盘总分' }
}
