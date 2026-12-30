import type { Mys } from '#interface'

// 爬塔详情接口不含起止时间，已结束赛季沿用米游社公布的周期。
const seasons = [
  { id: 4, name: '狂澜' },
  { id: 3, name: '荣耀', period: '2025.07.16 – 2026.03.23' },
  { id: 2, name: '末路', period: '2025.01.22 – 2025.07.15' },
  { id: 1, name: '拟真鏖战试炼' }
] as const

type Agent = Mys.ClimbingTower['climbing_tower_s3']['display_avatar_rank_list'][number]

function agentRank({ rank_percent, display_rank }: Agent) {
  if (display_rank === false || !Number.isFinite(rank_percent) || rank_percent < 0 || (!display_rank && !rank_percent)) return null
  // 仅选用背景时取整，实际百分比保留两位小数。
  const percent = rank_percent / 100
  const tier = Math.max(1, Math.floor(percent))
  const bg = tier === 1 ? 1 : tier === 2 ? 2 : tier <= 5 ? 3 : tier <= 20 ? 4 : 5
  return { percent: percent.toFixed(2), bg }
}

export function towerSeasons(tower: Mys.ClimbingTower) {
  return seasons.flatMap(season => {
    const data = tower[`climbing_tower_s${season.id}`]
    if (!data) return []
    const list = 'display_avatar_rank_list' in data ? data.display_avatar_rank_list : []
    return [{
      ...season,
      layer: 'layer_info' in data ? data.layer_info : data,
      mvp: 'mvp_info' in data ? data.mvp_info : data,
      agents: (list || []).map(agent => ({ ...agent, rank: agentRank(agent) }))
    }]
  })
}
