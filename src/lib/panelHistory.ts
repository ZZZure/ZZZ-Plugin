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

export function archivePanels(saved: PanelHistory, previous: Mys.Avatar[], updated: Mys.Avatar[], now: number, limit = historyLimit) {
  const result = { ...saved }
  const old = new Map(previous.map(panel => [panel.id, panel]))
  for (const { id } of updated) {
    const current = saved[id]
    const entries = [...(current?.entries ?? [])]
    const panel = old.get(id)
    if (panel) {
      const snapshot = compact(panel)
      // 连续相同的历史记录只保留最近一次，首项始终是上次保存的面板。
      const same = entries.length && JSON.stringify(snapshot) === JSON.stringify(entries[0].panel)
      if (!same || !entries[0].locked) {
        if (same) entries.shift()
        entries.unshift({ time: current?.updated, panel: snapshot })
      }
    }
    result[id] = { updated: now, entries: trimHistory(entries, limit) }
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
    return {
      ...compareValue(String(i + 1), score(l), score(r)),
      leftMain: main(l), rightMain: main(r), changed: l?.equip_suit?.name !== r?.equip_suit?.name || main(l) !== main(r),
      leftSet: l?.equip_suit?.name || '未装配', rightSet: r?.equip_suit?.name || '未装配'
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
  return { min, max, dots, path, label: damage ? rows[0].skill + ' · 期望伤害' : '驱动盘总分' }
}
