import assert from 'node:assert/strict'
import { test } from 'node:test'
import { annualHighlights, agentRecords, versionRecords, dataStatus } from '../dist/lib/gacha/insights.js'
import { buildGachaReport } from '../dist/lib/gacha/report.js'
import { monthlyGacha } from '../dist/lib/gacha/monthly.js'

test('月度抽数不把跨月的 S 级间隔全算到出 S 月份，历史和逐抽不重复计数', () => {
  const hit = (month, count, up, sort) => ({
    sort, up, count, item: { name: '雅', item_id: '1091', item_type: '代理人', time: '2026-' + month + '-03 12:30:00' }
  })
  const hits = [hit('10', 15, false, 15), hit('11', 77, true, 92), hit('12', 82, true, 174)]
  const history = { 独家频段: { hits, count: 174, pity: 0 } }
  const data = monthlyGacha({ 独家频段: [{ ...hits[2].item, rank_type: '4' }, { ...hits[1].item, rank_type: '3' }] }, history)
  assert.equal(data.count, 174)
  assert.equal(data.unassigned, 170)
  assert.deepEqual(data.months.map(row => [row.month, row.pulls, row.gold, row.up]), [
    ['2026-12', 1, 1, 1], ['2026-11', 2, 1, 1], ['2026-10', 1, 1, 0]
  ])
  assert.deepEqual(data.limited.map(p => p.name), ['独家频段', '独家重映', '音擎频段', '音擎回响'])
  const [pool] = data.limited
  assert.deepEqual([pool.wins, pool.losses, pool.guaranteed, pool.unknown], [1, 1, 1, 0])
  assert.deepEqual(pool.bins.map(row => row.count), [1, 0, 0, 1, 1])
  assert.equal(data.rate, '50.0%')
  const partial = monthlyGacha({ 独家频段: [{ ...hits[2].item, rank_type: '4' }] })
  assert.equal(partial.rate, '—')
  assert.equal(partial.skipped, 1)
  assert.equal(partial.limited[0].unknown, 1)
  assert.equal(partial.unassigned, 0)
  assert.match(monthlyGacha(null), /未查询到/)
})

test('四种限定池分别统计保底和出 S 间隔，常驻、邦布只计入全频段汇总', () => {
  const pool = (count, up) => ({
    count, pity: 0, hits: [{ count, sort: count, up, item: { name: '雅', item_id: '1091', time: '2026-10-10 10:00:00' } }]
  })
  const data = monthlyGacha(null, {
    独家频段: pool(18, false), 独家重映: pool(38, true), 音擎频段: pool(57, false), 音擎回响: pool(76, true),
    常驻频段: pool(90, false), 邦布频段: pool(80, false)
  })
  assert.equal(data.gold, 6)
  assert.equal(data.months[0].gold, 6)
  assert.equal(data.up, 2)
  assert.deepEqual(data.limited.map(p => [p.wins, p.losses, p.guaranteed]), [[0,1,0], [1,0,0], [0,1,0], [1,0,0]])
  data.limited.forEach((p, i) => {
    assert.equal(p.samples, 1)
    assert.equal(p.bins[i].percent, 100)
  })
})

test('跨年大保底、同池同秒十连、代理人和版本筛选复用同一出金序列', () => {
  const time = '2026-01-01 00:00:00'
  const item = { name: '雅', item_type: '代理人', item_id: '1091', rank_type: '4', time }
  const hits = [
    { item: { ...item, time: '2025-12-31 18:00:00', item_id: '1' }, up: false, count: 75, sort: 75 },
    { item, up: true, count: 12, sort: 87 }, { item, up: true, count: 1, sort: 88 }
  ]
  const history = { 独家频段: { hits, count: 88, pity: 0 } }
  const records = { 独家频段: [item, item, ...Array(8).fill({ ...item, item_id: '2', rank_type: '3' })] }
  const report = buildGachaReport('全部抽卡记录', records, Date.now(), history)
  const month = monthlyGacha(records, history, '2026-01')
  assert.deepEqual([month.count, month.gold, month.limited[0].guaranteed, month.rate, month.lowerBound], [10, 2, 1, '100.0%', true])
  assert.match(monthlyGacha(records, history, '2027'), /暂无/)
  const annual = annualHighlights('2026', report, records, history)
  assert.deepEqual(annual.map(x => x.value), ['1 抽', '12 抽', '雅', '1 次', '0 次', '≥1 次'])
  assert.equal(agentRecords(1091, '雅', report, records, history).count, 2)
  const period = { kind: '独家频段', version: '2.5上半', start: time, end: '2026-01-31 00:00:00' }
  const version = versionRecords('2.5', [period, period], report, records, history)
  assert.deepEqual([version.count, version.up, version.partial], [10, 2, true])
  assert.match(versionRecords('2.6', [period], report, records, history), /尚未收录/)
  assert.equal(dataStatus(report, records, history)[0].status, '部分')
})

test('先按同频段连续出金配对，首个目标 UP 也合并上一金，不跨池或跨其他 UP', () => {
  const hit = (name, count, sort, up = true) => ({
    up, count, sort,
    item: { name, item_id: name === '雅' ? '1091' : '1', item_type: '代理人', time: '2026-01-01 00:00:00' }
  })
  const history = {
    独家频段: {
      count: 202, pity: 0, hits: [
        hit('丽娜', 50, 50, false), hit('雅', 20, 70), hit('雅', 12, 82),
        hit('珂蕾妲', 70, 152, false), hit('安比', 35, 187), hit('雅', 15, 202)
      ]
    },
    独家重映: { count: 75, pity: 0, hits: [hit('猫又', 75, 75, false)] },
    常驻频段: { count: 55, pity: 0, hits: [{
      ...hit('雅', 55, 55, false), item: { ...hit('雅', 55, 55, false).item, time: '2026-01-02 00:00:00' }
    }] }
  }
  const report = buildGachaReport('全部抽卡记录', null, Date.now(), history)
  const data = agentRecords(1091, '雅', report, null, history)
  assert.equal(data.count, 4)
  assert.equal(data.up, 3)
  assert.deepEqual(data.summary, { total: 97, avg: '32.3', lost: 1, unknown: 0, partial: false })
  assert.deepEqual(data.rows.map(row => [row.number, row.run?.total]), [[4, undefined], [3, 15], [2, 12], [1, 70]])
  assert.equal(data.rows.at(-1).run.lost, '丽娜')
})

test('仅有逐抽片段时，首金不武断判定没歪，已知歪的间隔按下限统计', () => {
  const item = { name: '雅', item_type: '代理人', item_id: '1091', rank_type: '4', time: '2025-01-01 00:00:00' }
  const analyze = pulls => {
    const records = { 独家频段: pulls }
    const report = buildGachaReport('全部抽卡记录', records)
    return agentRecords(1091, '雅', report, records, {})
  }
  const first = analyze([item])
  assert.equal(first.summary.unknown, 1)
  assert.equal(first.summary.partial, true)
  const next = analyze([item, { ...item, name: '丽娜', item_id: '1' }, { ...item, rank_type: '2', item_id: '2' }])
  assert.deepEqual(next.summary, { total: 3, avg: '3.0', lost: 1, unknown: 0, partial: true })
  assert.equal(next.rows[0].run.extra, 2)
})
