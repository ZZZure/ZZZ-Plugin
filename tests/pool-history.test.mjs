import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getMapData } from '../dist/utils/file.js'
import {
  appearances, calendarBanners, publicBanners, mergeBanners, lastAppearances, poolSections, versionBanners, isWeapon
} from '../dist/lib/poolHistory.js'

const local = getMapData('PoolHistory')
const groups = [
  { version: '3.4~3.5', start_ts: 1798776000, end_ts: 1800514799, gacha_type: 'GACHA_TYPE_WEAPON_UP',
    cur_item_list: [{ item_id: '14165', name: '', rarity: 'S', count: 37 }], cur_records: [{ uid: 'private' }] }
]

test('历史表各频段日期有效，角色与音擎均可解析，重映和回响保留多 S', () => {
  const list = mergeBanners(local, [], [])
  assert.equal(list.length, local.length)
  const agents = new Set(Object.values(getMapData('PartnerId2Data')).map(i => i.name))
  const weapons = new Set(Object.values(getMapData('WeaponId2Data')).map(i => i.Name))
  for (const row of list) {
    for (const name of [...row.s, ...row.a]) assert.ok((isWeapon(row.kind) ? weapons : agents).has(name), name)
  }
  assert.ok(versionBanners(list, '2.5', '下半').some(p => p.kind === '独家重映' && p.s.length === 3))
  assert.equal(versionBanners(list, '1.0', '上半').length, 2)
  assert.equal(versionBanners(list, '1.00').length, 0)
})

test('公开日历只补新池，同时开放的跨版本卡池各自保留真实结束时间', () => {
  const cal = calendarBanners({
    version_info: { version: '3.4' },
    card_pool_list: [{ name: '卡芙卡/爱丽丝/新代理人 - 限时频段', start_time: '1798776000', end_time: '1799737199' }]
  })
  const official = publicBanners(groups)
  assert.equal(official[0].s[0], '蛛蜕遗歌')
  assert.doesNotMatch(JSON.stringify(official), /private|count|cur_records|uid/)
  const data = mergeBanners(local, official, cal)
  const kafka = data.filter(p => p.s.includes('卡芙卡'))
  assert.equal(kafka.length, 1)
  assert.equal(kafka[0].to, 1800514799000)
  assert.deepEqual(data.find(p => p.source === '官方日历').s, ['新代理人'])
  const old = lastAppearances(data, false, 'S', 1798775999000)
  assert.ok(old.some(p => p.name === '爱丽丝' && p.days > 0))
  assert.ok(!old.some(p => p.name === '卡芙卡'))
  const active = lastAppearances(data, false, 'S', 1798776000000)
  const previous = old.find(p => p.name === '爱丽丝')
  assert.deepEqual(active.filter(p => p.name === '爱丽丝'), [{ name: '爱丽丝', days: 0, count: previous.count + 1 }])
  assert.equal(active.find(p => p.name === '卡芙卡').days, 0)
  assert.equal(lastAppearances(data, true, 'S', kafka[0].to).find(p => p.name === '蛛蜕遗歌').days, 0)
  assert.equal(lastAppearances(data, true, 'S', kafka[0].to + 86400000).find(p => p.name === '蛛蜕遗歌').days, 1)
})

test('异常预告和无效缓存不阻断本地卡池查询，重复角色只列一次', () => {
  const broken = [null, { name: 3 }, { name: '周年 - 限时频段', start_time: 5, end_time: 1 }]
  assert.deepEqual(calendarBanners({ card_pool_list: broken }), [])
  assert.deepEqual(publicBanners([null, {}, { ...groups[0], cur_item_list: {} }]), [])
  const bad = [null, { ...local[0], start: null }, { ...local[0], a: [null] }]
  const list = mergeBanners([{ ...local[0], s: ['艾莲', '艾莲'] }], bad, [])
  assert.equal(list.length, 1)
  assert.deepEqual(list[0].s, ['艾莲'])
})

test('当期和预告都先展示角色行再展示音擎行，不同结束时间分别标注', () => {
  const pools = versionBanners(mergeBanners(local, [], []), '3.4')
  const now = Date.parse('2026-12-31T20:00:00+08:00')
  const [current, upcoming] = poolSections(pools, now)
  for (const section of [current, upcoming]) {
    assert.deepEqual(section.lines.map(line => line.map(card => card.weapon)), [[false, false], [true, true]])
  }
  assert.equal(current.state, '进行中')
  assert.equal(current.lines[0][0].end, '')
  assert.equal(upcoming.state, '预告')
  assert.deepEqual(upcoming.lines.map(line => line.map(card => card.end)), [
    ['2027-01-12 14:59', '2027-01-21 14:59'], ['2027-01-12 14:59', '2027-01-21 14:59']
  ])
  const single = poolSections(versionBanners(mergeBanners(local, [], []), '1.0', '上半'), now)
  assert.deepEqual(single[0].lines.map(line => line.length), [1, 1])
})

test('复刻时间线按最近档期倒序，同期共享的 A 级只计一次，预告不影响距上次 UP 的天数', () => {
  const now = Date.parse('2026-12-31T20:00:00+08:00')
  const data = mergeBanners(local, [], [])
  const anby = appearances(data, '安比', now).rows.filter(r => r.version === '1.5上半')
  assert.equal(anby.length, 1)
  assert.match(anby[0].peers, /耀嘉音/)
  assert.match(anby[0].peers, /艾莲/)
  assert.equal(anby[0].rank, 'A')
  const engine = appearances(data, '十方锻星', now)
  assert.equal(engine.rows[0].state, '预告')
  assert.match(engine.summary, /^距上期结束/)
  assert.equal(appearances(data, '卡芙卡', now).summary, '即将开启')
  assert.equal(appearances(data, '挽昼', now).summary, '正在 UP')
})

test('角色和音擎累计 UP 次数只统计已开启档期，共享 A 级与同池复刻按期去重', () => {
  const data = mergeBanners(local, [], [])
  const now = Date.parse('2026-12-31T20:00:00+08:00')
  for (const weapon of [false, true]) {
    for (const rank of ['S', 'A']) {
      const list = lastAppearances(data, weapon, rank, now)
      assert.ok(list.length > 0)
      for (const { name, count } of list) {
        const history = appearances(data, name, now).rows
        assert.equal(count, history.filter(p => p.from <= now).length, name)
      }
    }
  }
  assert.equal(lastAppearances(data, false, 'S', now).find(p => p.name === '雅').count, 2)
  assert.equal(lastAppearances(data, true, 'S', now).find(p => p.name === '十方锻星').count, 2)
})

test('全版本时间轴不丢失任何档期，跨版本结束时间分开显示', async () => {
  const { bannerTimeline } = await import('../dist/lib/poolHistory.js')
  const periods = mergeBanners(local, [], [])
  const rows = bannerTimeline(periods, Date.parse('2027-01-01T16:00:00+08:00'))
  assert.equal(rows.flatMap(row => row.lines.flat()).length, periods.length)
  assert.ok(rows.every(row => row.lines[0].every(p => !isWeapon(p.kind)) && row.lines[1].every(p => isWeapon(p.kind))))
  assert.ok(rows.some(row => row.state === '进行中'))
})
