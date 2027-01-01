import type { Mys } from '#interface'
import { battleRating, isFullScore } from './battleRating.js'

export const modes = {
  abyss: { title: '式舆防卫战', en: 'SHIYU DEFENSE', command: '深渊' },
  deadly: { title: '危局强袭战', en: 'DEADLY ASSAULT', command: '危局' },
  holo: { title: '拟境湮灭战', en: 'HOLO BOSS', command: '拟境' },
  void: { title: '临界推演', en: 'VOID FRONT', command: '临界' },
  curtain: { title: '启幕编演', en: 'OPENING ACT', command: '启幕' }
}
export type Mode = keyof typeof modes
type Unit = { id?: number; rank?: number; level?: number; rarity?: string; icon?: string; name?: string; pet?: boolean; color?: string }
type Stat = {
  value?: string | number
  full?: boolean
  rating?: ReturnType<typeof battleRating>
  rank?: ReturnType<typeof percentile>
  stars?: number
  maxStars?: number
}
type Squad = {
  members: Unit[]
  label?: string
  rating?: Stat['rating']
  buff?: string
  icon?: string
  time?: string
}
type Stage = Stat & {
  title: string
  group?: string
  position?: string
  time?: string
  art?: string
  emblem?: string
  meta?: string
  clean?: boolean
  hard?: boolean
  teams: Squad[]
  support?: Squad[]
  bonds?: { icon: string, rarity: number, count?: number }[]
}
export type Report = Stat & {
  mode: Mode
  period: string
  label: string
  detail: string
  avatar?: string
  stages: Stage[]
  cleanCount?: number
  hardStat?: Stat
  ending?: string
  notice?: string
  remaining?: string
}

const pad = (n: number) => String(n ?? 0).padStart(2, '0')
const date = (t?: Mys.Time | null) => t?.year && t.month && t.day ? [t.year, pad(t.month), pad(t.day)].join('.') : ''
function stamp(t?: Mys.Time | number | null) {
  if (typeof t === 'number') {
    if (!t) return ''
    const d = new Date(t < 1e12 ? t * 1000 : t)
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('.') + '  ' +
      [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':')
  }
  return t && date(t) ? date(t) + '  ' + [t.hour, t.minute, t.second].map(pad).join(':') : ''
}
const clock = (n: number) => pad(Math.floor(n / 60)) + ':' + pad(n % 60)
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join('   /   ')

function countdown(seconds: number) {
  if (seconds < 60) return '剩余不足 1 分钟'
  const hours = Math.floor(seconds / 3600)
  return hours >= 24 ? '剩余 ' + Math.floor(hours / 24) + ' 天 ' + (hours % 24) + ' 小时'
    : '剩余 ' + hours + ' 小时 ' + Math.floor(seconds % 3600 / 60) + ' 分'
}

function period(start?: Mys.Time | null, end?: Mys.Time | null, long?: boolean, remaining?: number) {
  const until = date(end) || (long ? '剩余 42 天以上' : remaining && remaining > 0
    ? countdown(remaining) : '')
  return [date(start), until].filter(Boolean).join(date(end) ? ' — ' : '  ·  ')
}

function percentile(raw?: number, capped = false) {
  if (!raw || raw <= 0) return
  const pct = raw / 100
  return {
    text: capped && pct > 50 ? '50.00%+' : pct.toFixed(2) + '%',
    image: pct < 1 ? 1 : pct < 5 ? 2 : pct < 10 ? 3 : pct < 50 ? 4 : 5
  }
}

type Agent = Mys.VoidFrontBattlePeriodAgent
type Buddy = Mys.Deadly['list'][number]['buddy']
function squad(agents?: Agent[] | null, buddy?: Buddy, label?: string): Squad {
  const members: Unit[] = (agents ?? []).filter(Boolean).map(a => ({
    id: a.id, rank: a.rank, level: a.level, rarity: a.rarity, icon: a.role_square_url || a.avatar_icon
  }))
  if (buddy?.id || buddy?.bangboo_rectangle_url) {
    members.push({ id: buddy.id, rarity: buddy.rarity, level: buddy.level, icon: buddy.bangboo_rectangle_url, pet: true })
  }
  return { members, label }
}

