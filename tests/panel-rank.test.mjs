import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'
import { setImmediate } from 'node:timers/promises'
import { loadSource } from './helpers/isolated-source.mjs'
import _ from 'lodash'
import { fixture, character, rulePrefix } from './helpers/panel-fixture.mjs'

// 与面板指令测试共用假事件，隔离 Redis、群成员、面板文件和资源下载。
async function ranking(options = {}) {
  const panels = new Map()
  const hashes = new Map()
  const switches = new Map()
  const reads = []
  const rankQueries = []
  const config = { max_display: 4, panel_page_size: 15 }
  const modes = {
    ABYSS: 'abyss', DEADLY: 'deadly', HOLO_BOSS: 'holoBoss', VOID_FRONT_BATTLE: 'voidFrontBattle', CURTAIN: 'curtain',
    CLIMBING_TOWER_S1: 'tower', CLIMBING_TOWER_S2: 'tower', CLIMBING_TOWER_S3: 'tower', CLIMBING_TOWER_S4: 'tower'
  }
  for (const [type, name] of Object.entries(modes)) {
    for (const [index, row] of (options[name] || []).entries()) {
      const uid = row.player.player.game_uid
      switches.set(`ZZZ:RANK:${type}:100:${uid}`, 1)
      switches.set(`ZZZ:RANK:UID2QQS:100:${uid}:${row.user ?? index + 11}`, 1)
    }
  }
  const read = name => uids => (options[name] || []).filter(row => uids.includes(row.player.player.game_uid))
  const context = vm.createContext({
    Bot: { gl: new Map() },
    setTimeout: options.setTimeout ?? setTimeout, clearTimeout,
    logger: { warn() {}, debug() {} },
    redis: {
      async *scanIterator({ MATCH: pattern }) {
        rankQueries.push(pattern)
        const re = new RegExp('^' + pattern.replaceAll('*', '.*') + '$')
        const keys = [...switches.keys()].filter(key => re.test(key))
        yield keys
        if (keys.length) yield keys[0]
      },
      del: async keys => [keys].flat().forEach(key => { switches.delete(key); hashes.delete(key) }),
      mGet: async keys => keys.map(key => switches.get(key)),
      get: async key => switches.get(key),
      set: async (key, value, opts) => { if ((!opts?.XX || switches.has(key)) && (!opts?.NX || !switches.has(key))) switches.set(key, value) },
      hSet: async (key, field, value) => {
        if (!hashes.has(key)) hashes.set(key, {})
        hashes.get(key)[field] = value
      },
      hDel: async (key, field) => { if (hashes.has(key)) delete hashes.get(key)[field] },
      hGet: async (key, field) => hashes.get(key)?.[field],
      hGetAll: async key => { rankQueries.push(key); return hashes.get(key) || {} }
    }
  })
  const load = (file, deps) => loadSource(context, file, deps)
  const settings = { default: {
    getConfig: () => config,
    setSingleConfig(app, key, value) {
      assert.equal(app, 'rank')
      if (options.failSave) return false
      config[key] = value
      return true
    },
    merge: () => ({ rank: { ...config } }),
    analysis: data => Object.assign(config, data.rank)
  } }
  const guoba = async () => {
    const { supportGuoba } = await load('../guoba.support.js', {
      './dist/lib/path.js': { resourcesPath: 'resources' },
      './dist/lib/settings.js': settings,
      lodash: { default: _ },
      path: { default: path }
    })
    return supportGuoba().configInfo
  }
  const { Calculator } = await load('model/damage/Calculator.ts', {
    './BuffManager.js': { runtime: {}, elementType2element: null, anomalyEnum: {} },
    '../../utils/file.js': { getMapData: () => ({}) },
    '../../lib/convert.js': { property: {} },
    '../../lib/settings.js': settings,
    './avatar.js': { charData: {} },
    lodash: { default: _ }
  })
  const activityRank = await load('lib/rank.ts', { './settings.js': settings })
  const rank = await load('lib/panelRank.ts', {
    './rank.js': activityRank,
    'node:timers/promises': { setImmediate },
    './panelTheme.js': await load('lib/panelTheme.ts', {}),
    './playerAvatar.js': await load('lib/playerAvatar.ts', {}),
    './settings.js': settings,
    './avatar.js': { formatPanelData: data => data },
    './db.js': { panelRevision: options.panelRevision ?? (() => undefined), getPanelData: uid => { reads.push(uid); return panels.get(uid) ?? [] } },
    './download.js': {
      getSquareAvatar: options.getSquareAvatar ?? (async () => ''),
      getWeaponImage: options.getWeaponImage ?? (async () => '')
    },
    './convert.js': { char: { idToName: () => '星见雅', idToSprite: id => id === '1491' ? '58' : null } },
    '../model/damage/avatar.js': {
      damageReady: Promise.resolve(),
      avatar_calc: panel => {
        if (!panel.skills) return
        const calc = new Calculator({ avatar: panel })
        calc.skills.push(...panel.skills)
        calc.calc_skill = skill => ({ result: { expectDMG: skill.value, critDMG: 99999 } })
        return calc
      }
    }
  })
  const plugin = { ZZZPlugin: class {
    constructor(options) { this.rule = options.rule }
    parseMsgPrefix() { return this.e.msg.replace(new RegExp(rulePrefix), '') }
    get queryUserId() {
      return this.e.at && !this.e.atBot && config.query?.others !== false ? this.e.at : this.e.user_id
    }
    async getUID() { return '10000001' }
  } }
  const battleRating = await load('lib/battleRating.ts', {})
  const holo = await load('model/holoBoss.ts', {})
  const { Rank } = await load('apps/rank.ts', {
    '../lib/battleRating.js': battleRating,
    '../lib/common.js': { rulePrefix },
    '../lib/settings.js': settings,
    '../lib/activityRank.js': await load('lib/activityRank.ts', {
      './battleRating.js': battleRating,
      './panelRank.js': rank,
      './playerAvatar.js': await load('lib/playerAvatar.ts', {}),
      './download.js': {
        getSquareAvatar: options.getSquareAvatar ?? (async () => null),
        getSquareBangboo: options.getSquareBangboo ?? (async () => null)
      }
    }),
    '../lib/panelRank.js': rank,
    '../lib/avatar.js': { resolvePanelChar: name => ['星见雅', '雅'].includes(name) && { name: '雅', id: 1091 } },
    '../lib/plugin.js': plugin,
    '../lib/rank.js': activityRank,
    '../lib/db.js': {
      getCurtainDataInGroupRank: read('curtain'), getAbyssDataInGroupRank: read('abyss'), getDeadlyDataInGroupRank: read('deadly'),
      getVoidFrontBattleDataInGroupRank: read('voidFrontBattle'), getClimbingTowerDataInGroupRank: read('tower'),
      getHoloBossDataInGroupRank: read('holoBoss')
    },
    '../model/holoBoss.js': holo,
    lodash: { default: _ }
  })
  const event = { group_id: 100, user_id: 11 }
  const command = async (msg, extra) => {
    const app = new Rank()
    app.e = { ...event, msg, ...extra }
    const replies = []
    app.reply = text => replies.push(text)
    app.e.reply = app.reply
    app.render = (path, data) => replies.push({ path, data })
    const rule = app.rule.find(rule => new RegExp(rule.reg).test(msg))
    assert.ok(rule)
    await app[rule.fnc]()
    return { fnc: rule.fnc, replies }
  }
  const update = async options => {
    const f = await fixture({
      groupId: 100, userId: 11, uid: '10000001', msg: '#zzz更新面板', hasCk: true,
      characters: [character('安比', true, 1011), character('雅', false, 1091)],
      registerPanelRank: rank.registerPanelRank, ...options
    })
    await f.panel.handleRule()
    return f
  }
  const activity = async (file, msg, result, extra = {}) => {
    const saves = []
    const save = uid => { saves.push(uid); return !options.failSave }
    const mod = await load('apps/' + file + '.ts', {
      '../lib/common.js': { rulePrefix },
      '../lib/plugin.js': plugin,
      '../lib/settings.js': settings,
      '../lib/rank.js': activityRank,
      '../lib/db.js': {
        saveAbyssData: save, saveDeadlyData: save, saveVoidFrontBattleData: save, saveCurtainData: save,
        saveClimbingTowerData: save, saveHoloBossData: save, getHoloBossData: () => options.previousHolo
      },
      '../model/holoBoss.js': holo,
      '../lib/challenge.js': await load('lib/challenge.ts', { './battleRating.js': battleRating, '../model/holoBoss.js': holo }),
      '../lib/challengeView.js': {
        showBattle: (app, report, previous, userRankAllowed) => app.render('challenge/index.html', { report, previous, userRankAllowed })
      },
      '../model/climbingTower.js': await load('model/climbingTower.ts', {}),
      lodash: { default: _ }
    })
    const [App] = Object.values(mod)
    const app = new App()
    app.e = { ...event, msg: '#zzz' + msg, ...extra }
    const uid = String(app.queryUserId) === '11' ? '10000001' : '10000002'
    app.getAPI = async () => ({ uid, api: { getFinalData: async () => result } })
    app.getPlayerInfo = async () => { app.e.playerCard = { player: { game_uid: options.cardUid || uid } } }
    const renders = []
    app.render = (path, data) => renders.push({ path, data })
    await app[app.rule[0].fnc]()
    return { renders, saves }
  }
  return { ...rank, activityRank, event, command, update, reads, config, panels, hashes, guoba, activity, rankQueries, switches }
}

