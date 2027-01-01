import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rulePrefix } from './helpers/panel-fixture.mjs'
import { GACHA_EMOJI, gachaEmojiPool } from '../dist/lib/gacha/emoji.js'
import { applyGachaThemes, buildGachaReport, gachaReportPattern, loadGachaIcons } from '../dist/lib/gacha/report.js'

const query = new RegExp(rulePrefix + gachaReportPattern)
function pulls(ranks, item_type = '代理人') {
  return Array.from(ranks, (rank_type, i) => ({
    id: String(i), item_id: String(i), item_type, rank_type, name: '星见雅',
    time: '2025-12-' + String(28 - i % 28).padStart(2, '0') + ' 12:00:00'
  }))
}

const records = {
  独家频段: pulls('23422432'),
  独家重映: pulls('23'),
  音擎频段: pulls('344', '音擎'),
  音擎回响: pulls('42', '音擎'),
  常驻频段: pulls('3324'),
  邦布频段: pulls('224', '邦布')
}

test('抽卡总览、编号、分类和具体频段共用一套指令，不匹配刷新或链接', () => {
  for (const cmd of ['抽卡分析', '抽卡记录', '抽卡统计']) {
    assert.match('#zzz' + cmd, query)
    const home = buildGachaReport(cmd, records)
    assert.equal(home.mode, 'overview')
    assert.equal(home.folder.length, 4)
    assert.equal(home.pools.length, 6)
    assert.equal(home.count, 22)
    assert.equal(home.sCount, 7)
    assert.equal(home.sCount + home.aCount + home.bCount, home.count)
    for (const group of home.folder) {
      const message = group.title + '抽卡记录'
      assert.match('/zzz' + message, query)
      const detail = buildGachaReport(message, records)
      assert.deepEqual(detail, buildGachaReport('抽卡分析' + group.id, records))
      assert.deepEqual(detail.pools.map(p => p.name), group.pools.map(p => p.name))
    }
  }
  for (const cmd of ['角色抽卡记录', '抽卡分析 2', '代理人抽卡分析', '武器抽卡统计', '全部抽卡记录', '音擎回响抽卡记录']) {
    assert.match('#绝区零' + cmd, query)
  }
  for (const cmd of ['更新抽卡记录', '获取抽卡链接', '抽卡帮助', '抽卡分析0.5', '某人抽卡记录', '抽卡记录-1', '角色抽卡记录 2', '全部抽卡记录2']) {
    assert.doesNotMatch('#绝区零' + cmd, query)
  }
  assert.equal(buildGachaReport('重映抽卡记录', records).count, 2)
  assert.equal(buildGachaReport('回响抽卡记录', records).count, 2)
})

test('分类头图跟随对应频段的平均 UP 或平均出 S 评级，主频段优先', () => {
  const hit = count => pulls('4' + '2'.repeat(count - 1))
  const tags = ['欧狗在此', '小欧一把', '平稳保底', '运气不好', '非到极致']
  for (const [name, counts] of [
    ['独家频段', [74, 87, 99, 105, 106]], ['音擎频段', [62, 75, 88, 99, 100]],
    ['常驻频段', [53, 60, 68, 73, 74]], ['邦布频段', [51, 55, 61, 68, 69]]
  ]) {
    for (const [i, count] of counts.entries()) {
      const report = buildGachaReport(name + '抽卡记录', { [name]: hit(count) })
      assert.equal(report.pools[0].tag, tags[i])
      assert.equal(gachaEmojiPool(report), GACHA_EMOJI[tags[i]])
    }
  }
  const saved = { 独家频段: hit(80), 独家重映: hit(10), 音擎回响: hit(90) }
  const group = cmd => gachaEmojiPool(buildGachaReport(cmd, saved))
  assert.equal(group('角色抽卡记录'), GACHA_EMOJI.小欧一把)
  assert.equal(group('重映抽卡记录'), GACHA_EMOJI.欧狗在此)
  assert.equal(group('抽卡分析2'), GACHA_EMOJI.运气不好)
  assert.equal(group('抽卡分析'), undefined)
  assert.equal(group('全部抽卡记录'), undefined)
  saved.独家频段[0].name = '丽娜'
  assert.equal(group('独家频段抽卡记录'), undefined)
  assert.equal(group('角色抽卡记录'), GACHA_EMOJI.欧狗在此)
  saved.独家重映 = pulls('222')
  assert.equal(group('角色抽卡记录'), undefined)
})

