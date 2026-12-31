import assert from 'node:assert/strict'
import { test } from 'node:test'
import { character, fixture, image } from './helpers/panel-fixture.mjs'

test('the roster uses full portraits and loads weapons only for training', async () => {
  const roles = [
    { name: '安比', rarity: 'A', rank: 4, score: 200, weapon: 'A', discs: ['SS', 'SSS'] },
    { name: '雅', rarity: 'S', rank: 5, score: 800, weapon: 'S', discs: ['ACE', 'MAX'] },
    { name: '妮可', rarity: 'A', rank: 6, score: 300, discs: [] }
  ]
  const assets = []
  const characters = roles.map(({ name, rarity, rank, score, weapon, discs }) => ({
    ...character(name),
    rarity,
    rank,
    proficiency_score: score,
    equip: discs.map(comment => ({ comment })),
    async get_basic_assets() { assets.push(name) },
    weapon: weapon && {
      rarity: weapon,
      async get_assets() { assets.push(name + '音擎') }
    }
  }))
  const { panel, sent, renders } = await fixture({ characters, buttons: false, hasCk: true })
  await panel.getCharPanelList()
  assert.deepEqual(assets, ['安比', '雅', '妮可'])
  assets.length = 0
  await panel.proficiency()
  assert.deepEqual(sent, [image, image])
  assert.deepEqual(assets.sort(), ['安比', '安比音擎', '雅', '雅音擎', '妮可'].sort())
  assert.deepEqual(renders.map(render => render.path), ['panel/list.html', 'proficiency/index.html'])
  const { list, general } = renders[1].data
  assert.deepEqual(list.map(item => item.name_mi18n), ['雅', '妮可', '安比'])
  assert.deepEqual({ ...general }, { total: 3, SCount: 1, SWeaponRate: 50, SSSCount: 3, highRank: 2 })
})

test('training handles a roster with no weapons and a missing local panel', async () => {
  const unarmed = await fixture({ characters: [character('安比')] })
  await unarmed.panel.proficiency()
  assert.equal(unarmed.renders[0].data.general.SWeaponRate, 0)

  const empty = await fixture({ characters: [] })
  await empty.panel.proficiency()
  assert.equal(empty.renders.length, 0)
  assert.match(empty.sent[0], /未找到面板数据.*%更新面板/)
})

test('冷启动并行准备素材时最多四个角色在途，保留原始顺序', async () => {
  const { rosterAssets } = await import('../dist/lib/rosterAssets.js')
  let busy = 0, peak = 0
  const ids = Array.from({ length: 13 }, (_, i) => i)
  const items = ids.map(id => ({
    id,
    async get_basic_assets() {
      peak = Math.max(peak, ++busy)
      await new Promise(resolve => setImmediate(resolve))
      busy--
      this.done = true
    }
  }))
  await rosterAssets(items)
  assert.equal(peak, 4)
  assert.deepEqual(items.filter(item => item.done).map(item => item.id), ids)
})
