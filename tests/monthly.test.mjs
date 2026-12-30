import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Monthly } from '../dist/model/monthly.js'

test('月报按查询年月展示，缺少明细时保留各项收入', () => {
  const report = new Monthly({ data_month: '202601', month_data: {
    list: [{ data_type: 'PolychromesData', count: 123456 }, { data_type: 'MatserTapeData', count: 18 }],
    income_components: null
  } })
  assert.equal(report.query_full_date, '2026年1月')
  assert.deepEqual(report.month_data.overview, { poly: 123456, tape: 18, boopon: 0 })
  assert.deepEqual(report.month_data.income_components, [])
})