export function defense(data: Mys.Abyss): Report {
  const d = data.hadal_info_v2
  const top = d.fitfh_layer_detail?.layer_challenge_info_list ?? []
  const brief = d.brief
  const stages: Stage[] = top.map((row, i) => ({
    group: i === 0 ? '剧变节点 · 第五防线' : undefined,
    title: row.buffer?.title || '战场 ' + (i + 1), art: row.monster_pic,
    meta: row.battle_time ? '用时 ' + clock(row.battle_time) : '战场增益',
    time: stamp(row.challenge_time), value: row.score, full: isFullScore(row.score, row.max_score, 50000),
    rating: row.rating ? battleRating(row.rating) : undefined, teams: [squad(row.avatar_list, row.buddy)]
  }))
  const lower = [d.fourth_layer_detail, d.third_layer_detail, d.second_layer_detail, d.first_layer_detail]
  for (const [i, layer] of lower.entries()) {
    if (!layer) continue
    const rows = layer.layer_challenge_info_list
    stages.push({
      title: '剧变节点 · 第' + '四三二一'[i] + '防线', meta: layer.buffer?.title,
      rating: layer.rating ? battleRating(layer.rating) : undefined, time: stamp(layer.challenge_time),
      teams: (Array.isArray(rows) ? rows : rows ? [rows] : []).map((r, j) => ({
        ...squad(r.avatar_list, r.buddy, '队伍 0' + (j + 1)), time: r.battle_time ? clock(r.battle_time) : undefined
      }))
    })
  }
  return {
    mode: 'abyss', period: period(d.hadal_begin_time, d.hadal_end_time), avatar: data.icon,
    label: top.length ? '第五防线总分' : '通关防线', value: (top.length ? brief?.score : brief?.cur_period_zone_layer_count) ?? '—',
    full: !!top.length && isFullScore(brief?.score, brief?.max_score, 150000),
    rating: brief?.rating ? battleRating(brief.rating) : undefined, rank: percentile(brief?.rank_percent),
    detail: join(top.length && brief?.cur_period_zone_layer_count && !brief?.battle_time && !brief?.challenge_time
      ? '已通关 ' + brief.cur_period_zone_layer_count + ' 道防线' : '', brief?.battle_time ? '用时 ' + clock(brief.battle_time) : '', stamp(brief?.challenge_time)), stages
  }
}

export function assault(d: Mys.Deadly): Report {
  const hard = d.hard_list ?? []
  const hardScore = hard.reduce((sum, room) => sum + (room.score ?? 0), 0)
  const hardStat = hard.length ? {
    value: hardScore, full: isFullScore(hardScore, hard.length * (d.room_max_score || 65000)),
    stars: hard.reduce((sum, room) => sum + (room.star ?? 0), 0), rank: percentile(d.hard_rank_percent)
  } : undefined
  const rooms = (list: Mys.Deadly['list'], hard: boolean): Stage[] => list.map((row, i) => ({
    group: i ? undefined : hard ? '绝境挑战' : '试炼挑战', hard, position: pad(i + 1),
    title: row.boss?.map(b => b.name).join(' / ') || '战场 ' + (i + 1),
    art: row.boss?.[0]?.icon, emblem: row.boss?.[0]?.race_icon,
    value: row.score, full: isFullScore(row.score, d.room_max_score, 65000),
    rank: hard && !i ? hardStat?.rank : undefined,
    stars: row.star, maxStars: row.total_star, time: stamp(row.challenge_time),
    teams: [{ ...squad(row.avatar_list, row.buddy), buff: row.buffer?.[0]?.name, icon: row.buffer?.[0]?.icon }]
  }))
  return {
    mode: 'deadly', period: period(d.start_time, d.end_time), avatar: d.avatar_icon,
    label: '试炼总分', value: d.total_score ?? '—', full: isFullScore(d.total_score, d.total_max_score, 195000),
    rank: percentile(d.rank_percent), stars: d.total_star ?? 0, detail: '获得 ' + (d.total_star ?? 0) + ' 星',
    hardStat, stages: [...rooms(hard, true), ...rooms(d.list ?? [], false)],
    notice: '排名与挑战详情分别刷新，战斗记录可能延迟约 1 小时'
  }
}

