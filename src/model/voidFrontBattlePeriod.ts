import type { Mys } from '#interface'
import request from '../utils/request.js'

/**
 * Download an image URL and convert it to a base64 data URI, keeping the original URL on failure.
 */
async function fetchImageAsBase64(url: string): Promise<string> {
  if (!url || !url.startsWith('http')) {
    return url
  }
  try {
    const response = await request.get(url)
    const buffer = await response.arrayBuffer()
    return `data:image/png;base64,${Buffer.from(buffer).toString('base64')}`
  } catch {
    return url
  }
}

export class VoidFrontBattlePeriodTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number

  constructor(data?: Partial<Mys.Time> | null) {
    this.year = data?.year ?? 0
    this.month = data?.month ?? 0
    this.day = data?.day ?? 0
    this.hour = data?.hour ?? 0
    this.minute = data?.minute ?? 0
    this.second = data?.second ?? 0
  }

  get hasDate(): boolean {
    return Boolean(this.year && this.month && this.day)
  }

  formatDate(): string {
    if (!this.hasDate) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${this.year}.${pad(this.month)}.${pad(this.day)}`
  }

  formatDateTime(): string {
    if (!this.hasDate) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${this.formatDate()} ${pad(this.hour)}:${pad(this.minute)}:${pad(this.second)}`
  }
}

export class VoidFrontBattlePeriodAgent {
  id: number
  level: number
  rarity: string
  rank: number
  icon: string

  constructor(data?: Mys.VoidFrontBattlePeriodAgent | null) {
    this.id = data?.id ?? 0
    this.level = data?.level ?? 1
    this.rarity = data?.rarity || 'A'
    this.rank = data?.rank ?? 0
    this.icon = data?.role_square_url || data?.avatar_icon || ''
  }

  async get_assets() {
    this.icon = await fetchImageAsBase64(this.icon)
  }
}

export class VoidFrontBattlePeriodBond {
  bond_id: number
  bond_icon: string
  bond_rarity: number
  valid_avatar_num?: number

  constructor(data: Mys.VoidFrontBattlePeriodBond) {
    this.bond_id = data?.bond_id ?? 0
    this.bond_icon = data?.bond_icon || ''
    this.bond_rarity = data?.bond_rarity ?? 2
    this.valid_avatar_num = data?.valid_avatar_num
  }

  async get_assets() {
    this.bond_icon = await fetchImageAsBase64(this.bond_icon)
  }
}

export class VoidFrontBattlePeriodRecord {
  commission_id: number | string
  room_name: string
  boss_icon: string
  chapter_name: string
  score: number
  score_rarity: string
  challenge_time: VoidFrontBattlePeriodTime | null
  team1: VoidFrontBattlePeriodAgent[]
  team2: VoidFrontBattlePeriodAgent[]
  bond_list: VoidFrontBattlePeriodBond[]

  constructor(data: Mys.VoidFrontBattlePeriodRecord) {
    this.commission_id = data?.commission_id ?? ''
    this.room_name = data?.room_name || ''
    this.boss_icon = data?.boss_icon || ''
    this.chapter_name = data?.chapter_name || ''
    this.score = data?.score ?? 0
    this.score_rarity = data?.score_rarity || ''
    this.challenge_time = data?.challenge_time ? new VoidFrontBattlePeriodTime(data.challenge_time) : null
    this.team1 = (data?.team1 || []).map(agent => new VoidFrontBattlePeriodAgent(agent))
    this.team2 = (data?.team2 || []).map(agent => new VoidFrontBattlePeriodAgent(agent))
    this.bond_list = (data?.bond_list || []).map(bond => new VoidFrontBattlePeriodBond(bond))
  }

  async get_assets() {
    const tasks: Promise<unknown>[] = [
      ...this.team1.map(agent => agent.get_assets()),
      ...this.team2.map(agent => agent.get_assets()),
      ...this.bond_list.map(bond => bond.get_assets()),
    ]
    if (this.boss_icon) {
      tasks.push(
        fetchImageAsBase64(this.boss_icon).then(res => {
          this.boss_icon = res
        })
      )
    }
    await Promise.all(tasks)
  }
}

export class VoidFrontBattlePeriod {
  has_detail_record: boolean
  has_ending_record: boolean
  void_front_id: number
  end_ts_over_42_days: boolean
  refresh_time: number
  start_time: VoidFrontBattlePeriodTime | null
  end_time: VoidFrontBattlePeriodTime | null
  total_score: number
  rank_percent: number
  nick_name: string
  avatar_icon: string
  record_list: VoidFrontBattlePeriodRecord[]

  constructor(
    data: Mys.VoidFrontBattlePeriodDetail,
    fallbackPlayer?: { nickname?: string; avatar_icon?: string }
  ) {
    this.has_detail_record = data?.has_detail_record ?? false
    this.has_ending_record = data?.has_ending_record ?? false
    this.void_front_id = data?.void_front_id ?? 0
    this.end_ts_over_42_days = data?.end_ts_over_42_days ?? false
    this.refresh_time = Number(data?.refresh_time ?? 0)
    this.start_time = data?.start_time ? new VoidFrontBattlePeriodTime(data.start_time) : null
    this.end_time = data?.end_time ? new VoidFrontBattlePeriodTime(data.end_time) : null
    this.total_score = data?.total_score ?? 0
    this.rank_percent = Number(data?.rank_percent ?? 0)
    this.nick_name = data?.nick_name || data?.role_basic_info?.nickname || fallbackPlayer?.nickname || '-'
    this.avatar_icon = data?.avatar_icon || data?.role_basic_info?.icon || fallbackPlayer?.avatar_icon || ''

    const validRecords = (data?.record_list || []).filter(item =>
      Boolean(
        item.challenge_time ||
        (item.score ?? 0) > 0 ||
        item.score_rarity ||
        item.team1?.length ||
        item.team2?.length ||
        item.bond_list?.length
      )
    )
    this.record_list = validRecords.map(item => new VoidFrontBattlePeriodRecord(item))
  }

  get rank_bg(): number {
    const pct = (this.rank_percent || 0) / 100
    if (pct < 1) return 1
    if (pct < 5) return 2
    if (pct < 10) return 3
    if (pct < 50) return 4
    return 5
  }

  get rank_text(): string {
    if (!this.rank_percent || this.rank_percent <= 0) return ''
    if (this.rank_percent > 5000) return '50.00%+'
    return `${(this.rank_percent / 100).toFixed(2)}%`
  }

  get remaining_time_text(): string {
    if (this.end_ts_over_42_days) {
      return '剩余42天以上'
    }
    const seconds = this.refresh_time
    if (!seconds || seconds <= 0) return ''
    if (seconds < 60) return '不足1分钟'
    const totalHours = Math.floor(seconds / 3600)
    const days = Math.floor(totalHours / 24)
    const hours = totalHours % 24
    const minutes = Math.floor((seconds % 3600) / 60)
    const pad = (n: number) => String(n).padStart(2, '0')
    if (totalHours >= 24) {
      return `${pad(days)}天${pad(hours)}时`
    }
    return `${pad(hours)}时${pad(minutes)}分`
  }

  async get_assets() {
    const tasks: Promise<unknown>[] = this.record_list.map(item => item.get_assets())
    if (this.avatar_icon) {
      tasks.push(
        fetchImageAsBase64(this.avatar_icon).then(res => {
          this.avatar_icon = res
        })
      )
    }
    await Promise.all(tasks)
  }
}
