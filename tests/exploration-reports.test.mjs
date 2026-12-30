import assert from 'node:assert/strict'
import { test } from 'node:test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { towerSeasons } from '../dist/model/climbingTower.js'

// art-template 由云崽宿主提供。
const template = await import('art-template').then(m => m.default).catch(err => {
  if (err.code !== 'ERR_MODULE_NOT_FOUND') throw err
})
const resources = fileURLToPath(new URL('../resources/', import.meta.url))
function render(file, data) {
  const templatePath = path.join(resources, path.dirname(file))
  const html = template(path.join(resources, file), {
    ...data, player: { nickname: '测试绳匠', game_uid: '10000001' },
    defaultLayout: path.join(resources, 'common/layout/index.html'),
    sys: { resourcesPath: resources, currentPath: templatePath + '/', templatePath, scale: '', createdby: 'ZZZ-Plugin' }
  })
  assert.match(html, /测试绳匠/)
  assert.doesNotMatch(html, /NaN|Infinity|undefined/)
  return html
}

test('爬塔仅展示有数据的赛季，保留零分与代理人排名', { skip: !template }, () => {
  const html = render('climbingTower/index.html', {
    seasons: towerSeasons({
      climbing_tower_s1: { climbing_tower_layer: 0 },
      climbing_tower_s4: {
        layer_info: { total_score: 0, climbing_tower_layer: 32 },
        display_avatar_rank_list: [{ name: '雅', score: 12800, rank_percent: 135 }]
      }
    }), userRankAllowed: null
  })
  assert.match(html, /狂澜[\s\S]*总分<b class="score">0<\/b>[\s\S]*12,800[\s\S]*bg1">1\.35%[\s\S]*S1/)
  assert.doesNotMatch(html, /荣耀|末路|2025\./)
})

test('爬塔按整数百分比划分代理人排名底图，保留接口原值供群排名使用', () => {
  const ranks = [1, 181, 200, 299, 325, 573, 600, 2099, 2100, 9999]
  const agents = ranks.map(rank_percent => ({ rank_percent, display_rank: true }))
  agents.push({ rank_percent: 100, display_rank: false })
  const [season] = towerSeasons({ climbing_tower_s4: { display_avatar_rank_list: agents } })
  assert.deepEqual(season.agents.map(a => a.rank && [a.rank.percent, a.rank.bg]), [
    ['0.01', 1], ['1.81', 1], ['2.00', 2], ['2.99', 2], ['3.25', 3], ['5.73', 3],
    ['6.00', 4], ['20.99', 4], ['21.00', 5], ['99.99', 5], null
  ])
  assert.equal(agents[1].rank_percent, 181)
  assert.equal('rank' in agents[1], false)
})

test('往期爬塔显示已知赛季周期，奖章叠加分数或层数，无伤图标叠加通关数', { skip: !template }, () => {
  const seasons = towerSeasons({
    climbing_tower_s2: { climbing_tower_layer: 150, floor_mvp_num: 101 },
    climbing_tower_s3: { layer_info: { total_score: 7741749 }, mvp_info: { floor_mvp_num: 51 } }
  })
  const html = render('climbingTower/index.html', { seasons, userRankAllowed: true })
  assert.match(html, /2025\.07\.16 – 2026\.03\.23[\s\S]*no-damage\.png[\s\S]*<b>51<\/b>[\s\S]*7,741,749/)
  assert.match(html, /2025\.01\.22 – 2025\.07\.15[\s\S]*no-damage\.png[\s\S]*<b>101<\/b>[\s\S]*<b>150<\/b>/)
})

test('区域收集保留第 5、6 个收集项，已锁定区域不计入完成数', { skip: !template }, () => {
  const collections = Array.from({ length: 6 }, (_, i) => ({ name: '收集物' + i, num: 1, total: 1 }))
  const area = { name: '外环地带', collection_progress: 100, map_collections: [
    { name: '野火镇', collection_progress: 100, collections },
    { name: '未开放', is_lock: true, collection_progress: 100 }
  ] }
  const html = render('explorationDetail/index.html', { explorationDetail: { area_collections: [area] } })
  assert.match(html, /已完成子区域[\s\S]*1 <small>\/ 2/)
  assert.match(html, /野火镇[\s\S]*收集物4[\s\S]*收集物5[\s\S]*未解锁/)
  const locked = render('explorationDetail/index.html', { explorationDetail: { area_collections: [{ ...area, is_lock: true }] } })
  assert.match(locked, /已完成子区域[\s\S]*0 <small>\/ 2/)
  assert.match(render('explorationDetail/index.html', { explorationDetail: {} }), /暂无探索详情/)
})

test('迷宫概览与战绩保留锁定地图、珍品、撤离结果与空记录', { skip: !template }, () => {
  const zenkov = {
    map_list: [{ map_name: '未开放地图', hell_unlock: false }],
    collection_data: { goods_data: { cur: 1, total: 1, list: [{ name: '测试珍品', unlock: true, number: 3 }] } }
  }
  const overview = render('zenkov/index.html', { zenkov })
  assert.match(overview, /赛季委托未解锁[\s\S]*未开放地图[\s\S]*收藏展示[\s\S]*测试珍品/)
  assert.match(render('zenkov/detail.html', { zenkov }), /暂无探索记录/)
  const records = [{ is_success: true, map_name: '测试地图' }, { is_success: false }]
  const detail = render('zenkov/detail.html', { zenkov: { ...zenkov, record_list: records } })
  assert.match(detail, /撤离成功 <b>1<\/b> \/ 2 场[\s\S]*测试地图[\s\S]*撤离成功[\s\S]*撤离失败/)
})

test('零号空洞按收集类型对应名称，缺少挑战时保留其他栏目', { skip: !template }, () => {
  const hollowZero = { abyss_collect: [{ type: 3, cur_collect: 0, max_collect: 0 }] }
  const garden = render('hollowZero/hollowZero/index.html', { hollowZero, hollowZeroChallenge: null })
  assert.match(garden, /枯萎<span>之都<\/span>[\s\S]*哨站课题[\s\S]*暂无挑战记录/)
  const lost = render('hollowZero/hollowZeroS2/index.html', { hollowZero: {
    ...hollowZero, abyss_task_force_investigation_max: { max_count: 1, formatted_best_time: '00:12:05' }
  } })
  assert.match(lost, /战术档案[\s\S]*矩阵行动[\s\S]*暂无通关记录[\s\S]*特遣调查[\s\S]*00:12:05/)
})