export function simulation(d: Mys.HoloBoss): Report {
  let star = 0, seconds = 0, clean = 0
  const stages: Stage[] = (d.list ?? []).map((row, i) => {
    const time = row.challenge_time
    const duration = time ? (time.hour || 0) * 3600 + (time.minute || 0) * 60 + (time.second || 0) : 0
    star += row.star ?? 0
    seconds += duration
    if (row.boss?.medal?.is_no_injured) clean++
    return {
      title: row.boss?.name || '第 ' + (i + 1) + ' 间', art: row.boss?.icon ?? undefined,
      emblem: row.boss?.medal?.medal_icon ?? undefined, clean: !!row.boss?.medal?.is_no_injured,
      value: time ? clock(duration) : '—', rank: percentile(row.rank ?? 0), stars: row.star ?? 0, maxStars: 4,
      teams: [squad(row.avatar_list)]
    }
  })
  return {
    mode: 'holo', period: period(d.start_time, d.end_time, false, d.refresh_time ?? 0),
    label: '总用时', value: stages.some(s => s.value !== '—') ? clock(seconds) : '—',
    detail: '获得 ' + star + ' 星', cleanCount: clean, stages,
    notice: '挑战记录可能延迟约 2 小时，请以游戏内成绩为准'
  }
}

export function deduction(d: Mys.VoidFrontBattleDetail): Report {
  const brief = d.void_front_battle_abstract_info_brief
  const boss = d.boss_challenge_record
  const main = boss?.main_challenge_record
  const list = [...(main ? [main] : []), ...(d.main_challenge_record_list ?? [])]
  const stages: Stage[] = list.map(row => ({
    title: (row === main && boss.boss_info?.name) || row.name,
    art: row === main ? boss.boss_info?.icon : undefined, meta: row.score_ratio ? '得分倍率 ×' + row.score_ratio : undefined,
    time: stamp(row.challenge_time), value: row.score, full: isFullScore(row.score, row.max_score),
    rating: row.star ? battleRating(row.star, 'void') : undefined,
    teams: [{ ...squad(row.avatar_list, row.buddy), buff: row.buffer?.name, icon: row.buffer?.icon }],
    support: (row.sub_challenge_record ?? []).map(r => ({
      ...squad(r.avatar_list, r.buddy, r.name), buff: r.buffer?.name, icon: r.buffer?.icon,
      rating: r.star ? battleRating(r.star, 'void') : undefined
    }))
  }))
  return {
    mode: 'void', period: period(brief?.start_time, brief?.end_time, brief?.end_ts_over_42_days, brief?.left_ts),
    avatar: d.role_basic_info?.icon, label: '推演总分', value: brief?.total_score ?? '—',
    full: isFullScore(brief?.total_score, brief?.max_score, 481000, 663000),
    rank: percentile(brief?.rank_percent), detail: brief?.ending_record_name || '', ending: brief?.ending_record_bg_pic, stages
  }
}

export function opening(d: Mys.VoidFrontBattlePeriodDetail): Report {
  const rooms = (d.record_list ?? []).filter(r => r.challenge_time || (r.score ?? 0) > 0 || r.score_rarity || r.team1?.length || r.team2?.length || r.bond_list?.length)
  return {
    mode: 'curtain', period: period(d.start_time, d.end_time, d.end_ts_over_42_days, d.refresh_time),
    remaining: d.end_time && d.refresh_time && d.refresh_time > 0 ? countdown(d.refresh_time) : undefined,
    avatar: d.avatar_icon || d.role_basic_info?.icon, label: '第四幕最佳总分', value: d.total_score ?? '—',
    rank: percentile(d.rank_percent, true), detail: rooms[0]?.chapter_name || '',
    stages: rooms.map((r, i) => ({
      title: r.room_name || '战场 ' + (i + 1), art: r.boss_icon, value: r.score,
      meta: r.chapter_name !== rooms[0]?.chapter_name ? r.chapter_name : undefined,
      rating: r.score_rarity ? battleRating(r.score_rarity, 'void') : undefined, time: stamp(r.challenge_time),
      teams: [squad(r.team1, undefined, '队伍 01'), squad(r.team2, undefined, '队伍 02')],
      bonds: r.bond_list?.map(b => ({ icon: b.bond_icon, rarity: b.bond_rarity, count: b.valid_avatar_num }))
    })),
    notice: '挑战记录存在刷新延迟，请以游戏内成绩为准'
  }
}
