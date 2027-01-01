import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { loadSource } from './helpers/isolated-source.mjs'

test('更新推送只发给有效主人，失败后可重试，成功后同一提交不重复推送', async () => {
  const masters = ['stdin', 'test-bot']
  const sent = []
  const errors = []
  const context = vm.createContext({
    plugin: class {},
    logger: { warn: message => errors.push(message) },
    Bot: {
      makeForwardMsg: messages => ({ messages }),
      pickFriend: id => ({
        sendMsg(msg) {
          sent.push({ id, msg })
          if (sent.length === 1) throw Error('offline')
        }
      })
    }
  })
  let enabled = true
  const { update } = loadSource(context, 'apps/update.ts', {
    '../../../../lib/config/config.js': { default: { masterQQ: masters } },
    '../lib/common.js': { rulePrefix: '' },
    '../lib/update.js': { ZZZUpdate: class {
      async hasUpdate() {
        return { hasUpdate: true, logs: [{ commit: 'abc', date: '2026-12-30', msg: '新功能' }] }
      }
    } },
    '../lib/path.js': { pluginName: 'ZZZ-Plugin' },
    '../lib/settings.js': { default: { getConfig: () => ({ update: { autoCheck: enabled } }) } },
    lodash: { default: { get: (obj, key, fallback) => obj[key] ?? fallback } }
  })
  const task = new update().task
  await task.fnc()
  assert.equal(sent.length, 0)
  masters.push('123456', '234567')
  enabled = false
  await task.fnc()
  assert.equal(sent.length, 0)
  enabled = true
  await task.fnc()
  assert.equal(errors.length, 1)
  await task.fnc()
  await task.fnc()
  assert.deepEqual(sent.map(s => s.id), [123456, 123456])
  assert.match(sent[1].msg.messages[1].message[0], /abc.*新功能/)
})
