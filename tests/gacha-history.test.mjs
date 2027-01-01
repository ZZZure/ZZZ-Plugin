import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fetchHistory, poolNames } from '../dist/lib/gacha/history.js'
import { syncGacha, syncPage } from '../dist/lib/gacha/sync.js'
import { buildGachaReport } from '../dist/lib/gacha/report.js'
import { gacha_type_meta_data_ck } from '../dist/lib/gacha/const.js'

const codes = [2, 102, 3, 103, 1, 5]
const versions = ['3.4', '3.3', '3.2', '3.1', '3.0', '2.8', '2.7', '2.6', '2.5', '2.4']
const stamp = '2026-12-02 21:39:10'
const hit = {
  item_id: '1601', name: '挽昼', item_type: 'ItemType_Avatar', rarity: 'S',
  is_up: true, count: '2', sort: '2', record_time: '1796218750'
}
const latest = { ...hit, sort: '5', count: '3', is_up: false }
const pool = {
  count: 6, pity: 1,
  hits: [hit, latest].map(row => ({
    sort: Number(row.sort), count: Number(row.count), up: row.is_up,
    item: { item_id: '1601', name: '挽昼', item_type: '代理人', time: stamp, region_time_zone: 8 }
  }))
}

// 一次十连同秒同角色两金，旧池在第二页末尾，当前卡池还有一条展示用数据。
function fixture() {
  const calls = []
  const stats = poolNames.map(name => ({
    gacha_type: gacha_type_meta_data_ck[name][0], total_count: '6', next_s_cur_times: 1,
    up_count: '1', s_count: '2', has_data_vers: versions
  }))
  async function read(method, params = {}) {
    calls.push([method, params])
    if (method === 'index') return { cur_ver: '3.4', type_stats: stats }
    const stat = stats[codes.indexOf(Number(params.gacha_type))]
    const current = method === 'cur_pool_stat'
    return { list: [{
      gacha_type: stat.gacha_type, version: current ? '3.4' : '2.4', cur_item_list: [hit],
      cur_records: current ? [latest] : params.vers === '2.4' ? [hit] : []
    }] }
  }
  return { stats, calls, read }
}

test('六池按 8 个历史版本分批，排除当期与展示图，同秒同物品按累计抽数分别收录', async () => {
  const { calls, read, stats } = fixture()
  const { pools, failed } = await fetchHistory(read, {})
  assert.deepEqual(failed, [])
  assert.deepEqual(Object.keys(pools), poolNames)
  for (const name of poolNames) assert.deepEqual(pools[name], pool)
  assert.deepEqual(calls.filter(([key]) => key === 'cur_pool_stat').map(([, p]) => +p.gacha_type), codes)
  assert.deepEqual(calls.slice(2, 4).map(([, p]) => p.vers), [versions.slice(1, 9).join(','), '2.4'])
  calls.length = 0
  stats[0].total_count = '7'
  stats[0].next_s_cur_times = 2
  const next = await fetchHistory(read, pools)
  assert.equal(calls.length, 1)
  assert.equal(next.pools.独家频段.pity, 2)
  assert.equal(pools.独家频段.pity, 1)
})

test('新增 S 与历史位置相接时停止翻页，缺页、错误计数和总数回退均保留旧数据', async () => {
  const { read, calls, stats } = fixture()
  const before = (await fetchHistory(read, {})).pools
  before.独家频段 = { count: 2, pity: 0, hits: pool.hits.slice(0, 1) }
  calls.length = 0
  const result = await fetchHistory(read, before)
  assert.deepEqual(result.pools.独家频段, pool)
  assert.equal(calls.length, 2)
  stats[1].s_count = '3'
  stats[2].next_s_cur_times = 0
  stats[3].total_count = '0'
  const partial = await fetchHistory(read, before)
  assert.deepEqual(partial.failed, ['独家重映', '音擎频段', '音擎回响'])
  for (const name of partial.failed) assert.equal(partial.pools[name], before[name])
})

