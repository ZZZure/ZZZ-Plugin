import type { EventType, Mys, ZZZ } from '#interface'
import type { HoloBoss } from '../model/holoBoss.js'
import { getSquareAvatar, getSquareBangboo } from './download.js'
import { optionalImage, playerAvatar } from './playerAvatar.js'
import { getRegisteredGameAvatar } from './panelRank.js'
import { battleRating, isFullScore } from './battleRating.js'

export function activityRankLimit(maxDisplay = 15) {
  return Math.min(15, Math.max(1, Math.floor(maxDisplay) || 1))
}

type Agent = Mys.VoidFrontBattlePeriodAgent
type Buddy = Mys.Deadly['list'][number]['buddy']
type Rating = ReturnType<typeof battleRating>
type Metric = { label: string, value: string | number, full?: boolean, rating?: Rating }
interface Stage {
  name: string
  value: number | string
  full?: boolean
  icon?: string
  rating?: Rating
  stars?: number
  maxStars?: number
  clean?: boolean
  agents?: Agent[] | null
  second?: Agent[]
  buddy?: Buddy
}

interface Details {
  metrics: Metric[]
  stages?: Stage[]
  gameAvatar?: string
  medal?: string
}

export interface ActivityBoard<T> {
  title: string
  tag: string
  theme: string
  rule: string
  command: string
  details: (record: T) => Details
}

function metric(label: string, value: string | number, max?: number): Metric {
  return { label, value: value ?? 0, full: isFullScore(value, max) }
}

function deadlyTeams(teams: Mys.Deadly['list'], max: number): Stage[] {
  return teams.map((team, i) => ({
    name: team.boss?.[0]?.name || `战场 ${i + 1}`,
    value: team.score ?? 0, full: isFullScore(team.score, max),
    stars: team.star, maxStars: team.total_star,
    icon: team.buffer?.[0]?.icon,
    agents: team.avatar_list, buddy: team.buddy
  }))
}

export type TowerSeason = 1 | 2 | 3 | 4

export function towerStats(data: Mys.ClimbingTower, season: TowerSeason) {
  const record = data[`climbing_tower_s${season}`]
  if (!record) return
  const layer = 'layer_info' in record ? record.layer_info : record
  return {
    medal: layer?.medal_icon,
    maxFloor: layer?.climbing_tower_layer ?? 0,
    totalScore: 'layer_info' in record ? record.layer_info?.total_score ?? 0 : 0,
    noDamageCount: 'mvp_info' in record ? record.mvp_info?.floor_mvp_num ?? 0
      : 'floor_mvp_num' in record ? record.floor_mvp_num ?? 0 : 0
  }
}

function tower(season: TowerSeason, title: string) {
  return {
    title, tag: 'S' + season, theme: 'tower', command: '%爬塔',
    rule: season >= 3 ? '依次比较总分、层数、无伤通关数' : season === 1 ? '按最高通关层数排名' : '层数相同时，无伤通关更多者优先',
    details(stats: NonNullable<ReturnType<typeof towerStats>>): Details {
      const metrics = [metric('最高层数', stats.maxFloor)]
      if (season >= 2) metrics.unshift(metric('无伤通关', stats.noDamageCount))
      if (season >= 3) metrics.push(metric('总分', stats.totalScore))
      return { medal: stats.medal, metrics }
    }
  }
}

