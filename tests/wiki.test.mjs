import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import _ from 'lodash'
import ts from 'typescript'
import { rulePrefix } from './helpers/panel-fixture.mjs'

// 使用 Nanoka 的实际字段结构，隔离账号、下载和本地玩家数据。
const rate = (id, type, main, growth = 0) => ({
  name: type === 1001 ? '伤害倍率' : '失衡倍率',
  desc: '{Skill:' + id + ', Prop:' + type + '}',
  param: { [id]: { main, growth, format: '%', sp_recovery: 4400, fever_recovery: 33825, attribute_infliction: 6290 } }
})
const sample = {
  id: 1091, name: '雅', rarity: 4, weapon_type: { 3: '异常' }, element_type: { 202: '冰属性' },
  special_element_type: { name: '烈霜' }, camp: { 6: '对空洞特别行动部第六课' },
  partner_info: { full_name: '星见雅' }, stats: {}, level: {}, extra_level: {},
  skill: Object.fromEntries(['basic', 'dodge', 'special', 'chain', 'assist'].map(key => [key, {
    description: [
      { name: '招式', desc: '点按 <IconMap:Icon_Normal> 发动：\n造成<color=#98EFF0>烈霜伤害</color>。' },
      { name: '招式', param: [rate(1, 1001, 2690, 250), rate(1, 1002, 1350, 70)] }
    ]
  }])),
  passive: { level: Object.fromEntries([1, 7].map(level => [level, { level, name: ['核心被动'], desc: ['核心' + level] }])) },
  talent: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [i + 1, { level: i + 1, name: '影画' + (i + 1), desc: '技能等级+2' }]))
}

async function fixture(artwork) {
  const context = vm.createContext({ segment: { image: file => ({ type: 'image', file }) } })
  const files = new Map()
  const reads = [], assets = [], requests = []
  const panels = [{ id: 1011, vertical_painting_color: '#c8e16c' }, { id: 1091, vertical_painting_color: '#05777a' }]
  const modules = {
    lodash: { default: _ },
    'node:fs/promises': { readFile: async (file, encoding) => {
      requests.push([file, encoding])
      return 'V0VCUA=='
    } },
    'lib/common.js': { rulePrefix },
    'lib/settings.js': { default: { getConfig: () => ({}) } },
    'utils/file.js': { getMapData: key => JSON.parse(readFileSync(new URL('../resources/map/' + key + '.json', import.meta.url), 'utf8')) },
    'lib/plugin.js': { ZZZPlugin: class {
      constructor(options) { this.rule = options.rule }
      render(file, data) { this.output = { file, data } }
      reply(msg) { this.output = msg }
    } },
    'lib/db.js': { getPanelData: uid => { reads.push(uid); return panels } },
    'lib/convert.js': { char: {
      aliasToName: v => v, nameToId: v => v === '雅' ? sample.id : null,
      aliasToId: v => ['雅', '星见雅'].includes(v) ? sample.id : null
    } },
    'lib/download.js': {
      getNanokaCharacter: async id => { requests.push(id); return sample },
      getSquareAvatar: async id => { assets.push(id); return 'avatar.webp' },
      getNanokaUI: async name => {
        assets.push(name)
        if (!artwork) throw Error('offline')
        return artwork
      }
    }
  }
  function load(file) {
    if (files.has(file)) return files.get(file)
    const deps = modules[file]
    let mod
    if (deps) {
      mod = new vm.SyntheticModule(Object.keys(deps), function () {
        for (const [k, v] of Object.entries(deps)) this.setExport(k, v)
      }, { context })
    } else {
      const code = readFileSync(new URL('../src/' + file.replace(/\.js$/, '.ts'), import.meta.url), 'utf8')
      const { outputText } = ts.transpileModule(code, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
      })
      mod = new vm.SourceTextModule(outputText, { context, identifier: file })
    }
    files.set(file, mod)
    return mod
  }
  const root = load('apps/wiki.js')
  await root.link((key, ref) => load(key.startsWith('.') ? path.posix.join(path.posix.dirname(ref.identifier), key) : key))
  await root.evaluate()
  const run = async (name, user, alias = '雅') => {
    const app = new root.namespace.Wiki()
    app.e = { msg: '#zzz' + alias + name, user }
    const rule = app.rule.find(r => new RegExp(r.reg).test(app.e.msg))
    assert.ok(rule)
    await app[rule.fnc]()
    return app.output
  }
  return { run, reads, panels, assets, requests, ...load('model/nanoka/skill.js').namespace }
}

