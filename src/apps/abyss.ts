import { defense } from '../lib/challenge.js'
import { showBattle } from '../lib/challengeView.js'
import { isGroupRankAllowed, isUserRankAllowed, addUserToGroupRank, setUidAndQQ } from '../lib/rank.js'
import { rulePrefix } from '../lib/common.js'
import { saveAbyssData } from '../lib/db.js'
import { ZZZPlugin } from '../lib/plugin.js'
import settings from '../lib/settings.js'

export class Abyss extends ZZZPlugin {
  isGroupRankAllowed: typeof isGroupRankAllowed

  constructor() {
    super({
      name: '[ZZZ-Plugin]abyss',
      dsc: 'zzz式舆防卫战',
      event: 'message',
      priority: settings.getConfig('priority')?.abyss ?? 70,
      rule: [
        {
          reg: `${rulePrefix}(上期|往期)?(式舆防卫战|式舆|深渊|防卫战|防卫)$`,
          fnc: 'abyss'
        }
      ]
    })
    this.isGroupRankAllowed = isGroupRankAllowed
  }

  async abyss() {
    const { api, deviceFp } = await this.getAPI()
    await this.getPlayerInfo()
    const isPeriod = /上期|往期/.test(this.e.msg)
    const method = isPeriod ? 'zzzChallengePeriod' : 'zzzChallenge'
    const abyssData = await api.getFinalData(method, {
      deviceFp,
    }).catch((e: Error) => {
      this.reply(e.message)
      throw e
    })
    if (abyssData?.hadal_ver !== 'v2') {
      return this.reply('式舆防卫战数据不是最新版本，可能为之前的深渊')
    }
    const data = abyssData?.hadal_info_v2
    if ((['fitfh', 'fourth', 'third', 'second', 'first'] as const).every(layer => !data?.[`${layer}_layer_detail`])) {
      return this.reply('式舆防卫战数据为空')
    }
    // 持久化到文件
    const rank_type = 'ABYSS'
    const uid = await this.getUID()
    let userRankAllowed: boolean | null = null
    if (!isPeriod && uid && this.isGroupRankAllowed()) {
      if (this.e?.group_id) {
        await addUserToGroupRank(rank_type, uid, this.e.group_id)
        await setUidAndQQ(this.e.group_id, uid, this.queryUserId)
        userRankAllowed = !!(await isUserRankAllowed(rank_type, uid, this.e.group_id))
      }

      // 存记录的时候先不管 userRankAllowed
      saveAbyssData(uid, {
        player: this.e.playerCard!,
        result: abyssData
      })
    }
    return showBattle(this, defense(abyssData), !!isPeriod, userRankAllowed)
  }
}
