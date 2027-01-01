import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import _ from 'lodash'
import ts from 'typescript'
import YAML from 'yaml'
import { GACHA_EMOJI } from '../dist/lib/gacha/emoji.js'

// 在内存中读写 config.yaml，使用真实的配置合并、锅巴表单和渲染入口。
async function fixture(render) {
  const defaults = readFileSync(new URL('../defSet/config.yaml', import.meta.url), 'utf8')
  let user = YAML.stringify({ render, recallMsg: 20 })
  const fs = {
    readdirSync: () => ['config.yaml'],
    existsSync: () => true,
    readFileSync: file => path.dirname(file) === 'defSet' ? defaults : user,
    writeFileSync(file, contents) {
      assert.equal(file, path.join('config', 'config.yaml'))
      user = contents
    }
  }
  const context = vm.createContext({ plugin: class {}, Bot: { gl: new Map() } })
  const paths = { configPath: 'config', defPath: 'defSet', dataPath: 'data', pluginName: 'ZZZ-Plugin', resourcesPath: 'resources' }
  async function load(file, deps) {
    const code = readFileSync(new URL('../' + file, import.meta.url), 'utf8')
    const { outputText } = ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
    })
    const mod = new vm.SourceTextModule(outputText, { context })
    await mod.link(key => {
      const values = deps[key]
      assert.ok(values, 'Missing dependency ' + key)
      return new vm.SyntheticModule(Object.keys(values), function () {
        for (const [name, value] of Object.entries(values)) this.setExport(name, value)
      }, { context })
    })
    await mod.evaluate()
    return mod.namespace
  }
  const settings = await load('src/lib/settings.ts', {
    './path.js': paths, fs: { default: fs }, path: { default: path }, yaml: { default: YAML },
    chokidar: { default: { watch: () => ({ on() {} }) } }
  })
  const common = { lodash: { default: _ }, path: { default: path } }
  const { supportGuoba } = await load('guoba.support.js', {
    ...common, './dist/lib/path.js': paths, './dist/lib/settings.js': settings
  })
  const emoji = await load('src/lib/emoji.ts', {
    'node:fs': { readdirSync }, 'node:path': common.path, lodash: common.lodash,
    './path.js': { resourcesPath: fileURLToPath(new URL('../resources/', import.meta.url)) }
  })
  const { ZZZPlugin } = await load('src/lib/plugin.ts', {
    ...common, './path.js': paths, './settings.js': settings, './emoji.js': emoji,
    './battleRating.js': await load('src/lib/battleRating.ts', {}),
    './common.js': { getCk: null, rulePrefix: '%' }, './playerAvatar.js': { optionalImage: null, playerAvatar: null },
    '../../../genshin/model/mys/NoteUser.js': { default: null }, './version.js': { default: {} },
    '../utils/request.js': { default: null }, './mysapi.js': { default: null }, 'node-fetch': { default: null }
  })
  const app = new ZZZPlugin()
  app.e = { runtime: {
    render: (_, file, data, opts) => opts.beforeRender({ data: { ...data, pluResPath: 'resources/' } })
  } }
  const guoba = supportGuoba().configInfo
  return {
    guoba,
    query(event, allow) {
      settings.default.setSingleConfig('config', 'query', { others: allow })
      app.e = event
      return [app.queryUserId, app.queryEvent.user_id]
    },
    page: (file, emojiPool) => app.render(file, {}, { emojiPool }).sys,
    config: () => YAML.parse(user),
    save: fields => guoba.setConfigData(fields, { Result: { ok() {} } }),
    setScale: scale => settings.default.setSingleConfig('config', 'render', { scale }),
    wide: () => app.render('skills/index.html', {}, { scale: ZZZPlugin.widePageScale }),
    standard: () => app.render('panel/card.html')
  }
}

test('帮助页固定使用莱卡恩，其他页每轮随机遍历公共表情，同一张图内保持一致', async () => {
  const f = await fixture({ scale: 120 })
  const dir = 'common/images/emoji/'
  const help = '丽都漫步-莱卡恩.png'
  const files = readdirSync(new URL('../resources/' + dir, import.meta.url)).filter(name => /\.png$/i.test(name))
  assert.ok(files.includes(help))
  const pool = files.filter(name => name !== help).map(name => dir + name).sort()
  assert.ok(pool.length > 1)
  let previous
  for (let round = 0; round < 2; round++) {
    const seen = []
    for (let i = 0; i < pool.length; i++) {
      if (i === 1) assert.equal(decodeURIComponent(f.page('help/index.html').emoji), dir + help)
      const sys = f.page(i % 2 ? 'help/version.html' : 'note/index.html')
      const url = sys.emoji
      assert.equal(sys.emoji, url)
      assert.notEqual(url, previous)
      previous = url
      seen.push(decodeURIComponent(url))
    }
    assert.deepEqual(seen.sort(), pool)
  }
})

