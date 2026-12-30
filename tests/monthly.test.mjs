import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildMonthlySummary, Monthly } from '../dist/model/monthly.js'

test('月报按查询年月展示，缺少明细时保留各项收入', () => {
  const report = new Monthly({ data_month: '202601', month_data: {
    list: [{ data_type: 'PolychromesData', count: 123456 }, { data_type: 'MatserTapeData', count: 18 }],
    income_components: null
  } })
  assert.equal(report.query_full_date, '2026年1月')
  assert.deepEqual(report.month_data.overview, { poly: 123456, tape: 18, boopon: 0 })
  assert.deepEqual(report.month_data.income_components, [])
})

function record(month, poly, sources) {
  return {
    data_month: month,
    month_data: {
      list: [
        { data_type: 'PolychromesData', count: poly },
        { data_type: 'MatserTapeData', count: 4 },
        { data_type: 'BooponsData', count: 7 }
      ],
      income_components: sources.map(([action, num, percent]) => ({ action, num, percent }))
    }
  }
}

test('跨年统计仅累计有记录的月份，菲林条以最高月份为基准，按来源对齐各月数量和占比', () => {
  const saved = [
    record('202511', 100, [['mail_rewards', 60, 60], ['event_rewards', 40, 40]]),
    record('202603', 200, [['event_rewards', 180, 90], ['mail_rewards', 20, 10], ['growth_rewards', 0, 0]])
  ]
  const before = JSON.stringify(saved)
  const { rows, totals, range, sources } = buildMonthlySummary(saved)
  assert.equal(range, '2025.11 – 2026.03')
  assert.deepEqual(totals, { poly: 300, tape: 8, boopon: 14 })
  assert.deepEqual(sources.map(s => [s.name, s.amount]), [['活动奖励', 220], ['邮件奖励', 80], ['成长奖励', 0]])
  assert.deepEqual(rows.map(r => [r.date, r.width]), [['2026.03', 100], ['2025.11', 50]])
  assert.deepEqual(rows[0].sources.map(s => s.num), [180, 20, 0])
  assert.deepEqual(rows[1].sources.map(s => s?.percent ?? null), [40, 60, null])
  assert.equal(JSON.stringify(saved), before)
})

test('无明细、单月零收入及空列表均可安全处理', () => {
  assert.equal(buildMonthlySummary([]), null)
  const result = buildMonthlySummary([record('202610', 0, []), { data_month: '202603', month_data: null }])
  assert.equal(result.range, '2026.10')
  assert.deepEqual(result.sources, [])
  assert.equal(result.rows[0].width, 0)
})
