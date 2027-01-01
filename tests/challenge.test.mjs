import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import template from 'art-template'
import * as battle from '../dist/lib/challenge.js'
import { agentColor } from '../dist/lib/agentColor.js'
import { loadSource } from './helpers/isolated-source.mjs'

const resource = name => fileURLToPath(new URL('../resources/' + name, import.meta.url))
const sys = {
  templatePath: resource('challenge'), scale: '', resourcesPath: '', currentPath: '', createdby: '',
  playerAvatar: resource('common/layout/avatar.html'), fullScore: resource('common/layout/full-score.html'),
  battleRating: resource('common/layout/rating.html')
}
const render = (file, data) => template(resource(file + '.html'), {
  sys, defaultLayout: resource('common/layout/index.html'), player: { nickname: '<test>', game_uid: '12345678' },
  previous: false, cover: [], ...data
})
const page = report => render('challenge/index', { ...battle.modes[report.mode], report })
const avatar = { id: 1091, rank: 0, rarity: 'S', role_square_url: 'image-1091' }
const time = { year: 2026, month: 12, day: 8, hour: 8, minute: 10, second: 40 }

test('挑战详情按个人参榜状态展示对应排名和切换指令，无状态时隐藏提示', () => {
  for (const [mode, { command }] of Object.entries(battle.modes)) {
    const detail = userRankAllowed => render('challenge/index', {
      ...battle.modes[mode], report: { mode, stages: [] }, userRankAllowed
    })
    assert.match(detail(true), new RegExp(command + '排名：已开启.*%隐藏' + command + '排名'))
    assert.match(detail(false), new RegExp(command + '排名：已关闭.*%显示' + command + '排名'))
    assert.doesNotMatch(detail(null), /class="switch"/)
  }
})

test('式舆保留低层双队、第五防线满分、蓝色 S+ 及更新前的单队格式', () => {
  const d = {
    brief: { score: 150000, rating: 'S+', rank_percent: 181 },
    fitfh_layer_detail: { layer_challenge_info_list: [{ score: 50000, avatar_list: [avatar] }] },
    fourth_layer_detail: { layer_challenge_info_list: [{ avatar_list: [avatar] }, { avatar_list: [] }] },
    first_layer_detail: { layer_challenge_info_list: { avatar_list: [avatar] } }
  }
  const report = battle.defense({ hadal_info_v2: d })
  assert.deepEqual(report.stages.map(s => s.teams.length), [1, 2, 1])
  const html = page(report)
  assert.match(html, /rating\/SP\.png/)
  assert.match(html, /max_score\/150000\.png/)
  assert.match(html, /max_score\/50000\.png/)
  assert.match(html, /1.81%/)
  assert.match(html, /队伍 02/)
  assert.doesNotMatch(html, /<test>|undefined|NaN/)
  const lower = battle.defense({ hadal_info_v2: { first_layer_detail: d.first_layer_detail, brief: { cur_period_zone_layer_count: 1 } } })
  assert.equal(lower.value, 1)
  assert.equal(lower.full, false)
})

test('危局区分试炼与绝境，拟境保留星级、无伤和用时', () => {
  const room = { star: 2, total_star: 3, score: 65000, challenge_time: time, boss: [{ name: '首领' }] }
  const html = page(battle.assault({ list: [room], hard_list: [room], total_score: 195000, hard_rank_percent: 67 }))
  assert.match(html, /绝境挑战/)
  assert.match(html, /max_score\/195000\.png/)
  assert.equal(html.match(/max_score\/65000\.png/g).length, 3)
  assert.equal(html.match(/class="lit"/g).length, 4)
  assert.match(html, /0.67%/)
  const report = battle.simulation({ list: [
    { star: 4, challenge_time: { minute: 1, second: 59 }, boss: { medal: { is_no_injured: true } } },
    { star: 2, challenge_time: { minute: 0, second: 3 } }
  ] })
  assert.equal(report.value, '02:02')
  const holo = page(report)
  assert.match(holo, /6 星.*class="flawless">无伤 1 间/s)
  assert.equal(holo.match(/class="flawless">无伤通关/g).length, 1)
  assert.equal(holo.match(/class="lit"/g).length, 6)
  const injured = page(battle.simulation({ list: [{ boss: { medal: { is_no_injured: false } } }] }))
  assert.match(injured, /无伤 0 间/)
  assert.doesNotMatch(injured, /class="flawless"/)
})

