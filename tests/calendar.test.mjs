import { loadSource } from './helpers/isolated-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { calendarPage } from '../dist/lib/calendar.js'

const start = Date.parse('2026-12-02T06:00:00+08:00') / 1000
const day = 86400
const end = start + 42 * day
const period = (name, from, to) => ({ name, start_time: String(from), end_time: String(to) })
const fixture = () => ({
  version_info: { version: '3.4', start_time: String(start), end_time: String(end) },
  cur_time: String(Date.parse('2026-12-31T00:15:00+08:00') / 1000),
  card_pool_list: [
    { ...period('甲/乙 - 限时频段', start, end - 1), card_avatar: 'avatar', card_rarity: 'rarity' }
  ],
  activity_list: [
    { ...period('跨期', start, end + 42 * day - 1), reward_icons: ['a', 'b'], order: '5' },
    { ...period('已结束', start - day, start + day), order: '1' },
    { ...period('元旦', start + day * 30, end - 3600), order: '3' }
  ]
})

test('按北京时间计算跨年版本周次、日程位置、有效日期和倒计时', () => {
  const page = calendarPage(fixture())
  assert.deepEqual(page.today, { date: '12/31', time: '00:15', weekday: '星期四' })
  assert.equal(page.end, '01/13')
  assert.equal(page.weeks.length, 6)
  assert.equal(page.weeks.findIndex(week => week.current), 4)
  assert.ok(page.marker > 68 && page.marker < 69)
  assert.deepEqual([page.active, page.future, page.ended], [2, 1, 1])
  assert.deepEqual(page.rows.map(row => row.title), ['甲 / 乙', '跨期', '元旦', '已结束'])
  const [pool, long, next, old] = page.rows
  assert.deepEqual(pool.images, ['avatar'])
  assert.equal(pool.rarity, 'rarity')
  assert.equal(long.continued, true)
  assert.equal(long.width, 100)
  assert.equal(long.dates, '12/02 06:00 – 02/24 05:59')
  assert.deepEqual(long.images, ['a', 'b'])
  assert.equal(old.left, 0)
  assert.match(old.dates, /^12\/01/)
  assert.equal(next.remaining, '1天5小时后开启')
  assert.equal(next.layout, 'before')
})

test('开始与结束秒均在活动内，倒计时随时间重新计算，不使用个人领取状态', () => {
  const data = fixture()
  data.activity_list = [{ ...period('测试', start + 500, start + 900), status: 3 }]
  const row = offset => calendarPage(data, start + offset).rows.find(item => item.title === '测试')
  assert.equal(row(499).remaining, '1分钟后开启')
  assert.equal(row(500).state, 'active')
  assert.equal(row(900).remaining, '剩余 1分钟')
  assert.equal(row(901).state, 'ended')
  assert.equal(calendarPage(data, end).marker, null)
  assert.equal(calendarPage(data, start).marker, 0)
})

test('短活动保留奖励，异常和完全在版本外的记录不影响其余日程', () => {
  const data = fixture()
  data.card_pool_list = []
  data.activity_list = [
    null, {}, period('无效', 5, 3), period('上期', start - day, start - 1), period('下期', end, end + day),
    { ...period('一天', start, start + day), reward_icons: ['a', null, 'b', 'c'] }
  ]
  const page = calendarPage(data)
  assert.equal(page.rows.length, 1)
  assert.equal(page.rows[0].layout, 'stacked')
  assert.deepEqual(page.rows[0].images, ['a', 'b', 'c'])
  assert.throws(() => calendarPage({ ...data, version_info: {} }), /格式异常/)
  assert.throws(() => calendarPage({ ...data, cur_time: '错误' }), /格式异常/)
})

