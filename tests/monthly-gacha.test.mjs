import assert from 'node:assert/strict'
import { test } from 'node:test'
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
