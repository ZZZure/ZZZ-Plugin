import assert from 'node:assert/strict'
import { test } from 'node:test'
import { archivePanels, historyLimit } from '../dist/lib/panelHistory.js'

test('历史按角色独立归档，不复制未更新角色、连续重复或大段技能介绍', () => {
  const a = { id: 1, level: 1, skills: [{ level: 3, items: [{ text: '长描述' }] }] }
  const b = { id: 2, level: 15 }
  let history = archivePanels({}, [a, b], [a], 100)
  assert.equal(history[2], undefined)
  assert.deepEqual(history[1].entries, [])
  const raised = { ...a, level: 2 }
  history = archivePanels(history, [a], [raised], 200)
  assert.equal(history[1].entries[0].time, 100)
  assert.equal(history[1].entries[0].panel.skills[0].level, 3)
  assert.equal(history[1].entries[0].panel.skills[0].items.length, 0)
  assert.equal(a.skills[0].items.length, 1)
  history = archivePanels(history, [raised], [raised], 300)
  assert.equal(history[1].entries.length, 1)
  assert.equal(history[1].entries[0].time, 100)
  for (let level = 2; level <= 20; level++) history = archivePanels(history, [{ ...a, level }], [{ ...a, level: level + 1 }], level * 1000)
  assert.equal(history[1].entries.length, historyLimit)
  assert.equal(history[1].entries[0].panel.level, 20)
  assert.equal(history[1].entries[0].time, 19000)
  assert.deepEqual(archivePanels({}, [], [a], 100)[1].entries, [])
})

test('锁定记录不被轮换，趋势图只比较同一主技能和有效数值', async () => {
  const { trend, retention } = await import('../dist/lib/panelHistory.js')
  assert.equal(retention(undefined), 10)
  assert.equal(retention(99), 30)
  const item = { id: 1, level: 5 }
  const state = archivePanels({}, [item], [{ ...item, level: 6 }], 100)
  state[1].entries[0].locked = true
  const next = archivePanels(state, [{ ...item, level: 6 }], [item], 200, 1)
  assert.equal(next[1].entries.length, 2)
  assert.equal(next[1].entries[1].locked, true)
  const chart = trend([{ skill: 'a', value: '2' }, { skill: 'b', value: '40' }, { skill: 'a', value: '3' }], true)
  assert.equal(chart.max, 3)
  assert.equal(chart.dots.length, 2)
  assert.ok(!chart.path.includes('L'))
})

test('连续更新仅刷新时间，皮肤、乱序、属性格式、推荐方案和说明均不占用历史', () => {
  const disc = {
    equipment_type: 1, level: 15, equip_suit: { suit_id: 7 }, main_properties: [{ property_id: 1, base: '2,200' }],
    properties: [{ property_id: 23, base: '10.0%' }, { property_id: 24, base: '35' }]
  }
  const a = {
    id: 1, level: 60, rank: 2, weapon: { id: 2, star: 1, level: 60 }, equip: [disc],
    skills: [{ skill_type: 1, level: 9 }, { skill_type: 2, level: 7 }],
    properties: [{ property_id: 1, final: '2,700', base: '2200', add: '500' }]
  }
  const b = {
    ...a, skin_id: 3, vertical_painting_color: '#eeeeee', name_mi18n: '别名',
    skills: a.skills.slice().reverse(), equip_plan_info: { type: 2 },
    equip: [{ ...disc, properties: [disc.properties[1], { property_id: 23, base: '10%', valid: true }] }]
  }
  const entries = [4, 3, 2, 1].map(level => ({ panel: { ...a, level }, time: level }))
  const history = { 1: { updated: 5, entries } }
  const refreshed = archivePanels(history, [a], [b], 6)
  assert.equal(refreshed[1].updated, 6)
  assert.deepEqual(refreshed[1].entries, entries)
  const legacy = { 1: { updated: 5, entries: [{ panel: a, locked: true, time: 4 }, ...entries.slice(1)] } }
  const latest = archivePanels(legacy, [a], [b], 6)[1].entries
  assert.equal(latest.length, 4)
  assert.equal(latest[0].locked, true)
  assert.equal(latest[0].time, 6)
  for (const change of [
    { level: 59 }, { rank: 3 }, { skill_awaken: { awaken_level: 1 } }, { weapon: { ...a.weapon, star: 2 } },
    { equip: [{ ...disc, equipment_type: 2 }] }, { equip: [{ ...disc, properties: [{ property_id: 23, base: '12%' }] }] },
    { skills: [{ skill_type: 1, level: 10 }, a.skills[1]] }, { properties: [{ ...a.properties[0], final: '2701' }] },
    { level: 4 }
  ]) {
    const next = archivePanels(refreshed, [b], [{ ...b, ...change }], 7)[1]
    assert.equal(next.entries.length, 5)
    assert.equal(next.entries[0].time, 6)
  }
})