test('独立统计不同池的垫抽、最早一段、连续出 S、未出 S 和不适用的 UP', () => {
  const [agent, rerun, engine, echo, standard, buddy] = buildGachaReport('全部抽卡记录', records).pools
  assert.deepEqual(agent.hits.map(h => h.count), [3, 3])
  assert.equal(agent.avgS, '3.0')
  assert.equal(agent.pity, 2)
  assert.equal(agent.noWai, '100%')
  assert.equal(rerun.pity, 2)
  assert.equal(rerun.sCount, 0)
  assert.equal(rerun.avgS, '—')
  assert.deepEqual(engine.hits.map(h => h.count), [1, 1])
  assert.equal(echo.pity, 0)
  assert.equal(echo.avgUp, '2.0')
  assert.equal(standard.limited, false)
  assert.equal(buddy.limited, false)
  assert.ok([standard, buddy].every(pool => pool.hits.every(hit => !hit.up)))
  const custom = pulls('444')
  custom[0].name = '丽娜'
  custom[1].time = '2026-07-29 00:00:01'
  custom[1].item_id = custom[2].item_id = '1221'
  const pool = buildGachaReport('独家频段抽卡记录', { 独家频段: custom }).pools[0]
  assert.deepEqual(pool.hits.map(hit => hit.up), [false, false, true])
})

test('分类整图展示所有 S 级记录，总览中独家和音擎频段各展示最近六次，其他频段各三次', () => {
  const saved = { 独家频段: pulls('234'.repeat(72)), 独家重映: pulls('244'.repeat(20)) }
  const before = JSON.stringify(saved)
  const all = buildGachaReport('全部抽卡记录', saved)
  assert.equal(all.sCount, 112)
  assert.equal(all.pools.flatMap(pool => pool.hits).length, 112)
  const home = buildGachaReport('抽卡分析', saved)
  assert.deepEqual(home.pools.map(pool => pool.hits.length), [6, 3, 0, 0, 0, 0])
  const detail = buildGachaReport('角色抽卡记录', saved)
  assert.equal(detail.count, all.count)
  assert.equal(detail.sCount, all.sCount)
  assert.deepEqual(detail.pools.map(pool => pool.hits.length), [72, 40])
  assert.deepEqual(detail.pools, all.pools.slice(0, 2))
  assert.equal(JSON.stringify(saved), before)
  assert.match(buildGachaReport('音擎抽卡记录', saved), /查看其他卡池/)
  assert.match(buildGachaReport('抽卡分析5', saved), /请选择/)
  for (const none of [null, {}, { 独家频段: [] }]) {
    assert.match(buildGachaReport('抽卡分析', none), /%更新抽卡记录/)
  }
})

test('限定频段的总览、分类与全量统计一致，展示的头像数不影响 UP 统计', () => {
  const saved = Object.fromEntries(Object.keys(records).map(name => {
    const list = pulls('4'.repeat(9), records[name][0].item_type)
    list[0].name = list[8].name = '丽娜'
    return [name, list]
  }))
  const home = buildGachaReport('抽卡分析', saved)
  const all = buildGachaReport('全部抽卡记录', saved)
  assert.deepEqual(home.pools.map(p => p.hits.length), [6, 3, 6, 3, 3, 3])
  for (const [i, pool] of home.pools.entries()) {
    const detail = buildGachaReport(pool.name + '抽卡记录', saved).pools[0]
    assert.deepEqual(detail, all.pools[i])
    assert.deepEqual(pool, { ...detail, hits: detail.hits.slice(0, pool.recentLimit) })
    assert.equal(pool.showUp, pool.limited)
    if (pool.limited) assert.deepEqual([pool.sCount, pool.upCount, pool.nonUpCount], [9, 7, 2])
  }
})

test('NEW 按抽卡时间逐条判断，含当前和恰好 12 小时，排除未来、异常时间和邦布', () => {
  const now = Date.parse('2026-07-30T02:00:00+08:00')
  const times = ['2026-07-30 02:00:01', '2026-07-30 02:00:00', '2026-07-29 14:00:00', '2026-07-29 13:59:59', 'invalid']
  const items = pulls('44444').map((item, i) => ({ ...item, time: times[i], uid: '123456789' }))
  const engine = { ...items[1], item_type: '音擎' }
  const saved = {
    独家频段: items, 独家重映: [items[2]], 音擎频段: [engine], 音擎回响: [engine],
    常驻频段: [engine, items[2]], 邦布频段: [{ ...items[1], item_type: '邦布' }]
  }
  const flags = cmd => buildGachaReport(cmd, saved, now).pools.map(p => p.hits.map(h => h.isNew))
  const all = flags('全部抽卡记录')
  assert.deepEqual(all, [[false, true, true, false, false], [true], [true], [true], [true, true], [false]])
  assert.deepEqual(flags('抽卡分析'), all)
  assert.deepEqual(flags('角色抽卡记录'), all.slice(0, 2))
  assert.equal(buildGachaReport('音擎抽卡记录', saved, now + 12 * 3600000 + 1).pools[0].hits[0].isNew, false)
  assert.ok(!('isNew' in engine))
})

