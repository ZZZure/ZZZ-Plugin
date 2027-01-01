import type { ZZZ } from '#interface'
import type { GachaReport } from './report.js'
import type { GachaHistory } from './history.js'
import { versionBanners, type Period } from '../poolHistory.js'

type Records = Partial<ZZZ.DBMap['gacha']> | null
type Pool = GachaReport['pools'][number]

/** 带时间的 S 级来自合并后的出金序列，其余仅取逐抽明细。 */
function dated(pool: Pool, records: Records, history: GachaHistory) {
  // 合并后的出金序列按累计抽数倒序排列。先找同频段的上一金，再按角色筛选，
  // 避免漏掉首个目标 UP 前的歪，也避免把其他 UP 之前的非 UP 归到本次。
  const official = history[pool.name]
  const gold = pool.hits.map((hit, i) => {
    const prev = pool.hits[i + 1]
    const known = !!official || !!prev
    const lost = prev && !prev.up ? prev : undefined
    const run = pool.limited && hit.up ? {
      pulls: hit.count, lost: lost?.item.name, extra: lost?.count ?? 0,
      total: hit.count + (lost?.count ?? 0),
      unknown: !known, partial: !known || (!!lost && !official && !pool.hits[i + 2])
    } : undefined
    return {
      item: hit.item, rank: 'S', pool: pool.name, up: hit.up, limited: pool.limited,
      interval: known ? hit.count : undefined, run
    }
  })
  const rest = (records?.[pool.name] ?? []).filter(p => p.rank_type !== '4').map(item => ({
    item, rank: item.rank_type === '3' ? 'A' : 'B', pool: pool.name, up: false, limited: false, interval: undefined, run: undefined
  }))
  return [...gold, ...rest]
}

export function annualHighlights(year: string, report: GachaReport, records: Records, history: GachaHistory) {
  let wins = 0, losses = 0, multiple = 0
  const frequency = new Map<string, number>()
  const intervals: { count: number, name: string, date: string }[] = []
  for (const pool of report.pools) {
    let win = 0, loss = 0
    const batches = new Map<string, { n: number, gold: number }>()
    for (const pull of records?.[pool.name] ?? []) {
      if (!pull.time.startsWith(year)) continue
      const batch = batches.get(pull.time) ?? { n: 0, gold: 0 }
      batch.n++
      if (pull.rank_type === '4') batch.gold++
      batches.set(pull.time, batch)
    }
    multiple += [...batches.values()].filter(b => b.n === 10 && b.gold >= 2).length
    const hits = pool.hits.slice().reverse()
    for (const [i, hit] of hits.entries()) {
      if (!hit.item.time.startsWith(year)) continue
      const { name, time } = hit.item
      if (i || history[pool.name]) intervals.push({ count: hit.count, name, date: time.slice(5, 10) })
      if (!pool.limited) continue
      if (hit.up) frequency.set(name, (frequency.get(name) ?? 0) + 1)
      if (i ? !hits[i - 1].up : !history[pool.name] && hit.up) continue
      win = hit.up ? win + 1 : 0
      loss = hit.up ? 0 : loss + 1
      wins = Math.max(wins, win)
      losses = Math.max(losses, loss)
    }
  }
  intervals.sort((a, b) => a.count - b.count)
  const top = [...frequency].sort((a, b) => b[1] - a[1])[0]
  const extreme = (title: string, hit?: typeof intervals[number]) => ({
    title, value: hit ? hit.count + ' 抽' : '—', note: hit ? hit.date + ' · ' + hit.name : '暂无有效间隔'
  })
  return [
    extreme('最快出 S', intervals[0]), extreme('最长出 S 间隔', intervals.at(-1)),
    { title: '获取最多的限定 UP', value: top?.[0] || '—', note: top ? '累计 ' + top[1] + ' 次' : '暂无 UP' },
    { title: '最长连续不歪', value: wins + ' 次', note: '仅计算小保底' },
    { title: '最长连续歪', value: losses + ' 次', note: '跳过大保底' },
    { title: '十连多金', value: (report.complete ? '' : '≥') + multiple + ' 次', note: '以同池同秒十条明细估算' }
  ]
}

function hitRows(items: ReturnType<typeof dated>) {
  return items.sort((a, b) => b.item.time.localeCompare(a.item.time)).map(row => ({
    name: row.item.name, time: row.item.time, pool: row.pool, rank: row.rank,
    result: row.up ? 'UP' : row.limited ? '非 UP' : '—',
    run: row.run, interval: row.interval ? row.interval + ' 抽' : '—'
  }))
}

export function agentRecords(id: number, name: string, report: GachaReport, records: Records, history: GachaHistory) {
  const items = report.pools.flatMap(p => dated(p, records, history)).filter(row =>
    row.item.item_type === '代理人' && Number(row.item.item_id) === id)
  const partial = !report.complete && !items.some(row => row.rank === 'S')
  // 保留原来的时间倒序，同秒沿用池内出金顺序。序号仅统计目标角色，从最早一次开始。
  const rows = hitRows(items).map((row, index) => ({ ...row, number: items.length - index }))
  const runs = items.flatMap(item => item.run ? [item.run] : [])
  const total = runs.reduce((sum, run) => sum + run.total, 0)
  const summary = runs.length ? {
    total, avg: (total / runs.length).toFixed(1), lost: runs.filter(run => run.lost).length,
    unknown: runs.filter(run => run.unknown).length, partial: runs.some(run => run.partial)
  } : undefined
  return {
    summary, title: name, count: items.length, gold: items.filter(x => x.rank === 'S').length, up: items.filter(x => x.up).length,
    rows, partial, caption: '全部频段 · 历次获得', unit: '获得次数', pools: []
  }
}

export function versionRecords(version: string, banners: Period[], report: GachaReport, records: Records, history: GachaHistory) {
  const windows = versionBanners(banners, version)
  if (!windows.length) return '尚未收录 ' + version + ' 的卡池时间'
  const hits: ReturnType<typeof dated> = []
  let count = 0
  const pools = report.pools.filter(p => windows.some(w => w.kind === p.name)).map(pool => {
    const periods = windows.filter(w => w.kind === pool.name)
    const items = dated(pool, records, history).filter(({ item }) => periods.some(w => item.time >= w.start && item.time <= w.end))
    count += items.length
    const gold = items.filter(x => x.rank === 'S')
    hits.push(...gold)
    return { name: pool.name, count: items.length, gold: gold.length, up: gold.filter(x => x.up).length, partial: !pool.complete }
  })
  return {
    title: 'V' + version, count, gold: hits.length, up: hits.filter(x => x.up).length,
    rows: hitRows(hits), partial: pools.some(p => p.partial), caption: '国服档期 · 仅限定池', unit: '期间抽数', pools
  }
}

export function dataStatus(report: GachaReport, records: Records, history: GachaHistory) {
  return report.pools.map(pool => {
    const items = records?.[pool.name] ?? []
    const dates = [...items.map(x => x.time), ...pool.hits.map(x => x.item.time)].filter(Boolean).sort()
    return {
      name: pool.name, total: pool.count, details: items.length, gold: pool.sCount,
      range: dates.length ? dates[0].slice(0, 10) + ' ～ ' + dates.at(-1)!.slice(0, 10) : '暂无日期',
      status: !pool.count ? '暂无' : !history[pool.name] ? '仅明细' : pool.complete ? '完整' : '部分',
      source: history[pool.name] ? '官方历史' : '本地逐抽'
    }
  })
}
