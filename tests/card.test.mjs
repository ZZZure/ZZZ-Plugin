import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import _ from 'lodash'
import { rulePrefix } from './helpers/panel-fixture.mjs'

// 使用真实指令、卡片模型和评级转换，隔离米游社请求、图片下载与云崽渲染。
async function fixture() {
  const context = vm.createContext({ setTimeout, clearTimeout })
  const player = { nickname: '绳匠', region_name: '新艾利都' }
  const responses = { zzzIndex: { stats: {} }, zzzAvatarList: {}, zzzBuddyList: {} }
  const pictures = { active: 0, peak: 0, loaded: [] }
  class Portrait {
    constructor(item) { Object.assign(this, item) }
    async get_assets() {
      pictures.peak = Math.max(pictures.peak, ++pictures.active)
      await Promise.resolve()
      pictures.active--
      if (this.id === 3) throw Error('图片不可用')
      this.square_icon = 'portrait-' + this.id
      pictures.loaded.push(this.id)
    }
  }
  class ZZZPlugin {
    constructor(options) { this.rule = options.rule }
    async getPlayerInfo() { return player }
    async getAPI() { return { api: { getFinalData: async key => responses[key] } } }
    async render(path, data) { this.rendered = { path, ...data } }
  }
  const deps = {
    '../lib/plugin.js': { ZZZPlugin },
    '../lib/common.js': { rulePrefix },
    '../lib/settings.js': { default: { getConfig: () => ({}) } },
    './avatar.js': { ZZZAvatarBasic: Portrait },
    './bangboo.js': { Buddy: Portrait },
    lodash: { default: _ }
  }
  function source(file) {
    const code = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
    const { outputText } = ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
    })
    return new vm.SourceTextModule(outputText, { context })
  }
  const app = source('apps/card.ts')
  await app.link(key => {
    if (key === '../model/index.js') return source('model/index.ts')
    if (key === '../lib/battleRating.js') return source('lib/battleRating.ts')
    const entries = deps[key]
    if (!entries) throw Error('Unexpected dependency ' + key)
    return new vm.SyntheticModule(Object.keys(entries), function () {
      for (const [k, v] of Object.entries(entries)) this.setExport(k, v)
    }, { context })
  })
  await app.evaluate()
  return { handler: new app.namespace.Card(), responses, player, pictures }
}

test('卡片列表保留原指令，式舆优先使用新版分数与蓝色 S+，不覆盖原始玩家数据', async () => {
  const { handler, responses, player } = await fixture()
  const rule = new RegExp(handler.rule[0].reg)
  for (const name of ['卡片列表', '卡片', '角色', '个人信息', 'card']) assert.match('#zzz' + name, rule)
  assert.doesNotMatch('#zzz角色排名', rule)
  responses.zzzIndex = {
    cur_head_icon_url: 'game',
    stats: {
      world_level_name: '传奇绳匠', achievement_count: 558, cur_period_zone_layer_count: 0,
      hadal_brief: { hadal_brief_v2: { score: 150000, rating: 'S+', max_score: 150000 } },
      memory_battlefield: { total_score: 195000, total_star: 9 },
      void_front_brief: { has_ending_record: true, total_score: 481000 }
    }
  }
  const initial = structuredClone(responses)
  await handler.card()
  const { path, card, gameAvatar } = handler.rendered
  assert.equal(path, 'card/index.html')
  assert.equal(gameAvatar, 'game')
  assert.equal(handler.rendered.player.region_name, '传奇绳匠')
  assert.equal(player.region_name, '新艾利都')
  assert.deepEqual(responses, initial)
  const summary = card.overview
  assert.deepEqual(Array.from(summary, stat => stat.value), [558, 150000, 195000, 481000])
  assert.equal(summary[1].rating.icon, 'SP')
  assert.equal(summary[1].full, true)
  assert.equal(summary[2].stars, 9)
  assert.equal(summary[2].full, true)
  assert.equal(summary[3].full, true)
})