const panel = (equip_score, skills) => ({ id: 1091, equip_score, skills, equip: [] })
const main = value => ({ isMain: true, type: 'AX', name: '主技能', value })
const ultimate = value => ({ type: 'RZ', name: '终结技：完整', value })

test('only a successful group refresh by the owner qualifies that UID, including previously saved roles', async () => {
  const { panels, update, hashes, command, reads } = await ranking()
  panels.set('10000001', [panel(200)])
  panels.set('10000002', [panel(300)])
  for (const options of [
    { msg: '#zzz雅面板' }, { msg: '#zzz面板列表' }, { cooldown: true }, { mysFailure: true },
    { hasCk: false, enkaFailure: true }, { isPrivate: true }, { groupId: undefined }, { at: 22 },
    { msg: '#zzz更新安比面板', missingOwnedChar: true }, { characters: [] }
  ]) await update(options)
  assert.equal(hashes.size, 0)
  await update({ msg: '#zzz更新安比面板' })
  await update({ msg: '#zzz更新展柜面板', groupId: 200, uid: '10000002', userId: 22 })
  const a = await command('#zzz星见雅排名')
  assert.equal(a.replies[0].path, 'rank/panel/index.html')
  assert.equal(a.replies[0].data.list[0].uid, '10000001')
  assert.deepEqual(reads, ['10000001'])
  const b = await command('#绝区零雅排行榜', { group_id: 200 })
  assert.equal(b.replies[0].data.list[0].uid, '10000002')
  assert.match((await command('#zzz雅排名', { group_id: 300 })).replies[0], /暂无/)
})

test('a master can silence one group, without affecting activity boards or enrolling users while closed', async () => {
  const { command, update, hashes } = await ranking()
  assert.match((await command('#zzz关闭角色排名')).replies[0], /主人/)
  assert.match((await command('#zzz关闭角色排名', { isMaster: true })).replies[0], /已关闭/)
  await update()
  assert.equal(hashes.size, 0)
  for (const msg of ['#zzz星见雅排名', '#zzz雅群内排名2', '#zzz角色排名']) {
    assert.deepEqual((await command(msg)).replies, [])
  }
  assert.match((await command('#zzz雅排名', { group_id: 200 })).replies[0], /暂无/)
  assert.match((await command('#zzz开启面板排名', { isMaster: true })).replies[0], /已开启/)
  assert.match((await command('#zzz雅排名')).replies[0], /暂无/)
  assert.equal((await command('#zzz深渊排名')).fnc, 'abyssRank')
  assert.equal((await command('#zzz关闭群排名')).fnc, 'switchRank')
})

const activityBoards = ['深渊', '危局', '绝境', '拟境', '临界', '启幕', '爬塔S1', '爬塔S2', '爬塔S3', '爬塔S4']

test('总开关默认开启，仅主人可设置，关闭后覆盖活动白名单和群开关，重开后保留原设置', async () => {
  const { command, config, hashes, panels, update, guoba, switches, rankQueries } = await ranking()
  const owner = { isMaster: true, group_id: undefined, isPrivate: true }
  const form = await guoba()
  assert.equal(form.schemas.find(item => item.field === 'rank.enable')?.component, 'Switch')
  config.allow_group = false
  config.white_list = [100]
  panels.set('10000001', [panel(240)])
  await update()
  await command('#zzz关闭角色排名', { isMaster: true, group_id: 200 })
  assert.match((await command('#zzz关闭全局排名')).replies[0], /主人/)
  assert.equal((await command('#zzz雅排名')).replies[0].data.total, 1)
  assert.match((await command('#绝区零关闭全局群排名', owner)).replies[0], /已关闭/)
  assert.equal(form.getConfigData().rank.enable, false)
  const previous = new Map(switches)
  rankQueries.length = 0
  for (const group_id of [100, 200, 300]) {
    for (const msg of ['雅排名', '星见雅排行榜2', '面板排名', '爬塔排名', '显示深渊排名', ...activityBoards.map(name => name + '排名')]) {
      assert.deepEqual((await command('#zzz' + msg, { group_id })).replies, [], msg)
    }
    await update({ groupId: group_id, uid: '10000002' })
  }
  assert.deepEqual(rankQueries, [])
  assert.deepEqual(switches, previous)
  assert.equal(hashes.size, 1)
  assert.deepEqual(Object.keys([...hashes.values()][0]), ['10000001'])
  assert.match((await command('#zzz开启全局排名')).replies[0], /主人/)
  assert.equal(config.enable, false)
  form.setConfigData({ 'rank.enable': true }, { Result: { ok() {} } })
  assert.equal((await command('#zzz雅排名')).replies[0].data.total, 1)
  assert.deepEqual((await command('#zzz雅排名', { group_id: 200 })).replies, [])
  assert.match((await command('#zzz深渊排名')).replies[0], /没有/)
  assert.equal(config.allow_group, false)
  assert.deepEqual(config.white_list, [100])
  form.setConfigData({ 'rank.enable': false }, { Result: { ok() {} } })
  assert.deepEqual((await command('#zzz雅排名')).replies, [])
  assert.match((await command('#zzz开启全局排名', owner)).replies[0], /已开启/)
  assert.equal(form.getConfigData().rank.enable, true)
})

test('停用期间可调整群设置但不能绕过总开关，保存失败不报成功', async () => {
  const { command, config } = await ranking()
  const owner = { isMaster: true }
  await command('#zzz关闭全局排名', owner)
  assert.match((await command('#zzz开启角色排名', owner)).replies[0], /总开关/)
  assert.deepEqual((await command('#zzz雅排名')).replies, [])
  assert.equal(config.enable, false)
  const failed = await ranking({ failSave: true })
  assert.match((await failed.command('#zzz关闭全局排名', owner)).replies[0], /失败/)
  assert.notEqual(failed.config.enable, false)
})

test('活动榜被黑名单禁用后立即中止，不继续读榜或影响角色榜', async () => {
  const { command, config, rankQueries } = await ranking()
  config.black_list = [100]
  for (const name of activityBoards) {
    const { replies } = await command('#zzz' + name + '排名')
    assert.equal(replies.length, 1)
    assert.match(replies[0], /已关闭/)
  }
  assert.deepEqual(rankQueries, [])
  assert.match((await command('#zzz雅排名')).replies[0], /暂无/)
})

