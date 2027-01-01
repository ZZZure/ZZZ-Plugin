import type { Mys } from '#interface'

const clock = (seconds: number) =>
  String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')

/** 拟境的 challenge_time 是战斗时长，统一按总分钟和秒展示。 */
export function holoBossStats(data: Mys.HoloBoss) {
  let stars = 0, seconds = 0, cleanCount = 0
  const rooms = (data.list ?? []).filter(Boolean).map(row => {
    const time = row.challenge_time
    const duration = (time?.hour ?? 0) * 3600 + (time?.minute ?? 0) * 60 + (time?.second ?? 0)
    const clean = !!row.boss?.medal?.is_no_injured
    stars += row.star ?? 0
    seconds += duration
    if (clean) cleanCount++
    return { row, clean, elapsed: time ? clock(duration) : '—' }
  })
  return { rooms, stars, seconds, cleanCount, totalTime: clock(seconds) }
}

export type HoloBossStats = ReturnType<typeof holoBossStats>

/** 同星先比较用时，再比较无伤间数。成绩相同保留首次达成时间。 */
export function compareHoloBoss(a: HoloBossStats, b: HoloBossStats) {
  return b.stars - a.stars || a.seconds - b.seconds || b.cleanCount - a.cleanCount
}
