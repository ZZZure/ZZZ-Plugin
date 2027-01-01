import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Energy, ZZZNoteResp } from '../dist/model/note.js'

test('便笺的回满时间支持跨天、不足一分钟和已回满', () => {
  const energy = (current, seconds, max = 240) => new Energy({ current, max }, seconds).progress
  assert.equal(energy(0, 86400).rest, '24 小时')
  assert.equal(energy(100, 3660).rest, '1 小时 1 分钟')
  assert.equal(energy(239, 60).rest, '1 分钟')
  assert.equal(energy(239, 59).rest, '不足 1 分钟')
  assert.equal(energy(239, 0).rest, '暂无数据')
  assert.equal(energy(240, 0).rest, '已回满')
  assert.equal(energy(260, 0).percent, 100)
  assert.equal(energy(0, 0, 0).percent, 0)
})

test('便笺的完成数与活跃度、录像店和每日签到状态同步', () => {
  const note = new ZZZNoteResp({
    energy: { progress: { current: 152, max: 240 }, restore: 31560 },
    vitality: { current: 200, max: 400 },
    vhs_sale: { sale_state: 'Doing' },
    card_sign: 'Done'
  })
  assert.equal(note.energy.progress.percent, 63)
  assert.equal(note.vitality.percent, 50)
  assert.equal(note.completed, 2)
  note.vitality.current = 400
  assert.equal(note.completed, 3)
})

const daily = {
  energy: { progress: { current: 160, max: 240 }, restore: 28711, day_type: 2, hour: 0, minute: 41 },
  vitality: { current: 0, max: 400 }, card_sign: 'CardSignNo', vhs_sale: { sale_state: 'SaleStateDone' },
  member_card: { is_open: true, member_card_state: 'MemberCardStateNo', exp_time: '9803848' },
  bounty_commission: { num: 8000, total: 8000, refresh_time: 386249, unlock: true, hide: false },
  weekly_task: { cur_point: 500, max_point: 2100, refresh_time: 386249 },
  temple_running: { weekly_currency_max: '5000', currency_next_refresh_ts: '0', current_currency: '0',
    auto_work: { is_auto_work_running: true, auto_work_ended: true, left_ts: 0 } }
}

test('便笺按接口显示回满时刻、会员、周期进度和待结算状态', () => {
  const note = new ZZZNoteResp(daily)
  assert.equal(note.recovery, '明天 00:41 回满')
  assert.deepEqual(note.member, { claimed: false, label: '菲林未领取', days: 113 })
  assert.equal(note.vhs_sale.state_label, '待结算')
  assert.equal(note.completed, 0)
  assert.deepEqual(note.periodic.map(t => [t.current, t.max, t.done]), [[8000, 8000, true], [500, 2100, false], [0, 5000, false]])
  assert.equal(note.periodic[0].refresh, '4 天 11 小时后刷新')
  assert.equal(note.periodic[2].refresh, '—')
  assert.deepEqual(note.temple, [{ name: '自动托管', active: false, status: '待结算', hint: '已完成' }])
})

test('会员已领取、隐藏任务、手动经营和数据缺失时按各自状态展示', () => {
  const note = new ZZZNoteResp({
    ...daily, energy: { ...daily.energy, day_type: 1, hour: 7, minute: 2 },
    member_card: { ...daily.member_card, member_card_state: 'MemberCardStateACK' },
    bounty_commission: { ...daily.bounty_commission, hide: true },
    temple_running: { expedition_state: 'ExpeditionStateEnd', bench_state: 'BenchStateProducing', shelve_state: 'ShelveStateSoldOut' }
  })
  assert.equal(note.recovery, '今天 07:02 回满')
  assert.equal(note.member.label, '菲林已领取')
  assert.equal(note.periodic.length, 1)
  assert.deepEqual(note.temple.map(t => t.status), ['可领取', '生产中', '待补货'])
  const missing = new ZZZNoteResp({ ...daily, member_card: null, temple_running: null,
    energy: { ...daily.energy, progress: { max: 240, current: 240 } } })
  assert.equal(missing.recovery, '')
  assert.equal(missing.member, null)
  assert.deepEqual(missing.temple, [])
})