test('五档抽卡表情各自轮换且不跨档，候选缺图时仍可渲染', async () => {
  const f = await fixture({ scale: 120 })
  const pick = pool => path.basename(decodeURIComponent(f.page('gachalog/index.html', pool).emoji))
  const groups = Object.values(GACHA_EMOJI)
  assert.equal(new Set(groups.flat()).size, 60)
  for (const group of groups) {
    assert.equal(group.length, 12)
    const first = group.map(() => pick(group))
    assert.deepEqual(first.sort(), [...group].sort())
    assert.ok(group.includes(pick(group)))
  }
  const single = GACHA_EMOJI.平稳保底[0]
  assert.equal(pick(['missing.png', single, '丽都漫步-莱卡恩.png']), single)
  assert.ok(readdirSync(new URL('../resources/common/images/emoji/', import.meta.url)).includes(pick(['missing.png'])))
})

test('旧配置补齐 JPEG 质量，锅巴和精度指令分别修改时保留另一项', async () => {
  const f = await fixture({ scale: 125 })
  const field = f.guoba.schemas.find(item => item.field === 'config.render.quality')
  assert.equal(field.component, 'InputNumber')
  assert.equal(field.componentProps.min, 1)
  assert.equal(field.componentProps.max, 100)
  assert.equal(field.componentProps.precision, 0)
  assert.deepEqual({ ...f.guoba.getConfigData().config.render }, { scale: 125, quality: 90 })
  assert.deepEqual(f.config().render, { scale: 125 })
  f.save({ 'config.render.quality': 93 })
  assert.deepEqual(f.config().render, { scale: 125, quality: 93 })
  f.save({ 'config.render.scale': 150 })
  assert.deepEqual(f.config().render, { scale: 150, quality: 93 })
  f.setScale(100)
  assert.deepEqual(f.config().render, { scale: 100, quality: 93 })
  assert.equal(f.config().recallMsg, 20)
})

test('宽版页面基础倍率为 150%，全局精度与 JPEG 质量独立作用于所有页面', async () => {
  const f = await fixture()
  assert.equal(f.guoba.getConfigData().config.render.scale, 120)
  assert.equal(f.wide().sys.scale, "style='transform:scale(1.8)'")
  assert.equal(f.standard().sys.scale, "style='transform:scale(2.4)'")
  f.setScale(100)
  assert.equal(f.wide().sys.scale, "style='transform:scale(1.5)'")
  assert.equal(f.standard().sys.scale, "style='transform:scale(2)'")
  assert.equal(f.wide().quality, 90)
  f.setScale(150)
  assert.equal(f.wide().sys.scale, "style='transform:scale(2.25)'")
  assert.equal(f.standard().sys.scale, "style='transform:scale(3)'")
  for (const value of [1, 81, 100, 0, 101, 80.5, 'bad', null]) {
    f.save({ 'config.render.quality': value })
    const expected = [1, 81, 100].includes(value) ? value : 90
    assert.equal(f.wide().quality, expected)
    assert.equal(f.standard().quality, expected)
    assert.equal(f.wide().sys.scale, "style='transform:scale(2.25)'")
  }
})

test('长图按实际像素高度等比缩放，内容变化时从原始倍率重新计算', () => {
  const layout = readFileSync(new URL('../resources/common/layout/index.html', import.meta.url), 'utf8')
  const script = [...layout.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(match => match[1].includes('fitScreenshot'))
  assert.ok(script)
  for (const devicePixelRatio of [1, 2]) {
    let height = 1395
    let resize
    const style = { transform: 'scale(2.25)' }
    const container = {
      getBoundingClientRect() {
        const scale = [...style.transform.matchAll(/scale\(([\d.]+)\)/g)].reduce((n, m) => n * Number(m[1]), 1)
        return { height: height * scale }
      }
    }
    vm.runInNewContext(script[1], {
      window: { devicePixelRatio, addEventListener: (name, fn) => fn() },
      document: { body: { style }, getElementById: () => container },
      ResizeObserver: class {
        constructor(fn) { resize = fn }
        observe(node) { assert.equal(node, container) }
      }
    })
    assert.equal(style.transform, 'scale(2.25)')
    for (height of [11037, 11104, 11037]) {
      resize()
      const pixels = container.getBoundingClientRect().height * devicePixelRatio
      assert.ok(pixels >= 16370 && pixels < 16384)
    }
    height = 1395
    resize()
    assert.equal(style.transform, 'scale(2.25)')
  }
})

test('查询目标遵守他人查询开关，@机器人或代查均不改变发送者', async () => {
  const f = await fixture({ scale: 120 })
  const e = { user_id: 11, at: 22 }
  assert.deepEqual(f.query(e, true), [22, 22])
  assert.deepEqual(f.query(e, false), [11, 11])
  assert.deepEqual(f.query({ ...e, atBot: true }, true), [11, 11])
  assert.equal(e.user_id, 11)
})
