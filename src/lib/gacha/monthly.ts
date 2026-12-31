import type { ZZZ } from '#interface'
import type { GachaHistory } from './history.js'
import { buildGachaReport } from './report.js'

/** 出 S 间隔可能跨月。仅将有日期的逐抽和去重后的 S 分配到月份。 */
export function monthlyGacha(records: Partial<ZZZ.DBMap['gacha']> | null, history: GachaHistory = {}) {
  const report = buildGachaReport('全部抽卡记录', records, Date.now(), history)
  if (typeof report === 'string') return report
  const months = new Map<string, { month: string, pulls: number, gold: number, up: number }>()
  function monthOf(time: string) {
    const month = time?.slice(0, 7)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return
    const row = months.get(month) ?? { month, pulls: 0, gold: 0, up: 0 }
    months.set(month, row)
    return row
  }
  const labels = ['1–30', '31–50', '51–70', '71–80', '81+']
  let up = 0, wins = 0, trials = 0
  for (const pool of report.pools) {
    for (const hit of pool.hits) {
      const row = monthOf(hit.item.time)
      if (row) {
        row.pulls++
        row.gold++
        if (hit.up) row.up++
      }
    }
    for (const item of records?.[pool.name] ?? []) {
      if (item.rank_type === '4') continue
      const row = monthOf(item.time)
      if (row) row.pulls++
    }
  }
  const rows = [...months.values()].sort((a, b) => b.month.localeCompare(a.month))
  const known = rows.reduce((total, row) => total + row.pulls, 0)
  const max = Math.max(1, ...rows.map(row => row.pulls))
  const limited = report.pools.filter(pool => pool.limited).map(pool => {
    up += pool.upCount
    wins += pool.wins
    trials += pool.trials
    // hits 按出 S 时间倒序。只有逐抽片段时，首金的间隔和首个 UP 的保底状态可能未知。
    const first = pool.hits.at(-1)
    const skipFirst = !!first && !history[pool.name]
    const unknown = skipFirst && first.up ? 1 : 0
    const counts = labels.map(() => 0)
    for (const hit of pool.hits) {
      if (skipFirst && hit === first) continue
      const n = hit.count
      counts[n <= 30 ? 0 : n <= 50 ? 1 : n <= 70 ? 2 : n <= 80 ? 3 : 4]++
    }
    const samples = pool.sCount - Number(skipFirst)
    return {
      name: pool.name, tone: pool.tone, wins: pool.wins, losses: pool.trials - pool.wins,
      guaranteed: pool.upCount - pool.wins - unknown, unknown, rate: pool.noWai, samples, skipFirst,
      bins: counts.map(count => ({ count, percent: samples ? Math.round(100 * count / samples) : 0 }))
    }
  })
  return {
    count: report.count, gold: report.sCount, up, labels, limited,
    rate: trials ? (100 * wins / trials).toFixed(1) + '%' : '—',
    skipped: limited.filter(pool => pool.skipFirst).length, unassigned: Math.max(0, report.count - known),
    months: rows.map(row => ({ ...row, width: row.pulls * 100 / max }))
  }
}
