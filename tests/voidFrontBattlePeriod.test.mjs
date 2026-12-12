import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VoidFrontBattlePeriod } from '../dist/model/voidFrontBattlePeriod.js'

test('VoidFrontBattlePeriod filters empty records, computes rank_bg, and applies player fallback', () => {
  const period = new VoidFrontBattlePeriod(
    {
      has_detail_record: true,
      total_score: 128500,
      rank_percent: 325,
      end_ts_over_42_days: false,
      refresh_time: 90000,
      start_time: { year: 2026, month: 12, day: 1, hour: 4, minute: 0, second: 0 },
      end_time: { year: 2026, month: 12, day: 15, hour: 3, minute: 59, second: 59 },
      record_list: [
        {
          commission_id: 101,
          room_name: '第四幕 · 骑士初临',
          chapter_name: '绝境魔城',
          score: 64250,
          score_rarity: 'S',
          challenge_time: { year: 2026, month: 12, day: 10, hour: 21, minute: 5, second: 9 },
          team1: [{ id: 1, rarity: 'S', rank: 2, role_square_url: 'icon1.png' }],
          team2: [{ id: 2, rarity: 'A', avatar_icon: 'icon2.png' }],
          bond_list: [{ bond_id: 10, bond_icon: 'bond.png', bond_rarity: 4, valid_avatar_num: 3 }],
        },
        {
          commission_id: 102,
          room_name: '未挑战关卡',
          score: 0,
        },
      ],
    },
    { nickname: '绳匠测试', avatar_icon: 'player.png' }
  )

  assert.equal(period.nick_name, '绳匠测试')
  assert.equal(period.avatar_icon, 'player.png')
  assert.equal(period.rank_bg, 2)
  assert.equal(period.rank_text, '3.25%')
  assert.equal(period.remaining_time_text, '01天01时')
  assert.equal(period.start_time.formatDate(), '2026.12.01')
  assert.equal(period.record_list.length, 1)
  assert.equal(period.record_list[0].chapter_name, '绝境魔城')
  assert.equal(period.record_list[0].challenge_time.formatDateTime(), '2026.12.10 21:05:09')
  assert.equal(period.record_list[0].team1[0].icon, 'icon1.png')
  assert.equal(period.record_list[0].team2[0].icon, 'icon2.png')
  assert.equal(period.record_list[0].bond_list[0].valid_avatar_num, 3)

  const unranked = new VoidFrontBattlePeriod({ has_detail_record: true, rank_percent: 9999 })
  assert.equal(unranked.rank_bg, 5)
  assert.equal(unranked.rank_text, '50.00%+')
})
