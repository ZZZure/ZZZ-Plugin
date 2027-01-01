import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

async function fixture() {
  let now = 1800000000000
  const times = new Map()
  const redis = {
    async get(key) { return times.get(key) ?? null },
    async set(key, value, opts) {
      assert.equal(opts.EX, 1000)
      times.set(key, value)
    }
  }
  const context = vm.createContext({ Date: { now: () => now }, redis })
  const source = readFileSync(new URL('../dist/lib/gacha/cooldown.js', import.meta.url), 'utf8')
  const mod = new vm.SourceTextModule(source, { context })
  await mod.link(() => assert.fail())
  await mod.evaluate()
  return { run: mod.namespace.withGachaCooldown, advance: ms => { now += ms }, times }
}

test('同一 UID 从成功完成时计时，剩余秒数向上取整，连续点击不延长冷却', async () => {
  const { run, advance, times } = await fixture()
  assert.equal(await run('123', 60, async () => { advance(5000); return '完成' }), '完成')
  assert.equal(times.get('ZZZ:GACHA:123:LASTTIME'), '1800000005000')
  advance(59999)
  await assert.rejects(run('123', 60, assert.fail), /1 秒后重试/)
  advance(1)
  assert.equal(await run('123', 60, async () => 2), 2)
})

test('冷却按最新间隔判断，支持缩短、延长和关闭，其他 UID 不受影响', async () => {
  const { run, advance } = await fixture()
  await run('123', 60, async () => {})
  advance(8000)
  assert.equal(await run('456', 60, async () => true), true)
  await assert.rejects(run('123', 1000, assert.fail), /992 秒后重试/)
  assert.equal(await run('123', 8, async () => true), true)
  assert.equal(await run('123', 0, async () => true), true)
  assert.equal(await run('123', 0, async () => true), true)
})

test('同一 UID 并发刷新只运行一次，失败后立即可重试', async () => {
  const { run, times } = await fixture()
  let fail
  const pending = new Promise((resolve, reject) => { fail = reject })
  const first = run('123', 60, () => pending)
  await assert.rejects(run('123', 60, assert.fail), /正在更新/)
  fail(new Error('网络异常'))
  await assert.rejects(first, /网络异常/)
  assert.equal(times.size, 0)
  assert.equal(await run('123', 60, async () => '重试成功'), '重试成功')
})