const user = { getUid: game => game === 'zzz' ? '10000001' : null }

test('天赋按代理人 ID 取色，未绑定和缺色都能查询，只加载头像', async () => {
  const { run, reads, panels, assets } = await fixture()
  const { data } = await run('天赋', user)
  assert.equal(data.agent.theme.base, '#05777a')
  assert.equal(data.agent.elementIcon, 'Frost')
  assert.deepEqual(assets, [1091])
  assert.deepEqual(Array.from(data.sections, s => s.level), [12, 12, 12, 12, 12, 6])
  assert.equal((await run('天赋')).data.agent.theme.base, '#05777a')
  assert.deepEqual(reads, ['10000001'])
  const offline = { getUid() { throw Error('未初始化') } }
  assert.equal((await run('天赋', offline)).data.agent.theme.base, '#05777a')
  panels[1].vertical_painting_color = 'invalid'
  assert.equal((await run('技能', user)).data.agent.theme.base, '#05777a')
})

test('影画别名、主题色与满影图下载失败时的头像回退', async () => {
  const { run, reads, assets } = await fixture()
  const film = await run('意象影画', user)
  assert.deepEqual(assets, [1091, 'Mindscape_1091_3.webp'])
  assert.equal(film.data.agent.theme.base, '#05777a')
  assert.equal(film.data.agent.artwork, null)
  assert.equal(film.data.agent.avatar, 'avatar.webp')
  assert.equal(film.data.talents.length, 6)
  for (const alias of ['意象', '影画', '命座']) {
    const result = await run(alias)
    assert.equal(result.file, 'cinema/index.html')
    assert.equal(result.data.agent.theme.base, '#05777a')
  }
  assert.deepEqual(reads, ['10000001'])
})

test('影画图仅发送本地满影原图，不请求角色详情、面板、头像或二次渲染', async () => {
  const raw = 'Mindscape_1091_3.webp'
  const { run, reads, assets, requests } = await fixture(raw)
  for (const [alias, cmd] of [['雅', '影画图'], ['星见雅', '影画图'], ['雅', '意象影画图']]) {
    assert.deepEqual(await run(cmd, user, alias), { type: 'image', file: raw })
  }
  assert.match(await run('影画图', user, '无此角色'), /未找到/)
  assert.deepEqual(assets, [raw, raw, raw])
  assert.deepEqual(requests, [])
  assert.deepEqual(reads, [])
  assert.match(await (await fixture()).run('影画图'), /无法获取雅的影画图/)

  const detail = await run('影画', user)
  assert.equal(detail.file, 'cinema/index.html')
  assert.equal(detail.data.agent.artwork, 'data:image/webp;base64,V0VCUA==')
  assert.deepEqual(requests, [1091, [raw, 'base64']])
})

test('自定义技能等级顺序正确，合并同一段的伤害与失衡，核心技兼容 0 和字母', async () => {
  const { run } = await fixture()
  for (const command of ['天赋6.12.11.10.9.6', '技能 6 12 11 10 9 F']) {
    const { data } = await run(command)
    assert.deepEqual(Array.from(data.sections, s => s.level), [6, 12, 11, 10, 9, 6])
    const move = data.sections[0].moves[0]
    assert.match(move.instructions[0], /skill-icon Normal/)
    assert.equal(move.rows.length, 1)
    assert.deepEqual({ ...move.rows[0] }, {
      label: '', damage: '39.4%', stun: '17%', energy: 0.44, decibels: 3.3825, buildup: 62.9
    })
  }
  assert.match((await run('天赋1.2.3.4.5.0')).data.sections.at(-1).moves[0].instructions[0], /核心1/)
  assert.equal(await run('天赋13'), undefined)
})

