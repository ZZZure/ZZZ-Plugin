import assert from 'node:assert/strict'
import { test } from 'node:test'
import vm from 'node:vm'
import { loadSource } from './helpers/isolated-source.mjs'

test('插件状态先检查主人权限，不向普通用户暴露运行信息', async () => {
  const { Status } = loadSource(vm.createContext({}), 'apps/status.ts', {
    'node:fs/promises': {}, 'node:path': {}, '../lib/path.js': {}, '../lib/version.js': {},
    '../lib/rank.js': {}, '../lib/panelRank.js': {}, '../lib/help.js': {},
    '../lib/publicImages.js': {}, '../lib/officialCalendar.js': {},
    '../lib/common.js': { rulePrefix: '#zzz' },
    '../lib/plugin.js': { ZZZPlugin: class {} },
    '../lib/settings.js': { default: { getConfig: () => ({}) } }
  })
  const app = new Status()
  app.e = { isMaster: false }
  app.reply = message => message
  assert.match(await app.status(), /仅限机器人主人/)
})
