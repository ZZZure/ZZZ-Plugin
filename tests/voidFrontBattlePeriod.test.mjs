import assert from 'node:assert/strict'
import { test } from 'node:test'
import { opening } from '../dist/lib/challenge.js'

test('启幕战报保留挑战时间、倒计时和两队头像，缺少头像时回退到角色信息', () => {
  const period = opening(
    {
      role_basic_info: { icon: 'player.png' },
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
    }
  )

  assert.equal(period.avatar, 'player.png')
  assert.deepEqual(period.rank, { image: 2, text: '3.25%' })
  assert.equal(period.remaining, '剩余 1 天 1 小时')
  assert.equal(period.period, '2026.12.01 — 2026.12.15')
  assert.equal(period.detail, '绝境魔城')
  assert.equal(period.stages.length, 1)
  const [stage] = period.stages
  assert.match(stage.time, /^2026\.12\.10\s+21:05:09$/)
  assert.deepEqual(stage.teams.map(team => team.members[0].icon), ['icon1.png', 'icon2.png'])
  assert.equal(stage.bonds[0].count, 3)

  assert.deepEqual(opening({ rank_percent: 9999 }).rank, { image: 5, text: '50.00%+' })
})