test('复合招式按引用顺序合计，招架没有伤害列，额外消耗与独立倍率均保留', async () => {
  const { skillMoves } = await fixture()
  const chain = {
    name: '伤害倍率', desc: '{{Skill:1, Prop:1001} + {Skill:2, Prop:1001} + {Skill:3, Prop:1001}}',
    param: { 1: { main: 18840, growth: 1720, format: '%' }, 2: { main: 18840, growth: 1720, format: '%' }, 3: { main: 25120, growth: 2290, format: '%' } }
  }
  const multi = { ...chain, name: '二段伤害倍率', desc: '{Skill:1, Prop:1001} + {{Skill:3, Prop:1001}/3}*3' }
  const moves = skillMoves([
    { name: '连携技', desc: '点按 <IconMap:Icon_Normal> 发动：\n第一击。\n长按 <IconMap:Icon_SpecialReady_Rp> 发动：\n第二击。' },
    { name: '连携技 ', param: [chain, multi, { name: '消耗', desc: '40点' }] },
    { name: '招架', param: [{ ...rate(5, 1002, 27130, 1240), name: '轻招架失衡倍率' }] }
  ], 12)
  assert.equal(moves.length, 2)
  assert.equal(moves[0].instructions.length, 2)
  assert.match(moves[0].instructions[1], /skill-icon SpecialReady"/)
  assert.equal(moves[0].rows[0].damage, '1258.3%')
  assert.equal(moves[0].rows[1].damage, '880.7%')
  assert.equal(moves[0].extras[0].value, '40点')
  assert.equal(moves[1].rows[0].damage, undefined)
  assert.equal(moves[1].rows[0].stun, '407.7%')
})

test('挽昼的技能与影画术语显示中文，特殊技和终结技的专用按键复用对应图标', async () => {
  const { skillMoves } = await fixture()
  const desc = '消耗<Term:1000057></Term>触发<Term:1000062></Term>，积攒<Term:1000061></Term>。' +
    '<Term:3000039></Term><Term:999>自带术语</Term>' +
    '<IconMap:Icon_SpecialReady_Ep><IconMap:Icon_SpecialReady_Sunbringer><IconMap:Icon_Ult_Sunbringer>'
  const [move] = skillMoves([{ name: '挽昼', desc }], 12)
  const text = move.instructions[0]
  assert.match(text, /愿火.*烬灭.*烬痕.*毁伤.*自带术语/)
  assert.doesNotMatch(text, /Term:|IconMap:|_Sunbringer|_Ep/)
  assert.equal(text.match(/skill-icon SpecialReady"/g)?.length, 2)
  assert.match(text, /skill-icon UltimateReady"/)
})

test('技能正文和附加属性使用相同等级，保留同名条目与游戏按键，普通标签按文本显示', async () => {
  const { skillMoves } = await fixture()
  const bonus = '{CAL:0.08+AvatarSkillLevel(1)*0.01,100,2}%'
  const moves = skillMoves([
    { name: '音符', desc: '<em>效果</em>提升' + bonus },
    { name: '音符', desc: '拖曳{LAYOUT_CONSOLECONTROLLER#操作杆}{LAYOUT_FALLBACK#摇杆}' },
    { name: '音符', param: [{ name: '提升', desc: bonus }] },
    { name: '音符', param: [rate(1, 1001, 12000)] }
  ], 10)
  assert.equal(moves.length, 2)
  assert.match(moves[0].instructions[0], /&lt;em&gt;效果&lt;\/em&gt;提升<b>18%<\/b>/)
  assert.equal(moves[0].extras[0].value, '18%')
  assert.match(moves[1].instructions[0], /拖曳摇杆/)
  assert.equal(moves[1].rows[0].damage, '120%')
})

// art-template 由云崽宿主提供，独立检出插件时仍可运行上述数据测试。
const template = await import('art-template').then(m => m.default).catch(err => {
  if (err.code !== 'ERR_MODULE_NOT_FOUND') throw err
})

async function html(command, artwork) {
  const { run } = await fixture(artwork)
  const { file, data } = await run(command, user)
  const resources = fileURLToPath(new URL('../resources/', import.meta.url))
  const templatePath = path.join(resources, path.dirname(file))
  return template(path.join(resources, file), {
    ...data, defaultLayout: path.join(resources, 'common/layout/index.html'),
    sys: { resourcesPath: resources, currentPath: templatePath, templatePath }
  })
}

test('实际天赋模板包含单段倍率与动态主题变量', { skip: !template }, async () => {
  const skills = await html('技能')
  assert.ok(skills.includes('--panel-base: #05777a'))
  assert.ok(!skills.includes('class="scene"'))
  assert.equal(skills.match(/class="damage">54\.4%/g)?.length, 5)
  assert.equal(skills.match(/class="stun">21\.2%/g)?.length, 5)
})

test('影画模板在缺少原图时仍展示头像与六阶进度', { skip: !template }, async () => {
  const cinema = await html('影画')
  assert.ok(!cinema.includes('class="scene"'))
  assert.ok(cinema.includes('class="portrait"'))
  const stops = Array.from(cinema.matchAll(/<div class="stops">([\s\S]*?)<\/div>/g), match => match[1].match(/class="on"/g)?.length)
  assert.deepEqual(stops, [1, 2, 3, 4, 5, 6])
})

test('影画页根据透明区域贴齐宽图并按需渐隐，不移动原本贴边的爱芮', { skip: !template }, async () => {
  const source = await html('影画', 'cinema.webp')
  const script = source.match(/<script>(\s*window\.addEventListener[\s\S]*?)<\/script>/)?.[1]
  assert.ok(script)
  const fit = (naturalWidth, left) => {
    const header = {
      style: { setProperty() {} }, classList: new Set(), clientWidth: 1040, clientHeight: 250, offsetHeight: 255,
      querySelector: () => ({ offsetLeft: 252, offsetWidth: 49 })
    }
    const image = { naturalWidth, naturalHeight: 1080, width: 645, height: 340, style: {}, parentElement: { classList: new Set() } }
    const canvas = { getContext: () => ({
      drawImage() {},
      getImageData(x, y, w, h) {
        const data = new Uint8Array(w * h * 4)
        for (let row = 28; row < h - 30; row++) {
          data.fill(255, (row * w + left) * 4, (row * w + w - left) * 4)
        }
        return { data }
      }
    }) }
    vm.runInNewContext(script, {
      window: { addEventListener: (event, callback) => callback() },
      document: { querySelector: selector => selector === '.scene img' ? image : header, createElement: () => canvas }
    })
    return { header, image, canvas }
  }
  const narrow = fit(1720, 4)
  assert.deepEqual(narrow.image.style, {})
  assert.equal(narrow.header.classList.size, 0)
  for (const left of [0, 70]) {
    const { header, image, canvas } = fit(2580, left)
    const scale = parseFloat(image.style.height) / canvas.height
    const top = parseFloat(image.style.top)
    assert.equal(header.classList.has('panorama'), true)
    assert.equal(image.parentElement.classList.has('fits'), left > 0)
    assert.ok(Math.abs(top + 28 * scale) <= 2.1)
    assert.ok(Math.abs(top + (canvas.height - 30) * scale - (parseFloat(header.style.height) - 5)) <= 2.1)
  }
})