const personalRecords = [
  ['abyss', '深渊', { hadal_ver: 'v2', hadal_info_v2: { first_layer_detail: {} } }],
  ['deadly', '危局', { has_data: true }],
  ['holoBoss', '拟境', { unlock: true, list: [{}] }],
  ['voidFrontBattle', '临界', { void_front_battle_detail: { void_front_battle_abstract_info_brief: { rank_percent: 10 } } }],
  ['voidFrontBattlePeriod', '启幕', { has_detail_record: true, total_score: 50000 }],
  ['climbingTower', '爬塔', {}]
]

test('关闭总开关、代查、私聊或上期仍可查个人战绩，不保存、登记或显示参榜提示', async () => {
  const { activity, config, switches, hashes } = await ranking()
  for (const args of personalRecords) {
    for (const { enable = true, ...extra } of [
      { enable: false }, { at: 22 }, { isPrivate: true }, { group_id: undefined }, { user_id: undefined }
    ]) {
      config.enable = enable
      const { renders, saves } = await activity(...args, extra)
      assert.equal(renders.length, 1)
      assert.equal(renders[0].data.userRankAllowed, null)
      assert.deepEqual(saves, [])
      assert.equal(switches.size, 0)
      assert.equal(hashes.size, 0)
    }
  }
  config.enable = true
  for (const [file, msg, data] of personalRecords.slice(0, 5)) {
    const { saves, renders } = await activity(file, '上期' + msg, data)
    assert.equal(renders.length, 1)
    assert.deepEqual(saves, [])
    assert.equal(switches.size, 0)
  }
  for (const args of personalRecords) {
    const { renders, saves } = await activity(...args)
    assert.equal(renders[0].data.userRankAllowed, true)
    assert.deepEqual(saves, ['10000001'])
  }
})

test('活动排名黑白名单兼容字符串和数字群号，按实际查询对象判断是否报名', async () => {
  const { activity, config, command, switches, hashes } = await ranking()
  const curtain = personalRecords[4]
  config.black_list = [100]
  assert.match((await command('#zzz启幕排名', { group_id: '100' })).replies[0], /已关闭/)
  assert.deepEqual((await activity(...curtain, { group_id: '100' })).saves, [])
  assert.equal(switches.size, 0)
  config.allow_group = false
  config.white_list = ['100']
  assert.match((await command('#zzz启幕排名')).replies[0], /暂无本期/)
  for (const extra of [{ at: '11' }, { at: 99, atBot: true }]) {
    assert.deepEqual((await activity(...curtain, extra)).saves, ['10000001'])
  }
  config.query = { others: false }
  assert.deepEqual((await activity(...curtain, { at: 22 })).saves, ['10000001'])
  assert.equal(hashes.get('ZZZ:RANK:OWNER:100')['10000001'], '11')
})

test('战绩写入失败或返回的玩家与查询 UID 不符时仍出图，不修改归属与报名', async () => {
  for (const opts of [{ failSave: true }, { cardUid: '10000002' }]) {
    const { activity, switches, hashes } = await ranking(opts)
    for (const args of personalRecords) {
      const { renders, saves } = await activity(...args)
      assert.equal(renders[0].data.userRankAllowed, null)
      assert.deepEqual(saves, opts.failSave ? ['10000001'] : [])
      assert.equal(switches.size, 0)
      assert.equal(hashes.size, 0)
    }
  }
})

test('拟境未超越本期最佳时仍可加入本群，不改写原始记录', async () => {
  const start_time = battleDate(1)
  const { activity, switches } = await ranking({ previousHolo: { result: { start_time, list: [{ star: 4 }] } } })
  const { renders, saves } = await activity('holoBoss', '拟境', { unlock: true, start_time, list: [{ star: 3 }] })
  assert.deepEqual(saves, [])
  assert.equal(renders[0].data.userRankAllowed, true)
  assert.equal(switches.get('ZZZ:RANK:HOLO_BOSS:100:10000001'), 1)
})

test('ranking compares main expected damage first, keeps disk totals, filters former members and paginates', async () => {
  const { event, registerPanelRank, getPanelRank, panels, config } = await ranking()
  config.panel_page_size = 2
  for (const [index, damage] of [800, 900, 800, 1200, NaN].entries()) {
    const uid = String(1300000000 + index)
    await registerPanelRank({ ...event, user_id: 11 + index }, uid)
    panels.set(uid, [panel(200 + index, [ultimate(10000), main(damage)])])
  }
  const group = { getMemberMap: async () => new Map([[11, {}], ['12', {}], [13, {}], [15, {}]]) }
  const a = await getPanelRank({ ...event, group }, 1091, 1)
  assert.equal(a.total, 4)
  assert.equal(a.mine, 3)
  assert.equal(a.pages, 2)
  assert.equal(a.skill, '主技能')
  assert.deepEqual(Array.from(a.list, row => [row.value, row.score]), [['900', 201], ['800', 202]])
  const b = await getPanelRank({ ...event, group }, 1091, 2)
  assert.equal(b.list[0].position, 3)
  assert.equal(b.list[0].isMe, true)
  assert.equal(b.list[1].value, '—')
})

test('all pages share the first valid painting color in rank order, including colors beyond page one', async () => {
  const { event, registerPanelRank, getPanelRank, panels, config } = await ranking()
  config.panel_page_size = 2
  for (const [user_id, damage, color] of [
    [11, 100, '#ff3344'], [12, 200, '#05777A'], [13, 300, '#oops'], [14, 400, ''], [15, 500, '#ffffff']
  ]) {
    const uid = String(10000000 + user_id)
    await registerPanelRank({ ...event, user_id }, uid)
    panels.set(uid, [{ ...panel(user_id, [main(damage)]), vertical_painting_color: color }])
  }
  const group = { getMemberMap: async () => new Map([11, 12, 13, 14].map(id => [id, {}])) }
  for (const page of [1, 2]) {
    const data = await getPanelRank({ ...event, group }, 1091, page)
    assert.equal(data.theme.base, '#05777A')
    assert.equal(data.theme.ink, '#ffffff')
    assert.equal(data.page, page)
  }
})

test('a score ranking uses only the selected agent and falls back when no ranked panel has a color', async () => {
  const { event, registerPanelRank, getPanelRank, panels } = await ranking()
  await registerPanelRank(event, '10000001')
  await registerPanelRank({ ...event, user_id: 12 }, '10000002')
  panels.set('10000001', [{ ...panel(100), vertical_painting_color: '#ff3344' }])
  panels.set('10000002', [{ ...panel(200), vertical_painting_color: ' #daef94 ' }])
  const ranked = await getPanelRank(event, 1091, 1)
  assert.equal(ranked.theme.base, '#daef94')
  assert.equal(ranked.theme.ink, '#000000')
  panels.set('10000001', [{ ...panel(100), vertical_painting_color: null }])
  panels.set('10000002', [{ ...panel(300), id: 1011, vertical_painting_color: '#ffffff' }, panel(200)])
  assert.equal((await getPanelRank(event, 1091, 1)).theme, undefined)
})

