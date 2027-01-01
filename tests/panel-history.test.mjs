import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import vm from 'node:vm'
import { archivePanels, historyLimit, retention, trend } from '../dist/lib/panelHistory.js'
import { loadSource } from './helpers/isolated-source.mjs'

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

test('锁定记录不被轮换，趋势图只比较同一主技能和有效数值', () => {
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

function historyFixture() {
  const state = {
    uid: '12345678', now: 0, writes: 0,
    saved: { entries: [{ panel: { id: 1, level: 60 } }, { panel: { id: 1, level: 59 }, locked: true }] }
  }
  const { PanelHistory } = loadSource(vm.createContext({ Date: { now: () => state.now } }), 'apps/panelHistory.ts', {
    'node:crypto': { createHash },
    '../../../genshin/model/mys/NoteUser.js': { default: { create: () => ({ getUid: () => state.uid }) } },
    '../lib/settings.js': { default: { getConfig: () => ({ historyLimit: 1 }) } },
    '../lib/plugin.js': { ZZZPlugin: class { parseMsgPrefix() { return this.e.msg } } },
    '../lib/common.js': { rulePrefix: '#zzz' },
    '../lib/db.js': { getPanelHistory: () => state.saved, savePanelHistory: () => { state.writes++; return true } },
    '../lib/avatar.js': { resolvePanelChar: name => ({ id: name === '雅' ? 1 : 2, name }) },
    '../lib/panelHistory.js': { retention },
    '../lib/panelRank.js': {}, '../lib/download.js': {}, '../lib/playerAvatar.js': {}, '../model/damage/avatar.js': {}
  })
  const send = (msg, event = {}) => {
    const app = new PanelHistory()
    app.reply = text => text
    app.e = { user_id: 11, group_id: 123, self_id: 99, msg, ...event }
    return app.show()
  }
  return { state, send }
}

test('普通历史已满时解锁不会挤掉其他记录，腾出名额后才可解锁', async () => {
  const { state, send } = historyFixture()
  const original = structuredClone(state.saved)
  assert.match(await send('解锁雅历史面板2'), /普通历史.*已满/)
  assert.equal(state.writes, 0)
  assert.deepEqual(state.saved, original)
  assert.match(await send('锁定雅历史面板1'), /已锁定/)
  assert.match(await send('解锁雅历史面板2'), /已解锁/)
  assert.deepEqual(state.saved.entries.map(entry => entry.locked), [true, false])
  assert.equal(state.writes, 2)
})

test('删除确认仅限本会话、本人、同 UID、角色和删除范围，超时或重复确认无效', async () => {
  const { state, send } = historyFixture()
  const request = '删除雅历史面板1', confirm = '确认' + request
  assert.match(await send(confirm), /重新发起/)
  for (const event of [{ user_id: 22 }, { group_id: 222 }, { isPrivate: true, group_id: undefined }, { self_id: 55 }]) {
    await send(request)
    assert.match(await send(confirm, event), /重新发起/)
  }
  await send(request)
  state.uid = '12345679'
  assert.match(await send(confirm), /重新发起/)
  await send(request)
  assert.match(await send('确认删除安比历史面板1'), /重新发起/)
  await send(request)
  assert.match(await send('确认删除雅历史面板'), /重新发起/)
  await send(request)
  state.now += 61000
  assert.match(await send(confirm), /重新发起/)
  assert.equal(state.writes, 0)
  assert.match(await send(request), /%确认删除雅历史面板1/)
  assert.match(await send(confirm), /已删除 1 份/)
  assert.match(await send(confirm), /重新发起/)
  assert.equal(state.writes, 1)
  assert.equal(state.saved.entries[0].locked, true)
})

test('发起删除后编号或锁定状态有变时必须重新确认，批量删除只清理未锁定记录', async () => {
  const { state, send } = historyFixture()
  await send('删除雅历史面板1')
  state.saved.entries.unshift({ panel: { id: 1, level: 61 } })
  assert.match(await send('确认删除雅历史面板1'), /重新发起/)
  await send('删除雅历史面板')
  state.saved.entries[0].locked = true
  assert.match(await send('确认删除雅历史面板'), /重新发起/)
  assert.equal(state.writes, 0)
  assert.equal(state.saved.entries.length, 3)
  await send('删除雅历史面板')
  assert.match(await send('确认删除雅历史面板'), /已删除 1 份/)
  assert.deepEqual(state.saved.entries.map(item => item.panel.level), [61, 59])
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
