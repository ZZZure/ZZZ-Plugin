import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'
import { loadSource } from './helpers/isolated-source.mjs'

const uid = '111'
const pool = '独家频段'
const pull = id => ({
  uid, id, item_id: '1091', time: '2026-12-31 12:00:00', rank_type: '4', item_type: '代理人', name: '雅'
})

// 同一逐抽档案先后从链接和 Cookie 更新。文件系统与两种接口均在内存中模拟。
function fixture(initial) {
  const context = vm.createContext({ logger: { debug() {} }, process: { pid: 1 } })
  const writes = []
  const fs = {
    readFileSync() {
      if (initial instanceof Error) throw initial
      return initial
    },
    writeFileSync(file, text) { writes.push(JSON.parse(text)) },
    renameSync() {},
    existsSync: () => false
  }
  const core = loadSource(context, 'lib/db/core.ts', {
    '../../utils/file.js': { checkFolderExistAndCreate() {} }, '../path.js': { dataPath: 'mock' },
    path: { default: path }, fs: { default: fs }
  })
  const db = {
    getGachaLog: id => core.getDB('gacha', id),
    getGachaHistory: id => core.getDB('gachaHistory', id) ?? {},
    saveGachaLog: (id, data) => assert.equal(core.setDB('gacha', id, data), true)
  }
  const constants = loadSource(context, 'lib/gacha/const.ts', {})
  let pages
  const gacha = loadSource(context, 'lib/gacha.ts', {
    './gacha/const.js': constants, './db.js': db, './gacha/history.js': { poolNames: [pool] },
    './gacha/sync.js': {}, '../utils/time.js': { sleep() {} },
    './gacha/core.js': {
      getZZZGachaLogByAuthkey: async (key, type) => ({ list: type === '2001' ? pages.shift() ?? [] : [] })
    }
  })
  const api = {
    async getFinalData() {
      return { gacha_item_list: (pages.shift() ?? []).map(item => ({
        id: item.id, item_id: item.item_id, item_name: item.name, rarity: 'S', item_type: 'ITEM_TYPE_AVATAR',
        date: { year: 2026, month: 12, day: 31, hour: 12, minute: 0, second: 0 }
      })) }
    }
  }
  const run = (source, data) => {
    pages = data
    return source === '链接' ? gacha.updateGachaLog('key', uid) : gacha.updateGachaLog_ck(api, uid, 'fp', [pool])
  }
  return { core, run, writes, gachaLinkAllowed: gacha.gachaLinkAllowed }
}

test('群聊链接导入按同一群号匹配数字和字符串形式的黑白名单', () => {
  const { gachaLinkAllowed } = fixture('{}')
  const allow = { allow_group: false, white_list: ['100'] }
  const deny = { allow_group: true, black_list: [100] }
  assert.equal(gachaLinkAllowed(allow, 100), true)
  assert.equal(gachaLinkAllowed(allow, 101), false)
  assert.equal(gachaLinkAllowed(deny, '100'), false)
  assert.equal(gachaLinkAllowed(deny, '101'), true)
})

for (const source of ['链接', 'Cookie']) {
  test(source + '逐抽更新识别滞后页，重叠分页按 ID 去重，同秒双金均保留', async () => {
    const { run, writes } = fixture(JSON.stringify({ [pool]: [3, 2, 1].map(pull) }))
    const delayed = await run(source, [[pull('2'), pull('1')]])
    assert.equal(delayed.count[pool], 0)
    assert.equal(writes.length, 0)
    const next = await run(source, [[pull('6'), pull('5'), pull('5')], [pull(5), pull('4'), pull('3')]])
    assert.equal(next.count[pool], 3)
    assert.deepEqual(writes[0][pool].map(item => Number(item.id)), [6, 5, 4, 3, 2, 1])
  })
}

test('逐抽更新遇到循环分页或 UID 不符时整批取消', async () => {
  const { run, writes } = fixture('{}')
  await assert.rejects(run('Cookie', [[pull('3')], [pull('2')], [pull('3')]]), /分页异常/)
  await assert.rejects(run('链接', [[{ ...pull('2'), uid: '222' }]]), /不一致/)
  await assert.rejects(run('链接', [[pull('2'), pull('')]]), /字段不完整/)
  assert.equal(writes.length, 0)
})

test('历史和逐抽均兼容只保存部分卡池的旧档，分池回退不动其他池', async () => {
  const history = { [pool]: { count: 1, pity: 0, hits: [{ item: pull('1'), up: true, count: 1, sort: 1 }] } }
  const { core } = fixture(JSON.stringify(history))
  assert.equal(core.getDB('gachaHistory', uid)[pool].hits[0].item.id, '1')
  const other = [pull('1')]
  const { run, writes } = fixture(JSON.stringify({ 常驻频段: other }))
  await run('Cookie', [[pull('1')]])
  assert.deepEqual(writes[0].常驻频段, other)
  assert.equal(writes[0][pool].length, 1)
})

test('抽卡文件只有不存在时视为空，损坏或不可读时禁止用近期记录覆盖', async () => {
  const missing = fixture(Object.assign(Error('missing'), { code: 'ENOENT' }))
  assert.equal(missing.core.getDB('gachaHistory', uid), null)
  await missing.run('链接', [[pull('1')]])
  assert.equal(missing.writes.length, 1)
  const unreadable = Object.assign(Error('private/file.json'), { code: 'EIO' })
  const safe = error => /抽卡.*已保留/.test(error.message) && !error.message.includes('private')
  for (const bad of [unreadable, '{', 'null', '[]', '{"独家频段":null}']) {
    const { core, run, writes } = fixture(bad)
    assert.throws(() => core.getDB('gachaHistory', uid), safe)
    await assert.rejects(run('链接', [[pull('1')]]), safe)
    assert.equal(writes.length, 0)
  }
})