test('危局绝境优先，两组独立编号、计分和排名，旧期仍只展示试炼', () => {
  const hard = { score: 45678, star: 3, boss: [{ name: '绝境首领' }] }
  const normal = { score: 51234, star: 2, boss: [{ name: '试炼首领' }] }
  const data = { list: [normal, normal], total_score: 102468, total_star: 4, rank_percent: 123 }
  const report = battle.assault({ ...data, hard_list: [hard], hard_rank_percent: 67 })
  assert.deepEqual(report.stages.map(s => [s.hard, s.position]), [[true, '01'], [false, '01'], [false, '02']])
  assert.match(page(report), /绝境挑战.*绝境首领.*试炼挑战.*试炼首领/s)
  const overview = report => render('challenge/summary', {
    cards: [{ ...battle.modes.deadly, mode: 'deadly', report }], completed: 1
  })
  for (const html of [page(report), overview(report)]) {
    assert.match(html, /绝境.*3 星.*45678.*0\.67%.*试炼.*4 星.*102468.*1\.23%/s)
  }
  const historical = battle.assault(data)
  assert.doesNotMatch(overview(historical), /绝境|assault-scores/)
  assert.match(page(historical), /试炼总分.*102468.*获得 4 星/s)
})

test('拟境每张首领图只嵌入一次，缺图时总览回退至出战代理人', () => {
  const art = 'data:image/png;base64,ZnJvbnQ='
  const report = battle.simulation({ list: [{ boss: { icon: art } }] })
  const summary = row => render('challenge/summary', {
    cards: [{ ...battle.modes.holo, mode: 'holo', report, ...row }], completed: 1
  })
  for (const html of [page(report), summary({ art })]) {
    assert.equal(html.split(art).length, 2)
    assert.match(html, /boss-backdrop/)
    assert.match(html, /boss-figure/)
  }
  const fallback = summary({ face: 'agent-icon' })
  assert.match(fallback, /src="agent-icon"/)
  assert.doesNotMatch(fallback, /boss-backdrop/)
})

test('临界保留历史分数上限、全部支援队以及金色 S+，启幕过滤空关并保留双队与羁绊', () => {
  const report = battle.deduction({
    void_front_battle_abstract_info_brief: { total_score: 663000, ending_record_bg_pic: 'period-art' },
    main_challenge_record_list: [{ name: 'STAGE 01', star: 'S+', sub_challenge_record: [
      { name: '1-1', avatar_list: [avatar] }, { name: '1-2' }, { name: '1-3' }
    ] }]
  })
  const html = page(report)
  assert.match(html, /class="score-frame".*src="period-art"/s)
  assert.match(html, /max_score\/663000\.png/)
  assert.match(html, /rating\/SP2\.png/)
  assert.match(html, /1-3/)
  const curtain = battle.opening({
    total_score: 60000, rank_percent: 5010, start_time: time, end_ts_over_42_days: true,
    record_list: [{ room_name: '未开放' }, {
      room_name: '战场', chapter_name: '绝境魔城', team1: [avatar], team2: [{ id: 2, rank: 6, avatar_icon: 'agent2' }],
      bond_list: [{ bond_rarity: 4, valid_avatar_num: 0, bond_icon: 'bond' }]
    }]
  })
  assert.equal(curtain.stages.length, 1)
  const act = page(curtain)
  assert.match(act, /class="score-frame"/)
  assert.match(act, /50.00%\+/)
  assert.match(act, /剩余 42 天以上/)
  assert.match(act, /src="agent2"/)
  assert.doesNotMatch(act, /class="cinema r0"/)
  assert.match(act, /class="cinema r6">6<\/b>/)
  assert.match(act, /src="bond".*?<span>0<\/span>/s)
  assert.doesNotMatch(act, /未开放/)
})

