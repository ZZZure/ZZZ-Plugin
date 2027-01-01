import { isGroupRankAllowed, isUserRankAllowed, addUserToGroupRank, setUidAndQQ } from '../lib/rank.js'
import { saveCurtainData } from '../lib/db.js'
import { opening } from '../lib/challenge.js'
import { showBattle } from '../lib/challengeView.js'
import { rulePrefix } from '../lib/common.js'
import { ZZZPlugin } from '../lib/plugin.js'
import settings from '../lib/settings.js'

export class voidFrontBattlePeriod extends ZZZPlugin {
  constructor() {
    super({
      name: '[ZZZ-Plugin]voidFrontBattlePeriod',
      dsc: 'zzz启幕编演',
      event: 'message',
      priority: settings.getConfig('priority')?.voidFrontBattlePeriod ?? 70,
      rule: [
        {
          reg: `${rulePrefix}(上期|往期)?(启幕编演|启幕|编演)$`,
          fnc: 'voidFrontBattlePeriod',
        },
      ],
    })
  }

  async voidFrontBattlePeriod() {
    const { api, deviceFp } = await this.getAPI()
    await this.getPlayerInfo()
    const isPeriod = Boolean(this.e.msg.match('(上期|往期)'))
    const method = isPeriod ? 'zzzVoidFrontBattlePeriodDetailPeriod' : 'zzzVoidFrontBattlePeriodDetail'
    const periodData = await api
      .getFinalData(method, {
        deviceFp,
      })
      .catch((e: Error) => {
        this.reply(e.message)
        throw e
      })

    if (!periodData?.has_detail_record) {
      return this.reply('没有启幕编演数据')
    }

    const group = this.e.group_id
    let userRankAllowed: boolean | null = null
    if (!isPeriod && group && !this.e.isPrivate && isGroupRankAllowed.call(this) && Number(periodData.total_score) > 0) {
      const uid = await this.getUID()
      if (uid && saveCurtainData(uid, {
        player: this.e.playerCard!, result: periodData, updateTime: Math.floor(Date.now() / 1000)
      })) {
        await addUserToGroupRank('CURTAIN', uid, group)
        await setUidAndQQ(group, uid, this.queryUserId)
        userRankAllowed = !!(await isUserRankAllowed('CURTAIN', uid, group))
      }
    }

    return showBattle(this, opening(periodData), !!isPeriod, userRankAllowed)
  }
}