// 最后一项是决定名次的首要指标，在每行右侧对齐。
export const activityBoards = {
  abyss: {
    title: '式舆防卫战', tag: '第五层', theme: 'abyss', command: '%深渊',
    rule: '同分先比评级，评级相同时先达成者优先',
    details(result: Mys.Abyss): Details {
      const { brief, fitfh_layer_detail } = result.hadal_info_v2
      const rating = battleRating(brief?.rating)
      return {
        gameAvatar: result.icon,
        metrics: [{ label: '评级', value: rating.text, rating }, metric('总分', brief?.score ?? 0, brief?.max_score || 150000)],
        stages: (fitfh_layer_detail?.layer_challenge_info_list ?? []).map((layer, i) => ({
          name: layer.buffer?.title || `战场 ${i + 1}`,
          value: layer.score ?? 0, full: isFullScore(layer.score, layer.max_score, 50000),
          rating: layer.rating ? battleRating(layer.rating) : undefined,
          agents: layer.avatar_list, buddy: layer.buddy
        }))
      }
    }
  },
  deadly: {
    title: '危局强袭战', tag: '试炼', theme: 'deadly', command: '%危局',
    rule: '先比星数，再比总分，同分时先达成者优先',
    details(result: Mys.Deadly): Details {
      return {
        gameAvatar: result.avatar_icon,
        metrics: [metric('总分', result.total_score, result.total_max_score || 195000), metric('星数', result.total_star)],
        stages: deadlyTeams(result.list ?? [], result.room_max_score || 65000)
      }
    }
  },
  deadlyHard: {
    title: '危局强袭战', tag: '绝境', theme: 'hard', command: '%危局',
    rule: '按绝境总分排名，同分时先达成者优先',
    details(result: Mys.Deadly): Details {
      const teams = result.hard_list ?? []
      const max = result.room_max_score || 65000
      return {
        gameAvatar: result.avatar_icon,
        metrics: [metric('绝境总分', teams.reduce((sum, team) => sum + (team.score ?? 0), 0), teams.length * max)],
        stages: deadlyTeams(teams, max)
      }
    }
  },
  holoBoss: {
    title: '拟境湮灭战', tag: '三间合计', theme: 'holo', command: '%拟境',
    rule: '同星用时短者优先，再比无伤间数和记录时间',
    details(result: HoloBoss): Details {
      return {
        metrics: [metric('无伤间数', result.no_injured_count), metric('总用时', result.total_time_str), metric('星数', result.total_star)],
        stages: result.list.map((team, i) => ({
          name: team.boss?.name || `第 ${i + 1} 间`,
          value: team.challenge_time ? team.challenge_time_str : '—',
          stars: team.star, maxStars: 4, clean: team.boss?.medal?.is_no_injured,
          icon: team.boss?.medal?.medal_icon, agents: team.avatar_list
        }))
      }
    }
  },
  voidFrontBattle: {
    title: '临界推演', tag: '终局', theme: 'void', command: '%临界',
    rule: '按总分排名，同分时先达成者优先',
    details(result: Mys.VoidFrontBattleDetail): Details {
      const { void_front_battle_abstract_info_brief: brief, boss_challenge_record: boss, main_challenge_record_list: stages } = result
      const teams = [boss?.main_challenge_record, ...(stages || [])]
      return {
        gameAvatar: result.role_basic_info?.icon,
        metrics: [{ ...metric('总分', brief.total_score), full: isFullScore(brief.total_score, brief.max_score, 481000, 663000) }],
        stages: teams.map((team, i) => ({
          name: (!i && boss?.boss_info?.name) || team?.name || `战场 ${i + 1}`,
          value: team?.score ?? '—', full: isFullScore(team?.score, team?.max_score),
          rating: team?.star ? battleRating(team.star, 'void') : undefined,
          icon: team?.buffer?.icon, agents: team?.avatar_list, buddy: team?.buddy
        }))
      }
    }
  },
  curtain: {
    title: '启幕编演', tag: '第四幕', theme: 'curtain', command: '%启幕',
    rule: '按第四幕最佳总分排名，同分时先达成者优先',
    details(result: Mys.VoidFrontBattlePeriodDetail): Details {
      const teams = (result.record_list ?? []).filter(r => r.score > 0 || r.challenge_time || r.team1?.length || r.team2?.length)
      return {
        gameAvatar: result.avatar_icon || result.role_basic_info?.icon,
        metrics: [metric('最佳总分', result.total_score ?? 0)],
        stages: teams.map((r, i) => ({
          name: r.room_name || `战场 ${i + 1}`, value: r.score,
          rating: r.score_rarity ? battleRating(r.score_rarity, 'void') : undefined,
          agents: r.team1, second: r.team2
        }))
      }
    }
  },
  towerS1: tower(1, '拟真鏖战试炼'),
  towerS2: tower(2, '鏖战试炼·末路'),
  towerS3: tower(3, '鏖战试炼·荣耀'),
  towerS4: tower(4, '鏖战试炼·狂澜')
}

export type ActivityRow<T> = { player: ZZZ.playerCard, result: T }

/** 先在完整榜单查找自己的最高名次，再截取展示范围。只为可见队伍准备图片。 */
export async function activityRankData<T>(
  board: ActivityBoard<T>, rows: ActivityRow<T>[], owners: Map<string, EventType['user_id']>,
  event: EventType, maxDisplay: number
) {
  const { details, ...header } = board
  const isMe = (row: ActivityRow<T>) => event.user_id != null &&
    String(owners.get(String(row.player.player.game_uid))) === String(event.user_id)
  const mine = rows.findIndex(isMe) + 1
  const limit = activityRankLimit(maxDisplay)
  const pictures = new Map<string, Promise<string | null>>()
  const faces = new Map<EventType['user_id'], Promise<string | null>>()
  function picture(kind: 'agent' | 'buddy', id: number) {
    if (!id) return
    const key = kind + id
    if (!pictures.has(key)) {
      pictures.set(key, optionalImage(kind === 'agent' ? getSquareAvatar(id) : getSquareBangboo(id)))
    }
    return pictures.get(key)
  }

  const scoredData = await Promise.all(rows.slice(0, limit).map(async (row, index) => {
    const { avatar, player } = row.player
    const uid = String(player.game_uid)
    const user = owners.get(uid)
    if (user && !faces.has(user)) faces.set(user, optionalImage(playerAvatar(event, user)))
    const { stages = [], ...summary } = details(row.result)
    const gameAvatar = summary.gameAvatar || (user && getRegisteredGameAvatar(event, uid, user))
    const lineup = (agents?: Agent[] | null) => Promise.all((agents ?? []).slice(0, 3).map(async agent => ({
      rarity: agent.rarity, rank: agent.rank,
      icon: await picture('agent', agent.id ?? 0) || agent.role_square_url || agent.avatar_icon
    })))
    const teams = await Promise.all(stages.map(async ({ agents, second, buddy, ...stage }) => {
      const [members, reserve] = await Promise.all([lineup(agents), lineup(second)])
      const pet = buddy?.id && {
        rarity: buddy.rarity, icon: await picture('buddy', buddy.id) || buddy.bangboo_rectangle_url
      }
      return { ...stage, members, reserve, pet }
    }))
    return {
      ...summary, teams, position: index + 1, isMe: isMe(row),
      player, avatar: (user && await faces.get(user)) || avatar,
      gameAvatar: await gameAvatar, initial: Array.from(player.nickname || '绳匠')[0]
    }
  }))
  return { header, scoredData, total: rows.length, mine }
}
