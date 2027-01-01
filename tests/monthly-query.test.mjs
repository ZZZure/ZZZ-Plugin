import assert from 'node:assert/strict'
import { test } from 'node:test'
import { monthlyPattern, parseMonthlyQuery } from '../dist/lib/monthlyQuery.js'
import { Monthly } from '../dist/model/monthly.js'

const december = new Date(2026, 11, 30)

test('月报别名支持两位或四位年份与短横线，保留月份、上月和当月查询', () => {
  const pattern = new RegExp('^' + monthlyPattern)
  for (const alias of ['monthly', '菲林', '邦布券', '收入', '月报']) {
    for (const suffix of ['26-12', '2026-12', '26年12月', '2026年12月', '12月']) {
      assert.ok(pattern.test(alias + suffix))
      assert.deepEqual(parseMonthlyQuery(alias + suffix, december), {
        key: '202612', label: '2026年12月', localOnly: false
      })
    }
    assert.equal(parseMonthlyQuery(alias, december).key, '')
    assert.equal(parseMonthlyQuery(alias + '上月', december).key, '202611')
    assert.equal(pattern.test(alias + '统计'), false)
  }
})

test('含当月的三个自然月可联网，更早的只读本地，跨年也按月份计算', () => {
  assert.equal(parseMonthlyQuery('菲林2026年10月', december).localOnly, false)
  assert.deepEqual(parseMonthlyQuery('菲林26-9', december), {
    key: '202609', label: '2026年9月', localOnly: true
  })
  const january = new Date(2027, 0, 1)
  assert.equal(parseMonthlyQuery('月报上月', january).key, '202612')
  assert.equal(parseMonthlyQuery('月报26年11月', january).localOnly, false)
  assert.equal(parseMonthlyQuery('月报2026-10', january).localOnly, true)
  assert.equal(parseMonthlyQuery('收入27-01', january).key, '202701')
})

test('无效月份与未来月份不会意外查询当月', () => {
  for (const message of ['菲林0月', '月报26-13', '月报27年1月', '收入26年', '收入26-']) {
    assert.equal(typeof parseMonthlyQuery(message, december), 'string')
  }
})

test('月报以新的合并名称展示两类奖励，保留已有数据的来源标识', () => {
  const report = new Monthly({ month_data: { income_components: [
    { action: 'shiyu_rewards' }, { action: 'hollow_rewards' }
  ] } })
  assert.deepEqual(report.month_data.income_components.map(item => item.name), ['式舆&危局奖励', '迷宫&空洞奖励'])
})