test('visible ultimate takes priority over hidden parts or higher attacks, then disk score when absent', async () => {
  const { event, registerPanelRank, getPanelRank, panels } = await ranking()
  await registerPanelRank(event, '12345678')
  await registerPanelRank(event, '12345678')
  const hidden = { type: 'RZ0', isHide: true, name: '终结技：分段', value: 4000 }
  const attack = { type: 'A', name: '普攻', value: 5000 }
  for (const type of ['RZ', 'RZP', 'RQ']) {
    panels.set('12345678', [panel(219.987, [hidden, attack, { ...ultimate(1234), type }])])
    const result = await getPanelRank(event, 1091, 1)
    assert.equal(result.total, 1)
    assert.equal(result.skill, '终结技：完整')
    assert.equal(result.list[0].value, '1,234')
  }
  await registerPanelRank({ ...event, user_id: 12 }, '12345679')
  panels.set('12345678', [panel(0, [hidden, attack])])
  panels.set('12345679', [panel(198.123)])
  const scores = await getPanelRank(event, 1091, 1)
  assert.equal(scores.skill, undefined)
  assert.deepEqual(Array.from(scores.list, row => row.value), ['198.12', '0.00'])
})

test('missing images, unavailable member lists and malformed records do not suppress valid updated panels', async () => {
  let weapons = 0
  const { event, registerPanelRank, command, panels, hashes } = await ranking({
    getSquareAvatar: async () => { throw Error('offline') },
    getWeaponImage: async () => { weapons++; throw Error('offline') }
  })
  for (let i = 0; i < 17; i++) {
    const uid = String(10000000 + i)
    await registerPanelRank({ ...event, user_id: i + 11 }, uid)
    panels.set(uid, [{ ...panel(i), weapon: { id: 12000 } }])
  }
  const records = hashes.values().next().value
  records['11000000'] = '{'
  records['12000000'] = JSON.stringify({ user: '999', nickname: '无面板' })
  const group = { getMemberMap: async () => { throw Error('unsupported') } }
  const data = (await command('#ZZZ群内雅排名2', { group })).replies[0].data
  assert.equal(data.mine, 17)
  assert.equal(data.total, 17)
  assert.equal(data.list.length, 2)
  assert.equal(data.list[1].position, 17)
  assert.equal(data.portrait, null)
  assert.equal(data.icons[12000], null)
  assert.equal(weapons, 1)
  panels.set('10000000', [panel(299)])
  const latest = (await command('#zzz雅排名')).replies[0].data
  assert.equal(latest.mine, 1)
  assert.equal(latest.list[0].value, '299.00')
})

test('a ranking storage failure does not break the successful refresh reply', async () => {
  const { update } = await ranking()
  let attempted = false
  const { renders } = await update({
    registerPanelRank: async () => { attempted = true; throw Error('redis unavailable') }
  })
  assert.equal(attempted, true)
  assert.equal(renders[0].path, 'panel/refresh.html')
})

test('panel_page_size defaults to 15 for legacy configs and clamps each page to 1–30 entries', async () => {
  const { registerPanelRank, panels, config, event, command } = await ranking()
  for (let i = 0; i < 32; i++) {
    const uid = String(10000001 + i)
    await registerPanelRank({ ...event, user_id: 11 + i }, uid)
    panels.set(uid, [panel(210 - i)])
  }
  for (const [setting, size] of [[undefined, 15], [null, 15], ['bad', 15], [50, 30], [30, 30], [20, 20], [10.5, 10], [0, 1]]) {
    config.panel_page_size = setting
    const first = (await command('#zzz星见雅排名')).replies[0].data
    const second = (await command('#zzz星见雅排名2')).replies[0].data
    assert.equal(first.list.length, size)
    assert.equal(first.total, 32)
    assert.equal(first.pages, Math.ceil(32 / size))
    assert.equal(second.list[0].position, size + 1)
    assert.equal(second.list.length, Math.min(32 - size, size))
  }
})

test('只有主人可设置角色排名每页条数，跨群生效且与锅巴同步', async () => {
  const { command, config, registerPanelRank, event, panels, guoba } = await ranking()
  const form = await guoba()
  const owner = { isMaster: true, isPrivate: true, group_id: undefined }
  assert.match((await command('#zzz设置角色排名每页20条')).replies[0], /主人/)
  for (const value of ['', '0', '31', '-2', '1.5', '2e1', '10abc']) {
    assert.match((await command('#zzz设置角色排名每页' + value, owner)).replies[0], /1～30/)
  }
  assert.equal(config.panel_page_size, 15)
  assert.match((await command('#绝区零设置角色排名单页上限30', owner)).replies[0], /30 条/)
  assert.equal(form.getConfigData().rank.panel_page_size, 30)
  assert.match((await command('#zzz设置角色排名每页 1 条', { isMaster: true })).replies[0], /1 条/)
  for (const group_id of [100, 200]) {
    for (const uid of ['10000001', '10000002']) {
      panels.set(uid, [panel(200)])
      await registerPanelRank({ ...event, group_id }, uid)
    }
    const result = (await command('#zzz雅排名2', { group_id })).replies[0].data
    assert.equal(result.pages, 2)
    assert.equal(result.list[0].position, 2)
  }
  assert.equal(config.max_display, 4)
  const failed = await ranking({ failSave: true })
  assert.match((await failed.command('#zzz设置角色排名每页条数20', owner)).replies[0], /失败/)
  assert.equal(failed.config.panel_page_size, 15)
})

test('Guoba changes all groups’ panel pages without changing the activity rank limit', async () => {
  const abyss = Array.from({ length: 20 }, (_, i) => ({
    player: { player: { game_uid: String(10000001 + i) } },
    result: { hadal_ver: 'v2', hadal_info_v2: { begin_time: 0, end_time: 4102444800, brief: { score: i } } }
  }))
  const { registerPanelRank, panels, config, event, command, guoba } = await ranking({ abyss })
  const form = await guoba()
  const field = form.schemas.find(item => item.field === 'rank.panel_page_size')
  assert.equal(field.component, 'InputNumber')
  assert.equal(field.componentProps.min, 1)
  assert.equal(field.componentProps.max, 30)
  assert.equal(field.componentProps.precision, 0)
  assert.equal(form.getConfigData().rank.panel_page_size, 15)
  for (let i = 0; i < 20; i++) {
    const uid = String(10000001 + i)
    panels.set(uid, [panel(210 - i)])
    for (const group_id of [100, 200]) await registerPanelRank({ ...event, group_id }, uid)
  }
  form.setConfigData({ 'rank.panel_page_size': 18 }, { Result: { ok() {} } })
  assert.equal(form.getConfigData().rank.panel_page_size, 18)
  assert.equal(config.max_display, 4)
  for (const group_id of [100, 200]) {
    assert.equal((await command('#zzz雅排名', { group_id })).replies[0].data.list.length, 18)
  }
  assert.equal((await command('#zzz深渊排名')).replies[0].data.scoredData.length, 4)
  config.max_display = 30
  assert.equal((await command('#zzz深渊排名')).replies[0].data.scoredData.length, 15)
  assert.equal((await command('#zzz雅排名2')).replies[0].data.list.length, 2)
})

test('member photos are looked up at query time, once per visible user, with the original adapter ID', async () => {
  const { registerPanelRank, panels, config, event, getPanelRank } = await ranking()
  config.panel_page_size = 3
  const ids = [11, 11, 'user-a', '12']
  for (const [i, user_id] of ids.entries()) {
    const uid = String(10000001 + i)
    await registerPanelRank({ ...event, user_id, playerCard: { avatar: 'stale' } }, uid)
    panels.set(uid, [panel(210 - i)])
  }
  const requested = []
  const group = {
    getMemberMap: async () => new Map([[11, {}], ['user-a', {}], [12, {}]]),
    pickMember(id) {
      requested.push(id)
      return { getAvatarUrl: async () => 'https://avatar.example/' + id }
    }
  }
  const first = await getPanelRank({ ...event, group }, 1091, 1)
  assert.deepEqual(requested, [11, 'user-a'])
  assert.deepEqual(Array.from(first.list, row => row.avatar), [
    'https://avatar.example/11', 'https://avatar.example/11', 'https://avatar.example/user-a'
  ])
  const second = await getPanelRank({ ...event, group }, 1091, 2)
  assert.deepEqual(requested, [11, 'user-a', 12])
  assert.equal(second.list[0].avatar, 'https://avatar.example/12')
})