test('战绩封面高清图匹配皮肤，未收录或下载失败时沿用实际出战头像', async () => {
  const context = vm.createContext({})
  const download = loadSource(context, 'lib/download.ts', {
    './convert.js': { char: { skinIdToFilename: (id, skin) => id === 1091 && skin === 3110911 ? 'IconRole13_01' : null } },
    './download/download.js': { downloadHakushFile: async (_, __, file) => file }
  })
  const view = loadSource(context, 'lib/challengeView.ts', {
    './challenge.js': battle, './plugin.js': { ZZZPlugin: {} }, './download.js': download, './agentColor.js': { agentColor },
    './panelRank.js': {}, './convert/bangboo.js': { idToName: () => '邦布' }, './convert/char.js': { idToName: () => '雅' },
    './publicImages.js': { battleIcon: async url => url || '' },
    './playerAvatar.js': { optionalImage: async image => image }
  })
  const app = { e: {}, render: (_, data) => data.cover[0] }
  const cover = icon => view.showBattle(app, {
    mode: 'abyss', stages: [{ teams: [{ members: [{ id: 1091, icon }] }] }]
  })
  const current = 'role_square_avatar_1091_3110911.png?v=1'
  assert.equal(await cover(current), 'IconRoleCrop13_01.webp')
  const unknown = 'role_square_avatar_1091_9999999.png'
  assert.equal(await cover(unknown), unknown)
  download.getSquareAvatar = async () => null
  assert.equal(await cover(current), current)

  const report = battle.assault({ list: [{
    avatar_list: [avatar, { id: 1641, role_square_url: 'role_square_avatar_1641_3116412.png?v=1' }],
    buddy: { id: 1, rarity: 'S', bangboo_rectangle_url: 'buddy' }
  }] })
  await view.showBattle(app, report)
  const [agent, skin, pet] = report.stages[0].teams[0].members
  assert.equal(agent.color, agentColor(agent.id))
  assert.equal(skin.color, '#315fdd')
  assert.equal(pet.color, undefined)
  const html = page(report)
  assert.match(html, /--agent: #315fdd/)
  assert.match(html, /class="photo rarity-S"/)
})

test('战绩只读，缺数据、单个接口失败以及上期指令不会影响其他成绩', async () => {
  const calls = []
  const context = vm.createContext({ logger: { warn() {} } })
  const plugin = { ZZZPlugin: class { constructor(config) { this.rule = config.rule } } }
  const view = loadSource(context, 'lib/challengeView.ts', {
    './challenge.js': battle, './plugin.js': plugin, './download.js': {}, './agentColor.js': { agentColor },
    './panelRank.js': {}, './convert/bangboo.js': {}, './convert/char.js': { idToName: () => '雅' }, './playerAvatar.js': {},
    './publicImages.js': { battleIcon: async url => url || '' }
  })
  const { Challenge } = loadSource(context, 'apps/challenge.ts', {
    '../lib/common.js': { rulePrefix: '^#zzz' }, '../lib/plugin.js': plugin,
    '../lib/settings.js': { default: { getConfig: () => ({}) } },
    '../lib/challenge.js': battle, '../lib/challengeView.js': view
  })
  const app = new Challenge()
  app.e = { msg: '#zzz上期战绩' }
  assert.match(app.e.msg, new RegExp(app.rule[0].reg))
  assert.doesNotMatch('#zzz迷宫战绩', new RegExp(app.rule[0].reg))
  const replies = {
    zzzChallengePeriod: { hadal_ver: 'v2', hadal_info_v2: { first_layer_detail: { layer_challenge_info_list: [{ avatar_list: [avatar] }] } } },
    zzzDeadlyPeriod: { has_data: true, total_score: 170000, list: [{ avatar_list: [avatar] }] },
    zzzHoloBossPeriod: { unlock: false },
    zzzVoidFrontBattlePeriodDetailPeriod: { has_detail_record: true, total_score: 65432 }
  }
  app.getAPI = async () => ({ api: { getFinalData: async method => {
    calls.push(method)
    if (!replies[method]) throw new Error('private')
    return replies[method]
  } } })
  app.getPlayerInfo = async () => {}
  app.render = (file, data) => render(file.replace('.html', ''), data)
  const html = await app.overview()
  assert.equal(calls.length, 5)
  assert.ok(calls.every(method => method.endsWith('Period')))
  assert.match(html, /式舆防卫战.*危局强袭战.*临界推演.*拟境湮灭战.*启幕编演/s)
  assert.match(html, /暂时无法获取/)
  assert.match(html, /暂无战绩/)
  assert.match(html, /170000/)
  assert.match(html, /65432/)
  assert.match(html, /%上期启幕/)
  assert.equal(html.match(/class="cut"/g).length, 1)
  assert.doesNotMatch(html, /private|<test>|class="switch"/)
  app.getAPI = async () => ({ api: { getFinalData: async () => { throw new Error('offline') } } })
  app.reply = text => text
  assert.match(await app.overview(), /稍后重试/)
})

test('启幕排名两队分行，原有活动榜仍保留一行和邦布', () => {
  const rank = (theme, team) => render('rank/activity/index', {
    header: { theme }, total: 1, scoredData: [{ player: {}, metrics: [], teams: [{ name: '战场', ...team }] }]
  })
  const html = rank('curtain', { members: [{ icon: 'first' }], reserve: [{ icon: 'second' }] })
  assert.equal(html.match(/class="lineup"/g).length, 2)
  assert.match(html, /src="first".*src="second"/s)
  const normal = rank('abyss', { members: [{ icon: 'agent' }], reserve: [], pet: { icon: 'pet' } })
  assert.equal(normal.match(/class="lineup"/g).length, 1)
  assert.match(normal, /src="agent".*src="pet"/s)
})
