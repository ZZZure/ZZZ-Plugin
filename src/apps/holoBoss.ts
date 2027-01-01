import { simulation } from '../lib/challenge.js'
import { showBattle } from '../lib/challengeView.js'
import { registerActivityRank } from '../lib/rank.js'
import { rulePrefix } from '../lib/common.js'
import { getHoloBossData, saveHoloBossData } from '../lib/db.js'
import { ZZZPlugin } from '../lib/plugin.js'
import settings from '../lib/settings.js'

export class holoBoss extends ZZZPlugin {
  constructor() {
    super({
      name: '[ZZZ-Plugin]holoBoss',
      dsc: 'zzz拟境湮灭战',
      event: 'message',
      priority: settings.getConfig('priority')?.holoBoss ?? 70,
      rule: [
        {
          reg: `${rulePrefix}(上期|往期)?(拟境湮灭战|拟境|湮灭|湮灭战)$`,
          fnc: 'holoBoss'
        }
      ]
    })
  }

  async holoBoss() {
    const { api, deviceFp, uid } = await this.getAPI()
    await this.getPlayerInfo()
    const isPeriod = /上期|往期/.test(this.e.msg)
    const method = isPeriod ? 'zzzHoloBossPeriod' : 'zzzHoloBoss'
    const holoBossData = await api.getFinalData(method, {
      deviceFp
    }).catch((e: Error) => {
      this.reply(e.message)
      throw e
    })
    if (!holoBossData?.unlock || !holoBossData?.list?.length) {
      return this.reply('没有拟境湮灭战数据')
    }
    const userRankAllowed = isPeriod ? null : await registerActivityRank(this, uid, 'HOLO_BOSS', () => {
      const oldData = getHoloBossData(uid)
      let shouldSave = false
      const nowSec = Math.floor(Date.now() / 1000)

      if (!oldData?.result) {
        shouldSave = true
      } else {
        // 比较赛季
        const oldStartTime = oldData.result.start_time
        const newStartTime = holoBossData.start_time
        const isSameSeason = oldStartTime && newStartTime &&
          oldStartTime.year === newStartTime.year &&
          oldStartTime.month === newStartTime.month &&
          oldStartTime.day === newStartTime.day &&
          oldStartTime.hour === newStartTime.hour

        if (!isSameSeason) {
          shouldSave = true
        } else {
          // 计算新旧战绩的星数和用时
          const newStars = (holoBossData.list || []).reduce((sum, item) => sum + (item?.star || 0), 0)
          const newTimeSec = (holoBossData.list || []).reduce((sum, item) => sum + (item?.challenge_time?.minute || 0) * 60 + (item?.challenge_time?.second || 0), 0)
          const newNoInjured = (holoBossData.list || []).reduce((sum, item) => sum + (item?.boss?.medal?.is_no_injured ? 1 : 0), 0)

          const oldStars = (oldData.result?.list || []).reduce((sum, item) => sum + (item?.star || 0), 0)
          const oldTimeSec = (oldData.result?.list || []).reduce((sum, item) => sum + (item?.challenge_time?.minute || 0) * 60 + (item?.challenge_time?.second || 0), 0)
          const oldNoInjured = (oldData.result?.list || []).reduce((sum, item) => sum + (item?.boss?.medal?.is_no_injured ? 1 : 0), 0)

          // 取最优成绩：一定要更优才有资格覆盖
          if (newStars > oldStars) {
            shouldSave = true
          } else if (newStars === oldStars && newTimeSec < oldTimeSec) {
            shouldSave = true
          } else if (newStars === oldStars && newTimeSec === oldTimeSec && newNoInjured > oldNoInjured) {
            shouldSave = true
          }
        }
      }

      // 保留当期最佳成绩时，本群仍可登记，不改写首次达成时间。
      return !shouldSave || saveHoloBossData(uid, {
        player: this.e.playerCard!,
        result: holoBossData,
        updateTime: nowSec
      })
    })
    return showBattle(this, simulation(holoBossData), !!isPeriod, userRankAllowed)
  }
}