test('roster queries reuse only the matching group, account and member photo without registering anyone', async () => {
  const { hashes, getRegisteredGameAvatar, event, update, setPanelRankEnabled } = await ranking()
  const uid = '10000001'
  const roles = [{ ...character('雅'), square_icon: 'local-portrait' }]
  const owner = await fixture({ groupId: 100, userId: 11, uid, characters: roles, getRegisteredGameAvatar })
  await owner.panel.getCharPanelList()
  assert.equal(owner.renders[0].data.gameAvatar, 'local-portrait')
  assert.equal(hashes.size, 0)

  await update({ getFinalData: async () => ({ cur_head_icon_url: 'game-avatar' }) })
  await owner.panel.getCharPanelList()
  await owner.panel.proficiency()
  assert.equal(owner.renders[1].data.gameAvatar, 'game-avatar')
  assert.equal(owner.renders[2].data.gameAvatar, 'game-avatar')
  for (const extra of [{ isPrivate: true }, { group_id: 101 }, { user_id: 12 }]) {
    assert.equal(await getRegisteredGameAvatar({ ...event, ...extra }, uid), undefined)
  }
  assert.equal(await getRegisteredGameAvatar(event, '10000002'), undefined)
  await setPanelRankEnabled(100, false)
  assert.equal(await getRegisteredGameAvatar(event, uid), undefined)
  assert.equal(hashes.size, 1)
})

test('missing or failing group photos leave the registered game avatar and local portrait available', async () => {
  const { update, panels, event, getPanelRank, command } = await ranking({
    getSquareAvatar: async id => 'role-' + id
  })
  const calls = []
  const getFinalData = async (type, params) => {
    calls.push([type, params.deviceFp])
    return { cur_head_icon_url: 'https://game.example/head.png' }
  }
  panels.set('10000001', [panel(211)])
  panels.set('10000002', [panel(200)])
  await update({ getFinalData, isPrivate: true })
  await update({ getFinalData, at: 22 })
  await update({ getFinalData, mysFailure: true })
  await command('#zzz关闭角色排名', { isMaster: true })
  await update({ getFinalData })
  assert.equal(calls.length, 0)
  await command('#zzz开启角色排名', { isMaster: true })
  const mys = await update({ getFinalData })
  const enka = await update({ msg: '#zzz更新展柜面板', profileId: 3231491, uid: '10000002', userId: 12 })
  assert.equal(mys.renders[0].data.gameAvatar, 'https://game.example/head.png')
  assert.equal(enka.renders[0].data.gameAvatar, 'role-1491')
  for (const group of [
    undefined, {}, { pickMember: () => null }, { pickMember() { throw Error('unsupported') } },
    { pickMember: () => ({ getAvatarUrl: () => ' ' }) },
    { pickMember: () => ({ getAvatarUrl: async () => { throw Error('offline') } }) }
  ]) {
    const result = await getPanelRank({ ...event, group }, 1091, 1)
    assert.equal(result.portrait, 'role-1091')
    assert.deepEqual(Array.from(result.list, row => [row.avatar, row.gameAvatar]), [
      [null, 'https://game.example/head.png'], [null, 'role-1491']
    ])
  }
  assert.deepEqual(calls, [['zzzIndex', 'fixture-device']])
  await update({ getFinalData: async () => { throw Error('offline') } })
  await update({ msg: '#zzz更新展柜面板', profileId: 3239999, uid: '10000002', userId: 12 })
  const result = await getPanelRank(event, 1091, 1)
  assert.equal(result.total, 2)
  assert.ok(result.list.every(row => !row.gameAvatar))
  assert.equal(result.portrait, 'role-1091')
})

test('unequipped drives keep the numeric score without implying a C grade', async () => {
  const { panels, event, registerPanelRank, getPanelRank } = await ranking()
  await registerPanelRank(event, '10000001')
  const role = { ...panel(0), equip_comment: 'C' }
  panels.set('10000001', [role])
  const row = async () => (await getPanelRank(event, 1091, 1)).list[0]
  assert.equal((await row()).equipped, false)
  assert.equal((await row()).grade, undefined)
  role.equip.push({ score: 0 })
  assert.equal((await row()).grade, 'C')
  assert.equal((await row()).score, 0)
})

test('a sender-only adapter never supplies another player’s image, and hung lookups time out', async () => {
  const { event, update, panels, getPanelRank } = await ranking({
    setTimeout: callback => setTimeout(callback, 5)
  })
  await update({ getFinalData: async () => ({ cur_head_icon_url: 'game-11' }) })
  await update({ uid: '10000002', userId: 12, getFinalData: () => new Promise(() => {}) })
  panels.set('10000001', [panel(211)])
  panels.set('10000002', [panel(200)])
  const member = { getAvatarUrl: () => 'member-11' }
  const senderOnly = await getPanelRank({ ...event, member, bot: { avatar: 'bot' } }, 1091, 1)
  assert.deepEqual(Array.from(senderOnly.list, row => row.avatar), ['member-11', null])
  const group = { pickMember: () => ({ getAvatarUrl: () => new Promise(() => {}) }) }
  const hung = await getPanelRank({ ...event, group }, 1091, 1)
  assert.deepEqual(Array.from(hung.list, row => [row.avatar, row.gameAvatar]), [[null, 'game-11'], [null, null]])
})

function activityRow(index, result, user = index + 11) {
  return {
    user, result,
    player: { player: { game_uid: String(10000001 + index), nickname: '绳匠' + index }, avatar: '' }
  }
}

const battleDate = (day = 1, year = 2025) => ({ year, month: 1, day, hour: 12, minute: 0, second: 0 })
const period = { start_time: battleDate(1, 2020), end_time: battleDate(1, 2099) }
const ids = data => Array.from(data.scoredData, row => row.player.game_uid)

test('activity ranks honor group visibility, handle unavailable member lists and locate me beyond the cutoff', async () => {
  const tower = [5, 8, 10, 13].map((floor, i) => activityRow(i, { climbing_tower_s1: { climbing_tower_layer: floor } }))
  const { command, config, switches } = await ranking({ tower })
  config.max_display = 2
  switches.set('ZZZ:RANK:CLIMBING_TOWER_S1:100:10000004', 0)
  for (const group of [{ getMemberMap: async () => new Map() }, { getMemberMap: async () => { throw Error('offline') } }]) {
    const { data } = (await command('#zzz爬塔S1排名', { group })).replies[0]
    assert.deepEqual(ids(data), ['10000003', '10000002'])
    assert.equal(data.total, 3)
    assert.equal(data.mine, 3)
    assert.ok(!data.scoredData.some(row => row.isMe))
    assert.equal(switches.get('ZZZ:RANK:CLIMBING_TOWER_S1:100:10000004'), 0)
  }
  assert.match((await command('#zzz爬塔S1排名', { group_id: 200 })).replies[0], /没有爬塔S1排名/)
  const group = { getMemberMap: async () => new Map([[11, {}], [12, {}], [14, {}]]) }
  const { data } = (await command('#zzz爬塔S1排名', { group })).replies[0]
  assert.deepEqual(ids(data), ['10000002', '10000001'])
  assert.equal(data.scoredData[1].isMe, true)
  assert.equal(data.mine, 2)
  assert.ok(!switches.has('ZZZ:RANK:CLIMBING_TOWER_S1:100:10000003'))
})

