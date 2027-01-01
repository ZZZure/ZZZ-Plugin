import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import template from 'art-template'
import { getMapData } from '../dist/utils/file.js'
import { battleRating } from '../dist/lib/battleRating.js'
import { bannerTimeline, mergeBanners, versionOf } from '../dist/lib/poolHistory.js'
import { trend } from '../dist/lib/panelHistory.js'
import { monthlyGacha } from '../dist/lib/gacha/monthly.js'

const resource = file => fileURLToPath(new URL('../resources/' + file, import.meta.url))
const sys = {
  resourcesPath: '', currentPath: '', scale: '', createdby: '',
  templatePath: resource('card'), playerAvatar: resource('common/layout/avatar.html'),
  fullScore: resource('common/layout/full-score.html'), battleRating: resource('common/layout/rating.html')
}
const render = (file, data) => template(resource(file + '.html'), {
  sys, defaultLayout: resource('common/layout/index.html'), ...data
})

test('已收录主题色和皮肤值可解析，新增代理人缺色给出明确提示', t => {
  const roster = getMapData('PartnerId2Data')
  const colors = getMapData('PanelColors')
  for (const [id, skins] of Object.entries(colors)) {
    assert.ok(roster[id], id)
    assert.ok(skins[0], '缺少原皮主题色 ' + id)
    for (const [skin, color] of Object.entries(skins)) {
      assert.match(skin, /^\d+$/)
      assert.match(color, /^#[\da-f]{6}$/i, id + '/' + skin)
    }
  }
  const missing = Object.entries(roster).filter(([id]) => !colors[id] && !['2011', '2021'].includes(id))
  if (missing.length) t.diagnostic('未收录原皮色，使用实时配色或默认色：' + missing.map(([, r]) => r.name).join('、'))
})

test('卡片与战绩共用满分、评级组件，缺图可回退文本', () => {
  const png = file => assert.equal(readFileSync(resource('common/images/' + file + '.png')).readUInt32BE(), 0x89504e47, file)
  for (const score of [50000, 65000, 149500, 150000, 182000, 195000, 481000, 663000]) png('max_score/' + score)
  for (const code of ['S', 'A', 'B', 'SP', 'SP2', 'SS', 'SSP', 'SSS', 'SSSP', 'SSSP2']) png('rating/' + code)
  const html = render('card/index', {
    player: { nickname: '<name>' }, card: {
      stats: {}, avatar_list: [], buddy_list: [],
      overview: [{ value: 150000, full: true, rating: battleRating('S+') }, { value: 49999, full: false }]
    }
  })
  assert.match(html, /max_score\/150000\.png/)
  assert.doesNotMatch(html, /49999\.png|<name>/)
  assert.match(html, /rating\/SP\.png/)
  assert.match(html, /data-backup="SP2"/)
  const low = template(sys.battleRating, { sys, rating: battleRating('C') })
  assert.doesNotMatch(low, /<img/)
  assert.match(low, /<em>C<\/em>/)
  assert.ok(battleRating('B').order > battleRating('C').order)
  assert.match(template(sys.fullScore, { sys, score: 99999, fallback: true }), /full-fallback">99999/)
})

test('完整卡池时间轴覆盖全部收录版本和双列数据', () => {
  const data = mergeBanners(getMapData('PoolHistory'), [], [])
  const versions = new Set(data.map(versionOf))
  const rows = bannerTimeline(data, data.at(-1).from)
  const html = render('pool/timeline', { rows, versions: versions.size })
  assert.equal(rows.flatMap(row => row.lines.flat()).length, data.length)
  assert.equal(html.match(/<article /g).length, rows.length)
  for (const version of versions) {
    const pools = data.filter(p => versionOf(p) === version)
    assert.ok(pools.some(p => p.kind === '独家频段') && pools.some(p => p.kind === '音擎频段'), version)
    assert.ok(html.includes('V' + version))
  }
})

test('成长记录与部分抽卡数据按真实模板渲染，缺伤害和缺逐抽明细均可读', () => {
  const left = { score: '220.45', rank: 2, level: 60, time: '当前' }
  const rows = [{ ...left, score: '210.30', index: 1, locked: true }]
  const growth = render('panel/history', {
    left, rows, charts: [trend([left, ...rows], false)], growth: true, name: '雅', locked: 1, limit: 10
  })
  assert.match(growth, /<circle /)
  assert.doesNotMatch(growth, /NaN|undefined/)
  const item = { time: '2026-02-03 12:00:00', name: '雅', item_id: '1091' }
  const data = monthlyGacha(null, { 独家频段: { count: 88, pity: 0, hits: [{ item, sort: 88, count: 88, up: true }] } }, '2026')
  const monthly = render('gachalog/monthly', data)
  assert.match(monthly, /≥1/)
  assert.match(monthly, /2026-02/)
  assert.doesNotMatch(monthly, /NaN|undefined/)
})