test('日历共用并发请求，缺图不丢活动，刷新失败仅回退本期缓存', async () => {
  let now = 0
  let requests = 0
  let icons = 0
  const data = fixture()
  const url = 'https://sdk-webstatic.mihoyo.com/upload/ann/reward.png'
  data.activity_list[0].reward_icons = [url, url, 'https://example.org/untrusted.png']
  const context = vm.createContext({ URLSearchParams, AbortSignal, Date: { now: () => now }, logger: { warn() {} } })
  const deps = {
    '../lib/calendar.js': { calendarPage },
    '../lib/common.js': { rulePrefix: '^#绝区零' },
    '../lib/plugin.js': { ZZZPlugin: class {
      render(path, page) { assert.equal(path, 'calendar/index.html'); return page }
      reply(message) { return message }
    } },
    '../lib/settings.js': { default: { getConfig: () => ({}) } },
    'node-fetch': { default: async target => {
      if (target.includes('/getActivityList?')) {
        requests++
        if (now) throw Error('offline')
        return { ok: true, json: async () => ({ retcode: 0, data }) }
      }
      icons++
      throw Error('image unavailable')
    } }
  }
  const app = new vm.SourceTextModule(readFileSync(new URL('../dist/apps/calendar.js', import.meta.url), 'utf8'), { context })
  deps['./calendar.js'] = deps['../lib/calendar.js']
  await app.link(key => {
    if (['../lib/officialCalendar.js', '../lib/publicImages.js'].includes(key)) {
      return new vm.SourceTextModule(readFileSync(new URL('../dist/lib/' + key.split('/').pop(), import.meta.url), 'utf8'), { context })
    }
    return new vm.SyntheticModule(Object.keys(deps[key]), function () {
      for (const [name, value] of Object.entries(deps[key])) this.setExport(name, value)
    }, { context })
  })
  await app.evaluate()
  const send = () => new app.namespace.Calendar().calendar()
  const [page, second] = await Promise.all([send(), send()])
  assert.equal(requests, 1)
  assert.equal(icons, 1)
  assert.equal(page.rows.find(item => item.title === '跨期').images.length, 0)
  assert.equal(second.rows.length, 4)
  now = 60000
  assert.equal((await send()).today.time, '00:16')
  assert.equal(requests, 1)
  now = 610000
  assert.equal((await send()).stale, true)
  now += 1000
  assert.equal((await send()).stale, true)
  assert.equal(requests, 2)
  now = (end - Number(data.cur_time)) * 1000
  assert.match(await send(), /暂时无法获取/)
})

test('日历先按剩余时间再按预告与结束时间排列，摘要只取最近三项并随当前时间变化', () => {
  const data = fixture()
  data.card_pool_list = []
  data.activity_list = [period('预告', start + 20, end), ...[4, 2, 1, 3].map(n => period(String(n), start, start + n * 3600))]
  const page = calendarPage(data, start)
  assert.deepEqual(page.rows.map(row => row.title), ['1', '2', '3', '4', '预告'])
  assert.equal(page.urgentCount, 4)
  assert.deepEqual(page.ending.map(row => row.title), ['1', '2', '3'])
  assert.equal(calendarPage(data, start + 3601).ending[0].title, '2')
  assert.equal(calendarPage(data, end + 1).ending.length, 0)
})

test('跨进程恢复日历，失败沿用本期数据，清理后不再恢复', async () => {
  let requests = 0, now = 100, saved
  const redis = {
    async get() { return saved },
    async set(key, value, opts) {
      saved = value
      assert.equal(opts.EX, end - Number(fixture().cur_time))
    },
    async del() { saved = undefined }
  }
  const boot = () => loadSource(vm.createContext({
    redis, URLSearchParams, AbortSignal, Date: { now: () => now }, logger: { warn() {} }
  }), 'lib/officialCalendar.ts', {
    './calendar.js': { calendarPage },
    'node-fetch': { default: async () => {
      if (++requests > 1) throw Error('offline')
      return { ok: true, json: async () => ({ retcode: 0, data: fixture() }) }
    } }
  })
  await boot().officialCalendar()
  now += 10000
  const restored = await boot().officialCalendar()
  assert.equal(restored.now, Number(fixture().cur_time) + 10)
  assert.equal(requests, 1)
  now += 600000
  const app = boot()
  assert.equal((await app.officialCalendar()).stale, true)
  await app.clearCalendarCache()
  assert.equal(await boot().officialCalendar(), undefined)
  assert.equal(requests, 3)
})
