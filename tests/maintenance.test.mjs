import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { loadSource } from './helpers/isolated-source.mjs'

test('维护指令仅主人可操作，恢复排名设置保留权限，清理缓存不写配置', async () => {
  const config = { enable: false, white_list: [567], panel_page_size: 29, max_display: 3 }
  const cleared = []
  const { maintenance } = loadSource(vm.createContext({}), 'apps/manage/maintenance.ts', {
    '../../lib/settings.js': { default: {
      getConfig: () => config,
      getdefSet: () => ({ enable: true, panel_page_size: 15, max_display: 15 }),
      setConfig: (app, patch) => { assert.equal(app, 'rank'); Object.assign(config, patch); return true }
    } },
    '../../lib/panelRank.js': { clearRankCache: () => cleared.push('rank') },
    '../../lib/officialCalendar.js': { clearCalendarCache: () => cleared.push('calendar') },
    '../../lib/publicImages.js': { clearImageCache: () => cleared.push('images') },
    '../../lib/help.js': { clearHelpCache: () => cleared.push('help') }
  })
  const send = (msg, isMaster = true) => maintenance({ msg: '#绝区零' + msg, isMaster, reply: text => text })
  assert.match(await send('确认恢复排名默认设置', false), /主人/)
  assert.match(await send('清理插件缓存', false), /主人/)
  assert.equal(cleared.length, 0)
  assert.match(await send('恢复排名默认设置'), /请发送/)
  assert.match(await send('恢复面板默认设置'), /历史保留上限/)
  await send('清理排名缓存')
  assert.deepEqual(cleared, ['rank'])
  await send('清理插件缓存')
  assert.equal(cleared.length, 5)
  assert.equal(config.panel_page_size, 29)
  await send('确认恢复排名默认设置')
  assert.deepEqual(config, { enable: false, white_list: [567], panel_page_size: 15, max_display: 15 })
})