test('启幕按当期第四幕总分和最后一关达成时间排名，显示两队且遵循群内隐藏和个人排名', async () => {
  const now = Math.floor(Date.now() / 1000)
  const row = (i, data, updated = now) => ({
    ...activityRow(i, {
      ...period, season_id: 301, total_score: 100000, has_detail_record: true,
      record_list: [{
        room_name: '强攻', score: 50000, score_rarity: 'S+', challenge_time: battleDate(1),
        team1: [{ id: 1091, rank: 6 }], team2: [{ id: 1011, rank: 0 }]
      }, { challenge_time: battleDate(i === 0 ? 6 : 4) }], ...data
    }),
    updateTime: updated
  })
  const curtain = [
    row(0, { end_time: null, end_ts_over_42_days: true }),
    row(1, { end_time: null, refresh_time: 3600 }),
    row(2, { total_score: 100001 }),
    row(3, { end_time: battleDate(1, 2021) }),
    row(4, { season_id: 300, start_time: battleDate(1, 2019) }),
    row(5, { has_detail_record: false }),
    row(6, { total_score: 0 }),
    row(7, { season_id: 300, end_time: null, end_ts_over_42_days: true }, now - 43 * 86400),
    row(8, { start_time: battleDate(1, 2098) })
  ]
  const { command, activity } = await ranking({ curtain, getSquareAvatar: async id => 'icon' + id })
  const { data } = (await command('#zzz启幕排名')).replies[0]
  assert.deepEqual(ids(data), ['10000003', '10000002', '10000001'])
  assert.equal(data.mine, 3)
  const stage = data.scoredData[0].teams[0]
  assert.equal(stage.members[0].rank, 6)
  assert.equal(stage.reserve[0].icon, 'icon1011')
  const mine = (await command('#zzz我的排名')).replies[0].data.activities
  assert.equal(mine[0].name, '启幕编演')
  assert.equal(mine[0].position, 3)
  await command('#zzz隐藏启幕排名')
  const hidden = await activity('voidFrontBattlePeriod', '启幕', curtain[0].result)
  assert.equal(hidden.renders[0].data.userRankAllowed, false)
  assert.equal((await command('#zzz编演排名')).replies[0].data.total, 2)
  assert.equal((await command('#zzz我的排名')).replies[0].data.activities.length, 0)
  await command('#zzz显示启幕编演排名')
  assert.equal((await command('#zzz启幕编演排名')).replies[0].data.total, 3)
  assert.match((await command('#zzz启幕排名', { group_id: 200 })).replies[0], /暂无本期/)
  curtain[0].updateTime -= 43 * 86400
  assert.equal((await command('#zzz启幕排名')).replies[0].data.total, 3)
  const old = await ranking({ curtain: [curtain[0]] })
  assert.match((await old.command('#zzz启幕排名')).replies[0], /暂无本期/)
})

test('Shiyu compares score, rating and actual challenge dates, reusing visible portraits once', async () => {
  const photos = []
  const abyss = [4, 2, 1, 3].map((day, i) => activityRow(i, {
    hadal_ver: 'v2', icon: 'fallback',
    hadal_info_v2: {
      begin_time: '0', end_time: '4102444800', brief: { score: i === 3 ? 150000 : 130000, rating: i === 2 ? 'S' : 'S+' },
      fitfh_layer_detail: { layer_challenge_info_list: [{
        challenge_time: battleDate(day), score: 50000, rating: 'S',
        avatar_list: [{ id: i === 2 ? 1111 : 1091, rank: 0, role_square_url: 'remote' }],
        buddy: { id: 54001, bangboo_rectangle_url: 'pet' }
      }] }
    }
  }, 11))
  const { command, config } = await ranking({
    abyss,
    getSquareAvatar: async id => { photos.push(id); return 'cached' },
    getSquareBangboo: async id => { photos.push(id); throw Error('offline') }
  })
  config.max_display = 3
  const group = {
    getMemberMap: async () => new Map([[11, {}]]),
    pickMember: id => { photos.push(id); return { getAvatarUrl: () => 'group' } }
  }
  const { data } = (await command('#zzz深渊排名', { group })).replies[0]
  assert.deepEqual(ids(data), ['10000004', '10000002', '10000001'])
  assert.equal(data.mine, 1)
  assert.equal(data.total, 4)
  assert.deepEqual(photos.sort(), [11, 1091, 54001].sort())
  const first = data.scoredData[0]
  assert.equal(first.avatar, 'group')
  assert.equal(first.gameAvatar, 'fallback')
  assert.equal(first.metrics[0].rating.icon, 'SP')
  assert.equal(first.metrics[0].rating.backup, 'SP2')
  assert.equal(first.teams[0].rating.icon, 'S')
  assert.equal(first.metrics.at(-1).full, true)
  assert.equal(first.teams[0].full, true)
  assert.equal(data.scoredData[1].metrics.at(-1).full, false)
  assert.equal(first.teams[0].members[0].icon, 'cached')
  assert.equal(first.teams[0].pet.icon, 'pet')
})

test('式舆各关与总评优先使用蓝色 SP，同分按实际评级和达成时间排序', async () => {
  const grades = ['B', 'A', 'S', 'S+', 'SS', 'SS＋', 'SSS', 'SSS+', 'SSS_PLUS_CROWN', 'SP2', 'S_PLUS', '新评级', '']
  const abyss = grades.map((rating, i) => activityRow(i, {
    hadal_ver: 'v2',
    hadal_info_v2: {
      begin_time: '0', end_time: '4102444800', brief: { score: 130000, rating },
      fitfh_layer_detail: { layer_challenge_info_list: [{ score: 45000, rating, challenge_time: battleDate(i + 1) }] }
    }
  }))
  const { command, config } = await ranking({ abyss })
  config.max_display = 15
  const { data } = (await command('#zzz深渊排名')).replies[0]
  const rows = Array.from(data.scoredData)
  const icons = ['SSSP', 'SSSP2', 'SSS', 'SSP', 'SS', 'SP', 'SP', 'SP', 'S', 'A', 'B', undefined, undefined]
  assert.deepEqual(rows.map(row => row.metrics[0].rating.icon), icons)
  assert.deepEqual(rows.map(row => row.teams[0].rating?.icon), icons)
  assert.deepEqual(ids(data).slice(5, 8), ['10000004', '10000010', '10000011'])
  assert.equal(rows[1].teams[0].rating.backup, 'SSSP')
  assert.equal(rows[5].teams[0].rating.backup, 'SP2')
  assert.equal(rows.at(-2).metrics[0].rating.text, '新评级')
  assert.equal(rows.at(-1).metrics[0].rating.text, '—')
})

test('Deadly Assault prioritizes stars while its hard mode totals all hard stages', async () => {
  const deadly = [8, 9].map((stars, i) => activityRow(i, {
    ...period, has_data: true, has_hard: true, total_score: i ? 150000 : 165000, total_star: stars,
    list: [{ score: 50000, challenge_time: battleDate(1) }],
    hard_list: [{ score: 30000 }, { score: i ? 10000 : 20000 }]
  }))
  const { command } = await ranking({ deadly })
  const normal = (await command('#zzz危局排名')).replies[0].data
  assert.equal(normal.header.tag, '试炼')
  assert.deepEqual(ids(normal), ['10000002', '10000001'])
  assert.deepEqual(Array.from(normal.scoredData[0].metrics, m => m.value), [150000, 9])
  const hard = (await command('#zzz绝境排名')).replies[0].data
  assert.deepEqual(ids(hard), ['10000001', '10000002'])
  assert.equal(hard.scoredData[0].metrics[0].value, 50000)
  assert.equal(hard.scoredData[0].teams.length, 2)
})

