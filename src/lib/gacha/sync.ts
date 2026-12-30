import { fetchHistory, poolNames, type GachaHistory, type ReadHistory } from './history.js'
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
  const lines: string[] = []
  if (synced.length) {
    const total = synced.reduce((n, name) => n + history[name]!.count, 0)
    const gold = synced.reduce((n, name) => n + history[name]!.hits.length, 0)
    lines.push(`已同步国服调频历史 · ${synced.length} 个卡池\n共 ${total} 抽 · S 级 ${gold} 个`)
    for (const name of synced) {
      const pool = history[name]!
      const added = pool.hits.length - (previous[name]?.hits.length ?? 0)
      lines.push(`${name}  ${pool.count} 抽 · S ${pool.hits.length} · 已垫 ${pool.pity}${added ? ' · 新收录 S ' + added : ''}`)
    }
  }
  if (read && failed.length) lines.push('官方历史暂不可用，改查逐抽记录：' + failed.join('、'))
  if (targets.length) {
    try {
      const result = await details(targets)
      const added = targets.reduce((n, name) => n + (result[name]?.added ?? 0), 0)
      lines.push(`逐抽明细新增 ${added} 条`)
      for (const name of failed) {
        const row = result[name]
        if (row) lines.push(`${name}  新增 ${row.added} 条 · 已收录 ${row.total} 条`)
      }
    } catch (error) {
      if (!synced.length) throw error
      lines.push('逐抽明细更新失败，已保留原有数据')
    }
  } else {
    lines.push('已关闭逐抽明细补充')
  }
  return lines.join('\n')
}
