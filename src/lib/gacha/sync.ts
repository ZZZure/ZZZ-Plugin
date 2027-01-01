import { fetchHistory, poolNames, type GachaHistory, type ReadHistory } from './history.js'
import { buildGachaReport } from './report.js'
import type { ZZZ } from '#interface'
import type { GachaType } from './const.js'

interface SyncOptions {
  read?: ReadHistory
  previous: GachaHistory
  save: (history: GachaHistory) => void
  supplement: boolean
  details: (names: GachaType[]) => Promise<Partial<Record<GachaType, { added: number, total: number }>>>
}

/** 官方历史和逐抽明细独立落盘。明细失败不能撤销已校验通过的出金记录。 */
export async function syncGacha({ read, previous, save, supplement, details }: SyncOptions) {
  let failed = poolNames
  let history = previous
  if (read) {
    const result = await fetchHistory(read, previous).catch(() => null)
    if (result && result.failed.length < poolNames.length) {
      if (poolNames.some(name => result.pools[name] !== previous[name])) save(result.pools)
      history = result.pools
      failed = result.failed
    }
  }

  const synced = poolNames.filter(name => !failed.includes(name))
  const targets = supplement ? poolNames : failed
  let detailCounts: Partial<Record<GachaType, number>> = {}
  let detailFailed = false
  if (targets.length) {
    try {
      const result = await details(targets)
      detailCounts = Object.fromEntries(targets.map(name => [name, result[name]?.added ?? 0]))
    } catch (error) {
      if (!synced.length) throw error
      detailFailed = true
    }
  }
  return {
    mode: read ? '国服同步' : '国际服同步',
    official: synced, detailCounts, detailFailed,
    newGold: Object.fromEntries(synced.map(name => [name, history[name]!.hits.length - (previous[name]?.hits.length ?? 0)]))
  }
}

export type SyncResult = Awaited<ReturnType<typeof syncGacha>>

export function syncPage(result: SyncResult, records: Partial<ZZZ.DBMap['gacha']>, history: GachaHistory, now = Date.now()) {
  const report = buildGachaReport('抽卡分析', records, now, history)
  const rows = poolNames.map(name => {
    const pool = typeof report === 'string' ? undefined : report.pools.find(row => row.name === name)
    const official = result.official.includes(name)
    const failed = !official && result.detailFailed
    const source = official ? '官方历史' : failed ? '本地保留' : result.mode === '国服同步' ? '逐抽回退'
      : result.mode === '链接导入' ? '链接导入' : '逐抽接口'
    const added = result.detailCounts[name]
    const status = result.detailFailed ? '更新失败' : added === undefined ? '未补充'
      : !history[name] ? '已收录' : pool?.complete ? '完整' : '部分'
    const details = (records[name]?.length ?? 0)
    return {
      name, source, status, failed, count: pool?.count ?? 0, gold: pool?.sCount ?? 0, pity: pool?.pity ?? 0,
      newGold: result.newGold[name], details, added
    }
  })
  const time = new Date(now).toLocaleString('zh-CN', { hour12: false })
  const count = rows.reduce((n, row) => n + row.count, 0)
  const gold = rows.reduce((n, row) => n + row.gold, 0)
  const added = rows.reduce((n, row) => n + (row.added ?? 0), 0)
  const warning = result.detailFailed ? '逐抽明细更新失败，已保留原有数据'
    : rows.some(row => row.source === '逐抽回退') ? '部分官方历史暂不可用，已改查逐抽记录' : ''
  const text = [result.mode + ' · 已收录 ' + count + ' 抽 · S ' + gold + ' · 新增明细 ' + added,
    ...rows.map(r => `${r.name} · ${r.source} · ${r.count} 抽 · S ${r.gold} · 已垫 ${r.pity} · 明细${r.status} ${r.details}`),
    warning].filter(Boolean).join('\n')
  return { mode: result.mode, rows, count, gold, added, time, warning, text }
}
