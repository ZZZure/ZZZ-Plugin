import { calendarPage, type CalendarData } from './calendar.js'
import fetch from 'node-fetch'

const endpoint = 'https://announcement-api.mihoyo.com/common/nap_cn/announcement/api/getActivityList'
// 公共国服日程，沿用公告查询的占位 UID，不发送用户凭据或使用个人任务状态。
const params = new URLSearchParams({
  game: 'nap', game_biz: 'nap_cn', lang: 'zh-cn', bundle_id: 'nap_cn_cloudpc',
  channel_id: '1', level: '60', platform: 'pc', region: 'prod_gf_cn', uid: '12345678'
})

async function fetchCalendar() {
  const response = await fetch(endpoint + '?' + params, { signal: AbortSignal.timeout(6000), size: 1024 * 1024 })
  if (!response.ok) throw new Error('日历接口异常 ' + response.status)
  const result = await response.json() as { retcode: number, data?: CalendarData }
  if (result.retcode !== 0 || !result.data) throw new Error('日历接口返回错误 ' + result.retcode)
  const data = result.data
  // 校验后再替换缓存，避免异常响应覆盖仍有效的版本日程。
  calendarPage(data)
  return { data, fetched: Date.now() }
}

type CalendarCache = Awaited<ReturnType<typeof fetchCalendar>>
let cache: CalendarCache | undefined
let retryAt = 0
const key = 'ZZZ:CALENDAR:CN:1'
let loading: Promise<void> | undefined
let generation = 0

function serverTime(entry: CalendarCache) {
  return Number(entry.data.cur_time) + Math.floor((Date.now() - entry.fetched) / 1000)
}

function fresh(entry?: CalendarCache) {
  return entry && Date.now() - entry.fetched < 600000 && serverTime(entry) < Number(entry.data.version_info.end_time)
}

async function refresh(version: number) {
  // 冷启动先恢复公共日程，倒计时始终按服务器时间与本地经过时长重算。
  if (!cache && typeof redis !== 'undefined') {
    try {
      const value = await redis.get(key)
      if (version !== generation) return
      if (value) {
        const entry: CalendarCache = JSON.parse(value)
        calendarPage(entry.data)
        if (Number.isFinite(entry.fetched) && entry.fetched <= Date.now() &&
            serverTime(entry) < Number(entry.data.version_info.end_time)) cache = entry
      }
    } catch (error) {
      logger.warn('[ZZZ-Plugin] 日历缓存不可读，尝试在线刷新', error)
    }
  }
  if (fresh(cache)) return
  try {
    const next = await fetchCalendar()
    if (version !== generation) return
    const ttl = Number(next.data.version_info.end_time) - serverTime(next)
    if (ttl <= 0) throw new Error('日历版本已过期')
    cache = next
    if (typeof redis !== 'undefined') {
      await redis.set(key, JSON.stringify(next), { EX: ttl }).catch((err: unknown) =>
        logger.warn('[ZZZ-Plugin] 日历缓存写入失败', err))
    }
  } catch (error) {
    if (version !== generation) return
    retryAt = Date.now() + 30000
    logger.warn('[ZZZ-Plugin] 活动日历获取失败', error)
  }
}

export async function officialCalendar() {
  if (!fresh(cache) && Date.now() >= retryAt) {
    const version = generation
    loading ??= refresh(version).finally(() => { if (generation === version) loading = undefined })
    await loading
  }
  const stale = !fresh(cache)
  if (!cache || serverTime(cache) >= Number(cache.data.version_info.end_time)) return
  return { data: cache.data, now: serverTime(cache), stale }
}

export function calendarStatus() {
  if (loading) return '刷新中'
  if (Date.now() < retryAt) return '刷新失败'
  if (!cache) return '暂无缓存'
  if (serverTime(cache) >= Number(cache.data.version_info.end_time)) return '已过期'
  return Math.floor((Date.now() - cache.fetched) / 60000) + ' 分钟前'
}

export async function clearCalendarCache() {
  generation++
  loading = undefined
  retryAt = 0
  cache = undefined
  if (typeof redis !== 'undefined') await redis.del(key)
}
