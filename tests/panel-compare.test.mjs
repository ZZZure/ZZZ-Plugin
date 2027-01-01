import assert from 'node:assert/strict'
import { test } from 'node:test'
import vm from 'node:vm'
import { loadSource } from './helpers/isolated-source.mjs'
import { comparePanels, compareValue } from '../dist/lib/panelHistory.js'

test('差值方向为当前减对照，百分数与盘位分数保留精度，缺项不当成零', () => {
  assert.equal(compareValue('攻击力', '3,002', '3000').delta, '+2')
  assert.equal(compareValue('暴击率', '55.2%', '57.3%').delta, '-2.1%')
  assert.equal(compareValue('缺失', undefined, 9).delta, '—')
  const panel = n => ({ properties: [], equip_final: [null, { score: n }] })
  const data = comparePanels(panel(32.6), panel(32.41))
  assert.equal(data.discs[0].delta, '—')
  assert.equal(data.discs[1].delta, '+0.19')
  assert.equal(data.discs.length, 6)
})

test('面板对比使用发起人的绑定，不改事件身份，不允许读取他人历史', async () => {
  const reads = []
  const panel = id => ({
    id: 1, equip_score: 20, equip_sets: [], equip_final: [], properties: [], level: Number(id),
    skill_levels: [12, 11, '—', 9, 13, id === '11' ? 7 : 6]
  })
  const config = { query: { others: true } }
  const { PanelHistory } = loadSource(vm.createContext({}), 'apps/panelHistory.ts', {
    'node:crypto': {},
    '../../../genshin/model/mys/NoteUser.js': { default: { create: id => ({ getUid: () => id.user_id ?? id }) } },
    '../lib/settings.js': { default: { getConfig: () => config } },
    '../lib/plugin.js': { ZZZPlugin: class { parseMsgPrefix() { return this.msg } } },
    '../lib/common.js': { rulePrefix: '#zzz' },
    '../lib/db.js': { getPanelData(id) { reads.push(id); return [panel(id)] }, getPanelHistory: () => ({}) },
    '../lib/avatar.js': { resolvePanelChar: () => ({ id: 1, name: '雅' }), formatPanelData: x => x },
    '../lib/panelHistory.js': { compareValue, comparePanels, retention: () => 10, panelTime: () => '时间未知' },
    '../lib/panelRank.js': { mainDamage: () => undefined },
    '../lib/download.js': { getSquareAvatar: () => null },
    '../lib/playerAvatar.js': { optionalImage: x => x, playerAvatar: async () => null },
    '../model/damage/avatar.js': { damageReady: Promise.resolve() }
  })
  const app = new PanelHistory()
  app.e = { user_id: 11, group_id: 123, at: 22 }
  app.render = (path, data) => data
  app.reply = text => text
  app.msg = '雅历史面板'
  assert.match(await app.show(), /仅本人/)
  app.msg = '雅面板对比'
  config.query.others = false
  assert.match(await app.show(), /不允许/)
  assert.deepEqual(reads, [])
  config.query.others = true
  const result = await app.show()
  assert.deepEqual(reads, ['11', '22'])
  assert.equal(result.pair[0].level, 11)
  assert.equal(result.pair[1].level, 22)
  assert.deepEqual(result.pair[0].skills, panel('11').skill_levels)
  assert.deepEqual(result.pair[1].skills, panel('22').skill_levels)
  assert.equal(app.e.user_id, 11)
  app.e.at = undefined
  assert.match(await app.show(), /暂无上次/)
})

test('驱动盘两侧展示副词条数值和强化次数，空盘不生成虚假词条', () => {
  const left = { properties: [], equip_final: [{
    score: 30, equip_suit: { name: '折枝剑歌' },
    main_properties: [{ short_name: '生命值', base: '2200' }],
    properties: [{ property_name: '暴击伤害', base: '14.4%', count: 2 }]
  }] }
  const [disc] = comparePanels(left, { properties: [], equip_final: [] }).discs
  assert.equal(disc.sides[0].main, '生命值 2200')
  assert.deepEqual(disc.sides[0].subs, [{ name: '暴击伤害', value: '14.4%', count: 2 }])
  assert.deepEqual(disc.sides[1].subs, [])
  assert.equal(disc.sides[1].set, '未装配')
})