test('卡片按各挑战的总分上限显示满分卡，满星和高评级不代表满分', async () => {
  const { handler, responses } = await fixture()
  responses.zzzIndex.stats = {
    hadal_brief: { hadal_brief_v2: { score: 149999, rating: 'S+' } },
    memory_battlefield: { total_score: 194999, total_star: 9 },
    void_front_brief: { has_ending_record: true, total_score: 481000, max_score: 663000 }
  }
  await handler.card()
  const results = () => Array.from(handler.rendered.card.overview.slice(1), item => item.full)
  assert.deepEqual(results(), [false, false, false])
  responses.zzzIndex.stats = {
    hadal_brief: { hadal_brief_v2: { score: '150000', max_score: 0 } },
    memory_battlefield: { total_score: '195000' },
    void_front_brief: { has_ending_record: true, total_score: 663000 }
  }
  await handler.card()
  assert.deepEqual(results(), [true, true, true])
})

test('临界摘要缺失上限时核对同周期战绩，不改写接口数据，详情不可用时保留卡片', async () => {
  const { handler, responses } = await fixture()
  const brief = { void_front_id: 201, has_ending_record: true, total_score: 481000 }
  responses.zzzIndex.stats.void_front_brief = brief
  const detail = { void_front_id: 201, max_score: 663000 }
  responses.zzzVoidFrontBattle = { void_front_battle_detail: { void_front_battle_abstract_info_brief: detail } }
  const check = async expected => {
    await handler.card()
    assert.equal(handler.rendered.card.overview[3].full, expected)
    assert.equal(brief.max_score, undefined)
  }
  await check(false)
  detail.void_front_id = 202
  await check(true)
  delete responses.zzzVoidFrontBattle
  await check(true)
  brief.has_ending_record = false
  await check(false)
  assert.equal(handler.rendered.card.overview[3].value, undefined)
})

test('旧版式舆显示层数，未通关临界和空列表不伪造战绩', async () => {
  const { handler, responses } = await fixture()
  responses.zzzIndex.stats = {
    cur_period_zone_layer_count: 7,
    hadal_brief: { hadal_ver: 'v1', hadal_brief_v2: { score: 0, cur_period_zone_layer_count: 0 } },
    void_front_brief: { has_ending_record: false, total_score: 90000 }
  }
  await handler.card()
  const { card } = handler.rendered
  assert.equal(card.avatar_list.length + card.buddy_list.length, 0)
  assert.deepEqual(Array.from(card.overview, stat => stat.value), [undefined, '7 层', undefined, undefined])
  assert.equal(card.overview[1].rating, undefined)
  assert.equal(handler.rendered.player.region_name, '新艾利都')
})

test('图片分批下载，单张失败不打断后续代理人与邦布，保留列表原顺序', async () => {
  const { handler, responses, pictures } = await fixture()
  const agents = Array.from({ length: 17 }, (_, i) => ({ id: i + 1 }))
  responses.zzzAvatarList.avatar_list = agents
  responses.zzzBuddyList.list = [{ id: 54001, bangboo_square_url: 'buddy' }]
  await handler.card()
  const { card, gameAvatar } = handler.rendered
  assert.deepEqual(Array.from(card.avatar_list, item => item.id), agents.map(item => item.id))
  assert.equal(gameAvatar, 'portrait-1')
  assert.equal(card.avatar_list[2].square_icon, undefined)
  assert.equal(card.buddy_list[0].square_icon, 'portrait-54001')
  assert.equal(pictures.loaded.length, 17)
  assert.ok(pictures.peak > 1 && pictures.peak <= 8)
})

test('跨页面按实际满分优先，提醒接受 S+ 别名和更高评级', async () => {
  const { atLeastRating, isFullScore } = await import('../dist/lib/battleRating.js')
  for (const rating of ['SP', 'S+', 'S_PLUS', 'SP2', 'SS', 'SSS＋']) assert.ok(atLeastRating(rating, 'SP'))
  for (const rating of [undefined, 'S', 'B', 'Something']) assert.equal(atLeastRating(rating, 'SP'), false)
  assert.equal(isFullScore(150000, 160000, 150000), false)
  assert.equal(isFullScore(160000, 160000, 150000), true)
  assert.equal(isFullScore(481000, 0, 481000, 663000), true)
  assert.equal(isFullScore(0, 0), false)
})