test('分池失败只回退失败池，开关控制额外补充，国际服和总览失败仍查询所有逐抽记录', async () => {
  const { read, stats } = fixture()
  let saved, targets
  const options = {
    previous: {}, supplement: false, read,
    save: pools => { saved = pools },
    details: async names => { targets = names; return {} }
  }
  await syncGacha(options)
  assert.equal(targets, undefined)
  assert.equal(Object.keys(saved).length, 6)
  await syncGacha({ ...options, supplement: true })
  assert.deepEqual(targets, poolNames)
  stats[0].total_count = '9'
  await syncGacha(options)
  assert.deepEqual(targets, ['独家频段'])
  for (const client of [undefined, async () => { throw Error('offline') }]) {
    targets = undefined
    await syncGacha({ ...options, read: client, save: assert.fail })
    assert.deepEqual(targets, poolNames)
  }
  const partial = await syncGacha({ ...options, details: async () => { throw Error('offline') } })
  const page = syncPage(partial, {}, saved)
  assert.match(page.text, /明细更新失败/)
  assert.equal(page.rows[0].source, '本地保留')
  assert.equal(page.rows[1].source, '官方历史')
  assert.equal(page.rows[1].status, '更新失败')
})

const pulls = ranks => [...ranks].map((rank_type, i) => ({
  id: String(i), rank_type, time: stamp, item_type: '代理人', item_id: '1601', name: '挽昼'
}))
const report = (ranks, history = pool) => buildGachaReport('角色抽卡记录', {
  独家频段: pulls(ranks)
}, 1796218751000, { 独家频段: history })

test('仅有官方记录或逐抽断层时保留 UP、出金消耗、已垫、NEW，A/B 分别显示已知下限', () => {
  for (const [ranks, a, b] of [['', '≥0', '≥0'], ['243', '≥1', '≥1'], ['2432422', '≥1', '≥4']]) {
    const result = report(ranks)
    assert.equal(result.aCount, a)
    assert.equal(result.bCount, b)
    assert.equal(result.pools[0].first, undefined)
    assert.equal(result.count, 6)
    assert.equal(result.sCount, 2)
    assert.equal(result.pools[0].pity, 1)
    assert.deepEqual(result.pools[0].hits.map(h => [h.count, h.up, h.isNew]), [[3, false, true], [2, true, true]])
  }
  const none = report('', { count: 4, pity: 4, hits: [] })
  assert.equal(none.pools[0].pity, 4)
  assert.equal(none.pools[0].tag, undefined)
})

test('总览和全部记录汇总各池已知下限，单独查询明细完整的卡池仍显示准确数量', () => {
  const records = { 独家频段: pulls('243'), 常驻频段: pulls('3'.repeat(234) + '2'.repeat(964)) }
  const query = command => buildGachaReport(command, records, 1796218751000, { 独家频段: pool })
  for (const command of ['抽卡分析', '全部抽卡记录']) {
    const result = query(command)
    assert.equal(result.aCount, '≥235')
    assert.equal(result.bCount, '≥965')
  }
  const standard = query('常驻抽卡记录')
  assert.equal(standard.aCount, 234)
  assert.equal(standard.bCount, 964)
})

test('完整明细恢复 A/B；链接的新增垫抽和出金仅拼接一次，官方同步后不会重复', () => {
  const full = report('243242')
  assert.equal(full.aCount, 1)
  assert.equal(full.bCount, 3)
  assert.equal(full.pools[0].first, '2026-12-02')
  const linked = report('242243242')
  assert.equal(linked.count, 9)
  assert.equal(linked.sCount, 3)
  assert.deepEqual(linked.pools[0].hits.map(h => h.count), [3, 3, 2])
  assert.equal(linked.pools[0].pity, 1)
  const synced = report('242243242', { count: 9, pity: 1, hits: [...pool.hits, { ...pool.hits[0], sort: 8, count: 3 }] })
  assert.deepEqual(synced.pools[0].hits.map(h => h.count), [3, 3, 2])
  assert.equal(synced.count, 9)
  const partial = report('22243')
  assert.equal(partial.count, 8)
  assert.equal(partial.pools[0].pity, 3)
  assert.equal(partial.aCount, '≥1')
  assert.equal(partial.bCount, '≥3')
})

test('按出金顺序剔除大保底，最后一次歪仍计入小保底次数', () => {
  const rate = flags => report('', {
    count: flags.length, pity: 0,
    hits: flags.map((up, i) => ({ ...pool.hits[0], count: 1, sort: i + 1, up }))
  }).pools[0].noWai
  assert.equal(rate([true, false]), '50%')
  assert.equal(rate([false, true]), '0%')
  assert.equal(rate([true, true, false]), '66.7%')
  assert.equal(rate([true, false, true]), '50%')
  assert.equal(rate([false]), '0%')
  assert.equal(report('', { count: 2, hits: [], pity: 2 }).pools[0].noWai, '—')
  const partial = buildGachaReport('角色抽卡记录', { 独家频段: pulls('4') })
  assert.equal(partial.pools[0].noWai, '—')
})