test('抽卡时间优先使用接口时区，旧记录按服务器时区计算', () => {
  const now = Date.parse('2026-07-30T00:00:00Z')
  const list = [
    { uid: '1000000000', time: '2026-07-29 07:00:00' },
    { uid: '1500000000', time: '2026-07-30 01:00:00' },
    { uid: '1300000000', time: '2026-07-30 08:00:00' },
    { uid: '1700000000', time: '2026-07-29 19:59:59' },
    { uid: '1000000000', time: '2026-07-30 08:00:00', region_time_zone: 8 }
  ].map(data => ({ ...pulls('4')[0], ...data }))
  const report = buildGachaReport('角色抽卡记录', { 独家频段: list }, now)
  assert.deepEqual(report.pools[0].hits.map(h => h.isNew), [true, true, true, false, true])
})

test('各频段按各自阈值标记低抽数、普通和高抽数，含临界值', () => {
  for (const [name, low, high] of [
    ['独家频段', 60, 80], ['独家重映', 60, 80], ['常驻频段', 60, 80],
    ['音擎频段', 50, 70], ['音擎回响', 50, 70], ['邦布频段', 50, 70]
  ]) {
    const counts = [1, low, low + 1, high - 1, high, high + 1]
    const list = pulls(counts.map(n => '4' + '2'.repeat(n - 1)).join(''))
    const pool = buildGachaReport(name + '抽卡记录', { [name]: list }).pools[0]
    assert.deepEqual(pool.hits.map(h => h.count), counts)
    assert.deepEqual(pool.hits.map(h => h.color), ['early', 'early', '', '', 'late', 'late'])
  }
})

test('总览和长图按代理人 ID 取面板立绘色，缺色回退属性色，音擎和邦布不借用同 ID 的立绘色', () => {
  const saved = {
    独家频段: pulls('444'),
    常驻频段: [...pulls('4', '音擎'), ...pulls('4')],
    邦布频段: pulls('4', '邦布')
  }
  saved.独家频段[1].item_id = '1091'
  saved.独家频段[2].item_id = '1041'
  for (const cmd of ['抽卡分析', '全部抽卡记录', '角色抽卡记录']) {
    const report = buildGachaReport(cmd, saved)
    let calls = 0
    applyGachaThemes(report, () => {
      calls++
      return [{ id: 0, vertical_painting_color: ' #ab12CD ' }, { id: 1091, vertical_painting_color: 'invalid' }]
    })
    assert.equal(calls, 1)
    const agents = report.folder[0]?.pools[0] ?? report.pools[0]
    assert.deepEqual(agents.hits.map(h => [h.tone, h.portraitClass]), [['#ab12CD', ''], ['#05777a', ''], ['#febb2e', '']])
    if (cmd !== '角色抽卡记录') {
      const others = report.pools.slice(4).flatMap(pool => pool.hits)
      assert.deepEqual(others.map(h => [h.tone, h.portraitClass]), [['', 'rarity-S'], ['#ab12CD', ''], ['', 'rarity-S']])
    }
  }
  applyGachaThemes(buildGachaReport('音擎抽卡记录', records), assert.fail)
})

test('仅加载可见的图标，重复获取复用图标，缺图时保留抽数和名称', async () => {
  const list = pulls('4'.repeat(35))
  list[1].item_id = list[0].item_id
  const report = buildGachaReport('抽卡分析', { 独家频段: list })
  const calls = []
  await loadGachaIcons(report, async item => {
    calls.push(item.item_id)
    if (item.item_id === '2') throw Error('offline')
    return 'avatar.webp'
  })
  assert.deepEqual(calls.sort(), ['0', '2', '3', '4', '5'])
  assert.deepEqual(report.pools[0].hits.map(hit => hit.icon), ['avatar.webp', 'avatar.webp', '', 'avatar.webp', 'avatar.webp', 'avatar.webp'])
  assert.equal(report.pools[0].hits[2].item.name, '星见雅')
  assert.equal(report.pools[0].hits[2].count, 1)
})
