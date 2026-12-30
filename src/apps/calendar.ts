import { calendarPage, type CalendarData } from '../lib/calendar.js'
import { rulePrefix } from '../lib/common.js'
import { ZZZPlugin } from '../lib/plugin.js'
import settings from '../lib/settings.js'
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
  return { data, fetched: Date.now(), icons: new Map<string, Promise<string>>() }
}

type CalendarCache = Awaited<ReturnType<typeof fetchCalendar>>
let cache: CalendarCache | undefined
let loading: Promise<CalendarCache> | undefined

async function icon(url: string) {
  if (!url.startsWith('https://sdk-webstatic.mihoyo.com/upload/ann/')) return ''
  const response = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'error', size: 1024 * 1024 })
  const mime = response.headers.get('content-type')?.split(';')[0]
  if (!response.ok || !mime || !/^image\/(png|jpeg|webp)$/.test(mime)) return ''
  return `data:${mime};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`
}

function serverTime(entry: CalendarCache) {
  return Number(entry.data.cur_time) + Math.floor((Date.now() - entry.fetched) / 1000)
}

async function getPage() {
  let stale = false
  if (!cache || Date.now() - cache.fetched >= 600000 || serverTime(cache) >= Number(cache.data.version_info.end_time)) {
    try {
      loading ??= fetchCalendar().finally(() => { loading = undefined })
      cache = await loading
    } catch (error) {
      logger.warn('[ZZZ-Plugin] 活动日历获取失败', error)
      if (!cache || serverTime(cache) >= Number(cache.data.version_info.end_time)) return
      stale = true
    }
  }

  // 只缓存原始日程与图标。每次重新计算倒计时，跨日和活动开关不等缓存过期。
  const { icons } = cache
  const load = (url: string) => {
    let pending = icons.get(url)
    if (!pending) {
      pending = icon(url).catch(() => '')
      icons.set(url, pending)
    }
    return pending
  }
  const page = calendarPage(cache.data, serverTime(cache))
  await Promise.all(page.rows.map(async row => {
    const [images, rarity] = await Promise.all([
      Promise.all(row.images.map(load)),
      row.rarity ? load(row.rarity) : undefined
    ])
    row.images = images.filter(Boolean)
    row.rarity = rarity
  }))
  return { ...page, stale }
}

export class Calendar extends ZZZPlugin {
  constructor() {
    super({
      name: '[ZZZ-Plugin]Calendar',
      dsc: 'zzzCalendar',
      event: 'message',
      priority: settings.getConfig('priority').calendar ?? 70,
      rule: [{ reg: `${rulePrefix}(cal|日历)$`, fnc: 'calendar' }]
    })
  }

  async calendar() {
    const page = await getPage()
    if (!page) return this.reply('暂时无法获取官方活动日历，请稍后再试。')
    if (!page.rows.length) return this.reply('当前版本暂无已公布的活动和限时频段。')
    return this.render('calendar/index.html', page, { scale: ZZZPlugin.widePageScale, waitUntil: 'load' })
  }
}
