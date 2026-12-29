import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import _ from 'lodash'
import { rulePrefix } from './helpers/panel-fixture.mjs'

// 实际加载指令和目录，隔离云崽、截图服务和时间，测试不访问玩家数据。
async function fixture() {
  const renders = []
  const state = { now: 0, scale: 100, quality: 90 }
  const context = vm.createContext({ Date: { now: () => state.now } })
  class ZZZPlugin {
    constructor(config) { this.rule = config.rule }
    parseMsgPrefix() { return this.e.msg.replace(new RegExp(rulePrefix), '').trim() }
    async render(path, data, cfg) {
      renders.push({ path, data, cfg })
      if (state.error) throw state.error
      return state.fail ? false : { type: 'image', file: data.saveId }
    }
    reply(msg) { return msg }
  }
  const deps = {
    '../lib/plugin.js': { ZZZPlugin },
    '../lib/common.js': { rulePrefix },
    '../lib/settings.js': { default: { getConfig: () => ({ render: { scale: state.scale, quality: state.quality } }) } },
    lodash: { default: _ }
  }
  const source = file => {
    const code = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
    const { outputText } = ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
    })
    return new vm.SourceTextModule(outputText, { context })
  }
  const app = source('apps/help.ts')
  const catalog = source('lib/help.ts')
  await app.link(key => {
    if (key === '../lib/help.js') return catalog
    if (key === './guides.js') return source('lib/guides.ts')
    const entries = deps[key]
    if (!entries) throw new Error('Unexpected dependency ' + key)
    return new vm.SyntheticModule(Object.keys(entries), function () {
      for (const [k, v] of Object.entries(entries)) this.setExport(k, v)
    }, { context })
  })
  await app.evaluate()
  const { Help } = app.namespace
  const rule = new RegExp(new Help().rule[0].reg, 'i')
  const send = async (msg, isMaster = false) => {
    const handler = new Help()
    handler.e = { msg: '#绝区零' + msg, isMaster }
    assert.match(handler.e.msg, rule)
    return handler.help()
  }
  return { rule, send, renders, state, page: catalog.namespace.getHelpPage }
}

test('帮助支持编号和分类名，专用帮助和其他指令交给原处理器', async () => {
  const { rule, send } = await fixture()
  for (const msg of ['#zzz帮助', '#ZZZhelp', '/zzz帮助 2', '#绝区零面板帮助']) {
    assert.match(msg, rule)
  }
  for (const msg of ['抽卡帮助', '绑定设备帮助', '攻略帮助', '雅面板', '帮助1xx', '帮助100', '面板帮助2']) {
    assert.doesNotMatch('#绝区零' + msg, rule)
  }
  assert.equal((await send('help 5')).file, (await send('排名帮助')).file)
  assert.equal((await send('面板帮助')).file, (await send('帮助01')).file)
})

test('短目录通向全部分类，推荐指令和详情保持一致', async () => {
  const { page } = await fixture()
  const home = page('帮助', false)
  const owner = page('help', true)
  assert.equal(home.categories.length, 8)
  assert.equal(home.management.length, 0)
  assert.equal(owner.management.length, 2)
  const menus = [...owner.categories, ...owner.management]
  assert.deepEqual(menus.map(menu => menu.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  const commands = new Set()
  for (const { id, title, items } of menus) {
    const detail = page('帮助' + id, true).section
    assert.equal(detail, page(title + '帮助', true).section)
    if (!detail.masterOnly) {
      assert.equal(items.length, 3)
      assert.ok(items.every(item => item.label && detail.items.includes(item)))
    }
    for (const { command, description } of detail.items) {
      assert.ok(command && description)
      assert.ok(!commands.has(command), command)
      commands.add(command)
    }
  }
})

test('主人和普通成员的目录、截图文件名和缓存互相隔离，限制同样适用于分类名', async () => {
  const { send, renders } = await fixture()
  const owner = await send('帮助', true)
  const user = await send('帮助')
  assert.notEqual(owner.file, user.file)
  assert.equal(renders[0].data.management.length, 2)
  assert.equal(renders[1].data.management.length, 0)
  await send('帮助9', true)
  await send('功能管理帮助', true)
  for (const query of ['帮助9', '帮助10', '帮助 09', '设置帮助', '功能管理帮助', '帮助99']) {
    assert.match(await send(query), /%帮助1 至 %帮助8/)
  }
  assert.equal(renders.length, 4)
})

test('同页并发和重复查询只渲染一次，精度、JPEG 质量变化或缓存过期后重绘', async () => {
  const { send, renders, state } = await fixture()
  const [first, second] = await Promise.all([send('帮助1'), send('角色面板帮助', true)])
  assert.equal(first.file, second.file)
  assert.notEqual(first, second)
  await send('help1')
  assert.equal(renders.length, 1)
  assert.equal(renders[0].cfg.retType, 'base64')
  assert.equal(renders[0].cfg.waitUntil, 'load')
  state.scale = 150
  await send('帮助1')
  assert.equal(renders.length, 2)
  state.quality = 95
  await send('帮助1')
  await send('帮助1')
  assert.equal(renders.length, 3)
  state.now += 10 * 60 * 1000
  await send('面板帮助')
  assert.equal(renders.length, 4)
})

test('空图和截图异常不会留在帮助缓存中', async () => {
  const { send, renders, state } = await fixture()
  state.fail = true
  assert.equal(await send('帮助'), false)
  state.fail = false
  state.error = new Error('render failed')
  await assert.rejects(send('帮助'), /render failed/)
  state.error = null
  assert.equal((await send('帮助')).type, 'image')
  assert.equal(renders.length, 3)
})
