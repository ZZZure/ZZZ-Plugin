const refreshing = new Set<string>()
const maxInterval = 1000

export function gachaInterval(value: number) {
  return Number.isFinite(value) ? Math.min(maxInterval, Math.max(0, Math.floor(value))) : 60
}

/** 同一 UID 的两种更新入口共用冷却，执行期间避免并发写入同一份记录。 */
export async function withGachaCooldown<T>(uid: string, interval: number, refresh: () => Promise<T>) {
  const id = String(uid)
  if (refreshing.has(id)) throw new Error('该账号的抽卡记录正在更新，请稍后查看')
  refreshing.add(id)
  try {
    const key = `ZZZ:GACHA:${id}:LASTTIME`
    const seconds = gachaInterval(interval)
    if (seconds > 0) {
      const last = Number(await redis.get(key))
      const remaining = seconds - Math.floor((Date.now() - last) / 1000)
      if (last > 0 && remaining > 0) throw new Error(`抽卡记录刚刚更新过，请在 ${remaining} 秒后重试`)
    }
    const result = await refresh()
    // 按上次成功时间和最新配置计算，调整间隔无需等待旧的冷却到期。
    if (seconds > 0) await redis.set(key, String(Date.now()), { EX: maxInterval })
    return result
  } finally {
    refreshing.delete(id)
  }
}
