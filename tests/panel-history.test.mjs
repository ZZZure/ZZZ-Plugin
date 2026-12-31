import assert from 'node:assert/strict'
import { test } from 'node:test'
import { archivePanels, historyLimit } from '../dist/lib/panelHistory.js'

test('历史按角色独立归档，不复制未更新角色、连续重复或大段技能介绍', () => {
  const a = { id: 1, level: 1, skills: [{ level: 3, items: [{ text: '长描述' }] }] }
  const b = { id: 2, level: 15 }
  let history = archivePanels({}, [a, b], [a], 100)
  assert.equal(history[2], undefined)
  assert.equal(history[1].entries[0].time, undefined)
  assert.equal(history[1].entries[0].panel.skills[0].level, 3)
  assert.equal(history[1].entries[0].panel.skills[0].items.length, 0)
  assert.equal(a.skills[0].items.length, 1)
  history = archivePanels(history, [a], [a], 200)
  assert.equal(history[1].entries.length, 1)
  assert.equal(history[1].entries[0].time, 100)
  for (let level = 2; level <= 20; level++) history = archivePanels(history, [{ ...a, level }], [a], level * 1000)
  assert.equal(history[1].entries.length, historyLimit)
  assert.equal(history[1].entries[0].panel.level, 20)
  assert.equal(history[1].entries[0].time, 19000)
  assert.deepEqual(archivePanels({}, [], [a], 100)[1].entries, [])
})