test('full-score cards distinguish stage caps, totals and missing limits in both Deadly modes', async () => {
  const deadly = [[65000, 65000, 65000], [65000, 50000, 0]].map((scores, i) => activityRow(i, {
    ...period, has_data: true, has_hard: true, total_star: i ? 6 : 9,
    room_max_score: 0, total_max_score: 0, total_score: scores.reduce((a, b) => a + b),
    list: scores.map(score => ({ score })), hard_list: [{ score: scores[1] }]
  }))
  const { command } = await ranking({ deadly })
  const normal = (await command('#zzz危局排名')).replies[0].data.scoredData
  assert.deepEqual(Array.from(normal, row => row.metrics[0].full), [true, false])
  assert.deepEqual(Array.from(normal[1].teams, team => team.full), [true, false, false])
  const hard = (await command('#zzz绝境排名')).replies[0].data.scoredData
  assert.deepEqual(Array.from(hard, row => row.metrics[0].full), [true, false])
})

test('Holo Boss shows elapsed time and clean wins in the same order used to break ties', async () => {
  const holoBoss = [30, 25, 25, 10].map((second, i) => activityRow(i, {
    ...period, unlock: true,
    list: [{ star: i === 3 ? 3 : 4, challenge_time: { minute: 1, second }, boss: { medal: { is_no_injured: i === 2 } } }]
  }))
  const { command } = await ranking({ holoBoss })
  const { data } = (await command('#zzz拟境排名')).replies[0]
  assert.deepEqual(ids(data), ['10000003', '10000002', '10000001', '10000004'])
  assert.deepEqual(Array.from(data.scoredData[0].metrics, m => m.value), [1, '01:25', 4])
  assert.equal(data.scoredData[0].teams[0].clean, true)
})

test('拟境详情、群榜和刷新最佳战绩共用时分秒、无伤与同分判定', async () => {
  const result = (hour, minute, clean) => ({
    ...period, unlock: true, list: [
      { star: 4, challenge_time: { hour, minute, second: 55 }, boss: { medal: { is_no_injured: clean } } },
      { star: 3, challenge_time: { second: 8 } }
    ]
  })
  const previousHolo = { result: result(0, 3, false) }
  const record = result(1, 0, true)
  const holoBoss = [record, previousHolo.result, previousHolo.result].map((row, i) => ({
    ...activityRow(i, row), updateTime: 100 - i
  }))
  const { command, activity } = await ranking({ previousHolo, holoBoss })
  const view = data => activity('holoBoss', '拟境', data)
  const { renders, saves } = await view(record)
  assert.deepEqual(saves, [])
  const { report } = renders[0].data
  assert.equal(report.value, '61:03')
  assert.equal(report.stages[0].value, '60:55')
  const { data } = (await command('#zzz拟境排名')).replies[0]
  assert.deepEqual(ids(data), ['10000003', '10000002', '10000001'])
  assert.deepEqual(Array.from(data.scoredData[2].metrics, m => m.value), [1, report.value, 7])
  assert.equal(data.scoredData[2].teams[0].value, report.stages[0].value)
  assert.deepEqual((await view(previousHolo.result)).saves, [])
  assert.deepEqual((await view(result(0, 3, true))).saves, ['10000001'])
  assert.deepEqual((await view(result(0, 2, false))).saves, ['10000001'])
  assert.deepEqual((await view({ ...record, start_time: battleDate(1, 2021) })).saves, ['10000001'])
})

test('void front accepts the explicit long season sentinel, rejects expired or incomplete results', async () => {
  const voidFrontBattle = [0, 0, 100, 4102444800, 4102444800].map((end_ts, i) => activityRow(i, {
    void_front_battle_abstract_info_brief: {
      has_ending_record: i !== 4, end_ts, end_ts_over_42_days: i !== 1, total_score: 481000, max_score: 481000
    },
    boss_challenge_record: { boss_info: { name: '首领' }, main_challenge_record: { challenge_time: battleDate(i + 1), score: 182000, star: 'S+' } },
    main_challenge_record_list: [{ name: 'STAGE 02', score: 149500 }, { name: 'STAGE 01', score: 149500 }]
  }))
  const { command } = await ranking({ voidFrontBattle })
  const { data } = (await command('#zzz临界排名')).replies[0]
  assert.deepEqual(ids(data), ['10000001', '10000004'])
  assert.equal(data.scoredData[0].metrics[0].full, true)
  assert.equal(data.scoredData[0].teams.length, 3)
  assert.equal(data.scoredData[0].teams[0].rating.icon, 'SP2')
  assert.equal(data.scoredData[0].teams[0].rating.backup, 'SP')
  assert.match((await command('#zzz临界排名', { group_id: 200 })).replies[0], /临界推演.*%临界/)
})

test('临界只选已开始的最新赛季，长赛季旧快照不能压过本期战绩', async () => {
  const row = (i, brief) => activityRow(i, {
    void_front_battle_abstract_info_brief: {
      has_ending_record: true, end_ts: 0, end_ts_over_42_days: true, total_score: 481000 - i, ...brief
    }
  })
  const current = { void_front_id: 3, start_time: battleDate(1, 2024) }
  const voidFrontBattle = [
    row(0, { void_front_id: 900, total_score: 663000, start_time: battleDate(1, 2023) }),
    row(1, { ...current, end_time: battleDate(1, 2099) }),
    row(2, { void_front_id: 3 }),
    row(3, { start_time: current.start_time }),
    row(4, { void_front_id: 900 }),
    row(5, { void_front_id: 4, start_time: battleDate(1, 2098), end_ts: 4102444800 }),
    row(6, { end_time: battleDate(1, 2023) }),
    row(7, {})
  ]
  voidFrontBattle[7].result.main_challenge_record_list = [{ challenge_time: battleDate(1, 2022) }]
  const { command } = await ranking({ voidFrontBattle })
  const { data } = (await command('#zzz临界排名')).replies[0]
  assert.deepEqual(ids(data), ['10000002', '10000003', '10000004'])
  assert.equal((await command('#zzz我的排名')).replies[0].data.activities.length, 0)
})

test('临界无开始日期时优先采信明确的结束时间，保留同赛季旧档', async () => {
  const voidFrontBattle = [[11, 0], [3, 0], [3, 4102444800]].map(([void_front_id, end_ts], i) => activityRow(i, {
    void_front_battle_abstract_info_brief: {
      void_front_id, end_ts, end_ts_over_42_days: !end_ts, has_ending_record: true, total_score: 481000 - i
    }
  }))
  const { command } = await ranking({ voidFrontBattle })
  assert.deepEqual(ids((await command('#zzz临界排名')).replies[0].data), ['10000002', '10000003'])
  voidFrontBattle.shift()
  voidFrontBattle[1].result.void_front_battle_abstract_info_brief.end_ts = 100
  assert.match((await command('#zzz临界排名')).replies[0], /没有临界推演排名/)
})

test('the four tower seasons keep their own ranking keys, metrics and visibility settings', async () => {
  const tower = [0, 1].map(i => activityRow(i, {
    climbing_tower_s1: { climbing_tower_layer: 120 - i },
    climbing_tower_s2: { climbing_tower_layer: 110, floor_mvp_num: 12 + i },
    climbing_tower_s3: { layer_info: { total_score: 93000 - i, climbing_tower_layer: 100 + i }, mvp_info: { floor_mvp_num: 15 } },
    climbing_tower_s4: { layer_info: { total_score: 80000, climbing_tower_layer: 101 }, mvp_info: { floor_mvp_num: 30 + i } }
  }))
  const { command } = await ranking({ tower })
  for (const [index, values] of [[120], [13, 110], [15, 100, 93000], [31, 101, 80000]].entries()) {
    const { data } = (await command('#zzz爬塔S' + (index + 1) + '排名')).replies[0]
    assert.equal(data.header.tag, 'S' + (index + 1))
    assert.deepEqual(Array.from(data.scoredData[0].metrics, m => m.value), values)
  }
  await command('#zzz隐藏爬塔S4排名')
  assert.equal((await command('#zzz爬塔S4排名')).replies[0].data.total, 1)
  await command('#zzz显示爬塔S4排名')
  assert.equal((await command('#zzz爬塔S4排名')).replies[0].data.total, 2)
  await command('#zzz取消显示爬塔 S4排名')
  assert.equal((await command('#zzz爬塔S4排名')).replies[0].data.total, 1)
  assert.equal((await command('#zzz爬塔S3排名')).replies[0].data.total, 2)
})

