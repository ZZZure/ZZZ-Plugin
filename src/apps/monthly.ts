import { monthlyAlias, monthlyPattern, parseMonthlyQuery } from '../lib/monthlyQuery.js'
import { getMonthlyData } from '../lib/db.js'
import { getMonthly, getMonthlyCollect } from '../lib/monthly.js'
import { rulePrefix } from '../lib/common.js'
import { Monthly } from '../model/monthly.js'
import { ZZZPlugin } from '../lib/plugin.js'
import settings from '../lib/settings.js'
import _ from 'lodash'

export class monthly extends ZZZPlugin {
  constructor() {
    super({
      name: '[ZZZ-Plugin]Monthly',
      dsc: 'zzz monthly',
      event: 'message',
      priority: _.get(settings.getConfig('priority'), 'monthly', 70),
      rule: [
        {
          reg: `${rulePrefix}${monthlyPattern}`,
          fnc: 'monthly'
        },
        {
          reg: `${rulePrefix}${monthlyAlias}统计$`,
          fnc: 'monthlyCollect'
        }
      ]
    })
  }

  async monthly() {
    const query = parseMonthlyQuery(this.parseMsgPrefix())
    if (typeof query === 'string') return this.reply(query)

    let report
    let profile = {}
    if (query.localOnly) {
      this.e.game = 'zzz'
      const uid = await this.getUID()
      report = getMonthlyData(uid).find(item => item?.data_month === query.key && item.month_data)
      if (!report) {
        return this.reply(`本地未保存${query.label}的月报，米游社仅可查询本月及前两个月。`)
      }
      profile = { player: { nickname: report.role_info?.nickname, game_uid: uid, region_name: '本地记录' } }
    } else {
      const { api, deviceFp } = await this.getAPI()
      await this.getPlayerInfo()
      report = await getMonthly(api, deviceFp, query.key).catch((e: Error) => {
        this.reply(e.message)
        throw e
      })
    }
    if (!report) return this.reply('获取月报数据失败，请检查日期是否正确')
    if (!report.month_data) return this.reply('月报数据为空')
    const finalData = { ...profile, monthly: new Monthly(report) }
    await this.render('monthly/index.html', finalData, { scale: ZZZPlugin.widePageScale, waitUntil: 'load' })
  }

  async monthlyCollect() {
    const { api, deviceFp } = await this.getAPI()
    await this.getPlayerInfo()
    const collect = await getMonthlyCollect(
      api,
      deviceFp
    ).catch((e: Error) => {
      this.reply(e.message)
      throw e
    })

    if (!collect) {
      return this.reply('获取月报数据失败')
    }

    const collectData = collect.map(item => new Monthly(item))

    const start = collectData[collectData.length - 1]?.query_full_date

    const end = collectData[0]?.query_full_date

    const total = {
      poly: collectData.reduce(
        (acc, cur) => acc + cur.month_data.overview.poly,
        0
      ),
      tape: collectData.reduce(
        (acc, cur) => acc + cur.month_data.overview.tape,
        0
      ),
      boopon: collectData.reduce(
        (acc, cur) => acc + cur.month_data.overview.boopon,
        0
      )
    }

    const finalData = {
      collect: collectData,
      range: `${start}～${end}`,
      total
    }

    await this.render('monthly/collect.html', finalData)
  }
}
