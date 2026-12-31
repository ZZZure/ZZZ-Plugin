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
let loading: Promise<CalendarCache> | undefined

function serverTime(entry: CalendarCache) {
  return Number(entry.data.cur_time) + Math.floor((Date.now() - entry.fetched) / 1000)
}

export async function officialCalendar() {
  let stale = false
  if (!cache || Date.now() - cache.fetched >= 600000 || serverTime(cache) >= Number(cache.data.version_info.end_time)) {
    stale = true
    if (Date.now() >= retryAt) {
      loading ??= fetchCalendar().finally(() => { loading = undefined })
      try {
        cache = await loading
        stale = false
      } catch (error) {
        retryAt = Date.now() + 30000
        logger.warn('[ZZZ-Plugin] 活动日历获取失败', error)
      }
    }
  }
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

export function clearCalendarCache() {
  retryAt = 0
  cache = undefined
}