test('隐藏后再次查战绩仍保持隐藏，不能替其他成员修改', async () => {
  const { command, activity } = await ranking()
  await command('#zzz隐藏深渊排名')
  const query = () => activity('abyss', '深渊', { hadal_ver: 'v2', hadal_info_v2: { first_layer_detail: {} } })
  assert.match((await command('#zzz显示深渊排名', { at: 22 })).replies[0], /自己/)
  assert.equal((await query()).renders[0].data.userRankAllowed, false)
  await command('#zzz显示深渊排名')
  assert.equal((await query()).renders[0].data.userRankAllowed, true)
})

test('活动榜接受国服和四种国际服 UID，过滤异常记录', async () => {
  const { activityRank } = await ranking()
  const uids = ['10000001', '1000000001', '1300000001', '1500000001', '1700000001']
  for (const uid of [...uids, 'abcd', '9900000001', '123']) await activityRank.addUserToGroupRank('ABYSS', uid, 100)
  assert.deepEqual(Array.from(await activityRank.getUsersInGroupRank('ABYSS', 100)), uids)
})

test('清榜只移除指定群指定榜单，个人隐藏状态不会被重新登记覆盖', async () => {
  const { command, panels, update, resetPanelRank, activityRank: r } = await ranking()
  panels.set('10000001', [panel(200)])
  await update()
  await command('#zzz隐藏角色排名')
  await update()
  const query = async () => (await command('#zzz雅排名')).replies[0]
  assert.match(await query(), /暂无/)
  await resetPanelRank(100)
  await command('#zzz显示角色排名')
  assert.match(await query(), /暂无/)
  await update()
  assert.equal((await query()).data.total, 1)
  for (const group of [100, 200]) await r.addUserToGroupRank('ABYSS', '10000001', group)
  await command('#zzz隐藏深渊排名')
  await r.removeGroupRank('ABYSS', 100)
  assert.equal((await r.getUsersInGroupRank('ABYSS', 100)).length, 0)
  assert.equal((await r.getUsersInGroupRank('ABYSS', 200)).length, 1)
  await r.addUserToGroupRank('ABYSS', '10000001', 100)
  assert.equal(await r.isUserRankAllowed('ABYSS', '10000001', 100), 0)
})

test('展柜或米游社保存失败不参榜、不计冷却、不给成功图片', async () => {
  const { update, hashes } = await ranking()
  for (const hasCk of [false, true]) {
    const { renders, writes, sent } = await update({ hasCk, saveFailure: true })
    assert.equal(renders.length, 0)
    assert.equal(writes.length, 0)
    assert.match(sent.at(-1), /失败/)
    assert.equal(hashes.size, 0)
  }
})

test('翻页复用计算，单 UID 更新、隐藏和手动清缓存即时生效', async () => {
  const versions = { '10000001': 1, '10000002': 1 }
  const { config, reads, panels, event, registerPanelRank, getPanelRank, clearRankCache, command } =
    await ranking({ panelRevision: uid => versions[uid] })
  config.panel_page_size = 1
  for (const uid of Object.keys(versions)) {
    panels.set(uid, [panel(200)])
    await registerPanelRank(event, uid)
  }
  await getPanelRank(event, 1091, 1)
  await getPanelRank(event, 1091, 2)
  assert.equal(reads.length, 2)
  versions['10000002']++
  panels.set('10000002', [panel(280)])
  assert.equal((await getPanelRank(event, 1091, 1)).list[0].score, 280)
  assert.equal(reads.length, 3)
  await command('#zzz隐藏角色排名')
  assert.equal((await getPanelRank(event, 1091, 1)).total, 1)
  clearRankCache()
  await getPanelRank(event, 1091, 1)
  assert.equal(reads.length, 4)
})

test('我的排名复用完整群榜顺序，隐藏、跨群、离群和开关独立生效', async () => {
  const tower = [5, 9, 2].map((floor, i) => activityRow(i, { climbing_tower_s1: { climbing_tower_layer: floor } }))
  const { config, command, panels, event, registerPanelRank, reads, setPanelRankEnabled } = await ranking({ tower })
  config.max_display = config.panel_page_size = 1
  for (let i = 0; i < 3; i++) {
    const uid = String(10000001 + i)
    panels.set(uid, [panel(220 + i), { ...panel(198 - i), id: 1011 }])
    await registerPanelRank({ ...event, user_id: 11 + i }, uid)
  }
  const mine = async extra => (await command('#zzz我的排名', extra)).replies[0]?.data
  const data = await mine()
  assert.equal(reads.length, 3)
  assert.equal(data.activities.length, 1)
  assert.equal(data.activities[0].position, 2)
  assert.equal(data.activities[0].total, 3)
  assert.deepEqual(Array.from(data.panels, p => p.position), [1, 3])
  assert.equal((await mine({ group_id: 200 })).panels.length, 0)
  const group = { getMemberMap: async () => new Map([[11, {}], [12, {}]]) }
  assert.equal((await mine({ group })).panels[1].position, 2)
  await command('#zzz隐藏角色排名')
  assert.equal((await mine()).panels.length, 0)
  await command('#zzz隐藏爬塔S1排名')
  assert.equal((await mine()).activities.length, 0)
  config.allow_group = false
  await setPanelRankEnabled(100, false)
  assert.equal(await mine(), undefined)
  config.enable = false
  assert.equal((await command('#zzz我的排名')).replies.length, 0)
})

test('活动榜同一 UID 归属不随查询者变化，重新登记后优先采用最新绑定', async () => {
  const { activityRank, switches } = await ranking()
  const uid = '10000001'
  await activityRank.addUserToGroupRank('ABYSS', uid, 100)
  for (const qq of [22, 11]) switches.set('ZZZ:RANK:UID2QQS:100:' + uid + ':' + qq, 1)
  const owner = async user_id => (await activityRank.activityRecords({ user_id }, 'ABYSS', 100, () => [])).owners.get(uid)
  assert.equal(String(await owner(22)), '11')
  assert.equal(String(await owner(11)), '11')
  await activityRank.setUidAndQQ(100, uid, 22)
  assert.equal(String(await owner(11)), '22')
})

test('更新摘要独立比较盘分与同技能期望，首次收录不参加提升榜', async () => {
  const { refreshHighlights } = await ranking()
  const before = [panel(200, [main(30)]), { ...panel(220, [main(50)]), id: 2 }]
  const after = [
    { ...panel(210, [main(40)]), name_mi18n: '雅' },
    { ...panel(221, [main(80)]), id: 2, name_mi18n: '乙' },
    { ...panel(280, [main(100)]), id: 3, name_mi18n: '丙' }
  ]
  const result = await refreshHighlights(before, after)
  assert.equal(result.score.name, '雅')
  assert.equal(result.damage.gain, 30)
  assert.deepEqual([...result.added], ['丙'])
})

test('我的排名每次汇总只扫描一次活动榜，面板未变时跳过整份文件读取', async () => {
  let stamp = 'rev1'
  const { command, event, registerPanelRank, rankQueries, panels, reads } = await ranking({ panelRevision: () => stamp })
  panels.set('10000001', [panel(220)])
  await registerPanelRank(event, '10000001')
  for (let i = 0; i < 2; i++) {
    rankQueries.length = 0
    await command('#zzz我的排名')
    assert.equal(rankQueries.filter(q => q.includes('*')).length, 1)
  }
  assert.equal(reads.length, 1)
  stamp = 'rev2'
  await command('#zzz我的排名')
  assert.equal(reads.length, 2)
})
