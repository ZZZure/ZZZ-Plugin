import type { Mys } from '#interface'
import { ZZZAvatarBasic } from './avatar.js'
import { Buddy } from './bangboo.js'
import { battleRating } from '../lib/battleRating.js'

function isFullScore(score: number | undefined, max: number | undefined, ...knownLimits: number[]) {
  const limit = Number(max)
  return limit > 0 ? Number(score) === limit : knownLimits.includes(Number(score))
}

export class ZZZIndexResp {
  stats: Mys.Index['stats']
  avatar_list: ZZZAvatarBasic[]
  cur_head_icon_url: string
  buddy_list: Buddy[]

  constructor(data: Mys.Index) {
    const { stats, avatar_list, cur_head_icon_url, buddy_list } = data
    this.stats = stats
    this.avatar_list = avatar_list.map(item => new ZZZAvatarBasic(item))
    this.cur_head_icon_url = cur_head_icon_url
    this.buddy_list = buddy_list.map(item => new Buddy(item))
  }

  /** 新版式舆战绩在独立摘要中，旧版只返回当前层数。 */
  get overview() {
    const { achievement_count, hadal_brief, cur_period_zone_layer_count, memory_battlefield, void_front_brief } = this.stats
    const shiyu = hadal_brief?.hadal_ver === 'v1' ? undefined : hadal_brief?.hadal_brief_v2
    const score = shiyu?.score
    const layer = shiyu?.cur_period_zone_layer_count ?? cur_period_zone_layer_count
    const voidScore = void_front_brief?.has_ending_record ? void_front_brief.total_score : undefined
    return [
      { label: '达成成就', value: achievement_count },
      {
        label: '式舆防卫战',
        value: score ?? (layer == null ? undefined : `${layer} 层`),
        rating: shiyu?.rating ? battleRating(shiyu.rating) : undefined,
        full: isFullScore(score, shiyu?.max_score, 150000)
      },
      {
        label: '危局强袭战',
        value: memory_battlefield?.total_score,
        stars: memory_battlefield?.total_star,
        full: isFullScore(memory_battlefield?.total_score, memory_battlefield?.total_max_score, 195000)
      },
      {
        label: '临界推演',
        value: voidScore,
        full: isFullScore(voidScore, void_front_brief?.max_score, 481000, 663000)
      }
    ]
  }

  async get_assets() {
    // 限制首次下载的并发数。单张图片缺失时仍展示其余卡片。
    const roster = [...this.avatar_list, ...this.buddy_list]
    const batchSize = 8
    for (let i = 0; i < roster.length; i += batchSize) {
      await Promise.allSettled(roster.slice(i, i + batchSize).map(item => item.get_assets()))
    }
  }
}
