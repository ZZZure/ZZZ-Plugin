import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { loadSource } from './helpers/isolated-source.mjs'
import YAML from 'yaml'
import guides from '../dist/lib/guides.js'
import { gachaInterval } from '../dist/lib/gacha/cooldown.js'

test('活动榜群名单开关保留旧别名并提示实际作用范围，普通用户无法修改', async () => {
  const writes = []
  const { switchGroupRank, groupRankPattern } = loadSource(vm.createContext({}), 'apps/manage/rank.ts', {
    '../../lib/rank.js': { setGroupRankAllowed: value => writes.push(value) },
    '../../lib/panelRank.js': {}, '../../lib/common.js': { getRecallMsg: () => 0 }
  })
  const send = async (msg, isMaster = true) => {
    let text
    await switchGroupRank({ msg, isMaster, reply: value => { text = value } })
    return text
  }
  assert.match(await send('#zzz关闭群活动排名', false), /仅限主人/)
  assert.match(await send('#zzz关闭群活动排名'), /所有活动榜.*仅白名单群/)
  assert.match(await send('#zzz开启群深渊排名'), /黑名单以外/)
  assert.doesNotMatch('#zzz关闭全局排名', groupRankPattern)
  assert.doesNotMatch('#zzz关闭群排名', groupRankPattern)
  assert.deepEqual(writes, [false, true])
})

async function fixture() {
  const config = {}
  for (const file of ['config', 'rank', 'panel', 'gacha', 'guide', 'remind']) {
    config[file] = YAML.parse(readFileSync(new URL('../defSet/' + file + '.yaml', import.meta.url), 'utf8'))
  }
  config.config.url = 'private-url'
  config.gacha.white_list = [876543210]
  config.rank.black_list = [876543210]
  let panelReads = 0
  const deps = {
    'common': { getRecallMsg: () => config.config.recallMsg, MAX_RECALL_MSG: 120 },
    'settings': { default: { getConfig: key => config[key] } },
    'plugin': { ZZZPlugin: { widePageScale: 0.75, renderSettings: () => ({ precision: 150, quality: 93 }) } },
    'rank': { isRankEnabled: rank => rank.enable, isGroupRankAllowed() { return !config.rank.black_list.includes(this.e.group_id) } },
    'panelRank': { panelRankEnabled: async () => { panelReads++; return true }, panelRankPageSize: rank => rank.panel_page_size },
    'activityRank': { activityRankLimit: max => max },
    'gacha': { gachaLinkAllowed: (gacha, id) => gacha.white_list.includes(id) },
    'cooldown': { gachaInterval },
    'guides': { default: guides }
  }
  const context = vm.createContext({})
  const source = readFileSync(new URL('../dist/apps/manage/config.js', import.meta.url), 'utf8')
  const mod = new vm.SourceTextModule(source, { context })
  await mod.link(key => {
    const values = deps[key.split('/').at(-1).replace('.js', '')]
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [name, value] of Object.entries(values)) this.setExport(name, value)
    }, { context })
  })
  await mod.evaluate()
  const send = (extra = {}) => mod.namespace.showSettings.call({
    e: { isMaster: true, group_id: 876543210, reply: message => message, ...extra },
    render(path, data) {
      assert.equal(path, 'help/settings.html')
      return JSON.parse(JSON.stringify(data))
    }
  })
  return { config, send, reads: () => panelReads }
}

test('只有主人可查看配置，私聊不读取群开关，不展示群名单和自定义地址', async () => {
  const f = await fixture()
  assert.match(await f.send({ isMaster: false }), /仅限机器人主人/)
  const page = await f.send({ isPrivate: true })
  assert.deepEqual(page.access, [])
  assert.equal(f.reads(), 0)
  assert.doesNotMatch(JSON.stringify(page), /876543210|private-url/)
})

test('插件设置根据当前群和总开关显示权限，零值和开关指令随配置刷新', async () => {
  const f = await fixture()
  const first = await f.send()
  assert.deepEqual(first.access.map(item => item.enabled), [true, false, true])
  assert.equal(first.access[0].hint, '%关闭角色排名')
  f.config.rank.enable = false
  f.config.config.recallMsg = 0
  f.config.gacha.sync_details = false
  f.config.gacha.interval = 0
  f.config.guide.default_guide = 0
  const next = await f.send()
  assert.deepEqual(next.access.map(item => item.text), ['全局停用', '全局停用', '允许'])
  assert.equal(f.reads(), 1)
  const rows = Object.fromEntries(next.sections.flatMap(section => section.items.map(row => [row.name, row])))
  assert.equal(rows['提示消息撤回'].text, '不撤回')
  assert.equal(rows['渲染精度'].text, '150%')
  assert.equal(rows['国服明细补充'].hint, '%开启抽卡明细补充')
  assert.equal(rows['抽卡刷新间隔'].text, '不限制')
  assert.equal(rows['抽卡刷新间隔'].hint, '%刷新抽卡间隔300')
  assert.equal(rows['默认攻略'].text, '攻略合集')
})
