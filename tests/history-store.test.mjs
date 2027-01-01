import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { historyStore } from '../dist/lib/db/history.js'

test('旧档只读查询、分角色迁移续写、清空记录及损坏保护', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zzz-archive-'))
  t.after(() => fs.rmSync(dir, { recursive: true }))
  const file = path.join(dir, '101.json')
  const role = path.join(dir, '101', '1.json')
  const store = historyStore(dir, '101')
  const data = { updated: 1, entries: [{ panel: { id: 1 }, locked: true }] }
  const empty = { updated: 2, entries: [] }
  fs.writeFileSync(file, JSON.stringify({ 1: data, 2: empty }))
  assert.deepEqual(store.get(1), data)
  assert.equal(fs.existsSync(role), false)
  fs.mkdirSync(path.dirname(role))
  fs.writeFileSync(role, JSON.stringify(empty))
  store.update(2, () => empty)
  assert.deepEqual(store.get(1), empty)
  assert.equal(fs.existsSync(file), false)
  store.update(1, () => data)
  assert.deepEqual(store.get(1), data)
  for (const bad of ['{', 'null', '{"updated":1,"entries":[{}]}']) {
    fs.writeFileSync(role, bad)
    assert.throws(() => store.update(1, () => empty))
    assert.equal(fs.readFileSync(role, 'utf8'), bad)
    store.update(2, () => empty)
  }
  fs.writeFileSync(file, '{')
  assert.throws(() => store.update(3, () => empty))
  assert.equal(fs.readFileSync(file, 'utf8'), '{')
  assert.throws(() => historyStore(dir, '../'))
})
