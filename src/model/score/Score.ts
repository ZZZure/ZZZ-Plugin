import type { ZZZAvatarInfo } from '#interface'
import type { Equip } from '../equip.ts'
import { baseValueData, formatScoreWeight } from '../../lib/score.js'
import { rarityEnum, professionEnum } from '../damage/BuffManager.js'
import { idToName } from '../../lib/convert/property.js'
import { getMapData } from '../../utils/file.js'
import { scoreFnc } from '../damage/avatar.js'
import settings from '../../lib/settings.js'
import { char } from '../../lib/convert.js'
import { getCritValue } from './critValue.js'

export type Weight = { [propID: string]: number }

const equipScore = getMapData('EquipScore', false)
for (const charName in equipScore) {
  const charID = +charName || char.aliasToId(charName)
  if (!charID) {
    logger.warn(`驱动盘评分：未找到角色${charName}的角色ID`)
    delete equipScore[charName]
    continue
  }
  equipScore[charID] = equipScore[charName]
  delete equipScore[charName]
}
/** 主词条可能属性 */
const mainStats = getMapData('EquipMainStats')
/** 副词条可能属性 */
const subStats = Object.keys(baseValueData).map(Number)

export default class Score {
  protected equip: Equip
  /** 词条权重 */
  protected weight: Weight
  /** 驱动盘n号位 */
  protected partition: number
  /** 用户主词条 */
  protected userMainStat: number
  constructor(equip: Equip, weight: Weight) {
    this.equip = equip
    this.weight = weight
    this.partition = this.equip.equipment_type
    this.userMainStat = this.equip.main_properties[0].property_id
  }

  protected debug(...args: any[]) {
    if (!settings.getConfig('config').score_debug_log) return
    logger.debug(...args)
  }

  /** 等级系数 */
  get_level_multiplier() {
    return (0.25 + +this.equip.level * 0.05) || 1
  }

  /** 品质系数 */
  get_rarity_multiplier() {
    switch (rarityEnum[this.equip.rarity as keyof typeof rarityEnum]) {
      case rarityEnum.S:
        return 1
      case rarityEnum.A:
        return 2 / 3
      case rarityEnum.B:
        return 1 / 3
      default:
        return 1
    }
  }

  /** 理论最大词条数 */
  get_max_count() {
    /** 权重最大的4个副词条 */
    const subMaxStats = subStats
      .filter(p => p !== this.userMainStat && this.weight[p])
      .sort((a, b) => this.weight[b] - this.weight[a]).slice(0, 4)
    if (!subMaxStats.length) return 0
    this.debug(`[${this.partition}号位]理论副词条：` + subMaxStats.map(idToName).reduce((a, p, i) => a + `${p}*${this.weight[subMaxStats[i]].toFixed(2)} `, ''))
    let count = this.weight[subMaxStats[0]] * 6 // 权重最大副词条强化五次
    subMaxStats.slice(1).forEach(p => count += this.weight[p] || 0) // 其他词条各计入一次
    this.debug(`[${this.partition}号位]理论词条数：${logger.blue(count)}`)
    return count
  }

  /** 实际词条数 */
  get_actual_count() {
    let count = 0
    for (const prop of this.equip.properties) {
      const propID = prop.property_id
      const weight = this.weight[propID]
      if (weight) {
        this.debug(`[${this.partition}号位]实际副词条：${idToName(propID)} ${logger.green(prop.count + 1)}*${weight}`)
        count += weight * (prop.count + 1)
      }
    }
    this.debug(`[${this.partition}号位]实际词条数：${logger.blue(count)}`)
    return count
  }

  /** 计算驱动盘得分 */
  get_score() {
    const rarity_multiplier = this.get_rarity_multiplier()
    const level_multiplier = this.get_level_multiplier()
    const actual_count = this.get_actual_count()
    const max_count = this.get_max_count()
    if (max_count === 0) return 0
    // 123号位
    if (this.partition <= 3) {
      const min_score = 12 * level_multiplier * rarity_multiplier
      if (actual_count === 0) {
        // 1…1个有效副词条都没有吗？真是拿你没办法呢~给点主词条的分吧~❤️杂鱼~❤️杂鱼~❤️
        return min_score
      }
      const score = actual_count / max_count * level_multiplier * rarity_multiplier * 55
      this.debug(`[${this.partition}号位] ${logger.magenta(`${actual_count} / ${max_count} * ${level_multiplier} * ${rarity_multiplier} * 55 = ${score}`)}`)
      return Math.max(score, min_score)
    }
    // 456号位
    const mainMaxStat = mainStats[this.partition]
      .filter(p => this.weight[p])
      .sort((a, b) => this.weight[b] - this.weight[a])[0]
    const mainScore = mainMaxStat ? 12 * (this.weight[this.userMainStat] || 0) / this.weight[mainMaxStat] : 12
    const subScore = actual_count / max_count * 43
    const score = (mainScore + subScore) * level_multiplier * rarity_multiplier
    this.debug(`[${this.partition}号位] ${logger.magenta(`(${mainScore} + ${subScore}) * ${level_multiplier} * ${rarity_multiplier} = ${score}`)}`)
    return score
  }

  static main(equip: Equip, weight: Weight) {
    try {
      return new Score(equip, weight).get_score()
    } catch (err) {
      logger.error('角色驱动盘评分计算错误：', err)
      return 0
    }
  }

  static getFinalWeight(avatar: ZZZAvatarInfo): [name: string, Weight] {
    let def_weight = equipScore[avatar.id]
    // 无预设权重（新角色），选择相应基本规则
    if (!def_weight) {
      switch (avatar.avatar_profession) {
        case professionEnum.强攻:
          def_weight = ['主C·双爆']
          break
        case professionEnum.击破:
          def_weight = ['冲击·双爆', '冲击·攻击', '冲击·异常']
          break
        case professionEnum.异常:
          def_weight = ['主C·异常', '辅助·异常']
          break
        case professionEnum.支援:
        case professionEnum.防护:
          def_weight = ['辅助·双爆', '辅助·异常']
          break
        case professionEnum.命破:
          def_weight = ['命破·双爆']
          break
        case professionEnum.锋御:
          def_weight = ['锋御·双爆']
          break
      }
    }
    /** 选择第一个符合条件的规则，若皆不符合则选择第一个有效规则 */
    const delRules = (rules: string[]) => {
      if (rules.length === 1) {
        rule_name = rules[0]
        final_weight = predefinedWeights[rules[0]]?.value
      } else {
        for (const name of rules) {
          if (predefinedWeights[name]?.rule(avatar)) {
            rule_name = name
            final_weight = predefinedWeights[name].value
            break
          }
        }
        if (!final_weight) {
          for (const name of rules) {
            if (predefinedWeights[name]) {
              rule_name = name
              final_weight = predefinedWeights[name].value
              break
            }
          }
        }
      }
      final_weight = { ...final_weight }
    }
    let rule_name = '默认', final_weight: Weight | undefined
    if (Array.isArray(def_weight)) {
      delRules(def_weight)
    } else if (def_weight?.rules) {
      const { rules, ...rest } = def_weight
      delRules(rules)
      if (Object.keys(rest).length) {
        rule_name += '·改'
        Object.assign(final_weight!, rest)
      }
    } else {
      final_weight = def_weight
    }
    // console.log(avatar.name_mi18n, 'default_final_weight', final_weight)
    final_weight = formatScoreWeight(final_weight!, avatar.id)
    const calc_weight = scoreFnc[avatar.id] && scoreFnc[avatar.id](avatar)
    if (calc_weight) {
      rule_name = calc_weight[0]
      final_weight = { ...final_weight, ...formatScoreWeight(calc_weight[1], avatar.id) }
    }
    // 小生命、小攻击、小防御动态映射为大生命、大攻击、大防御相对于基础属性的等效权重
    for (const [small, big, name] of [[11103, 11102, 'HP'], [12103, 12102, 'ATK'], [13103, 13102, 'DEF']] as const) {
      if (final_weight[big]) {
        final_weight[small] ??= +(baseValueData[small] * 100 / (baseValueData[big] * avatar.base_properties[name]) * final_weight[big]).toFixed(2)
      }
    }
    // console.log(avatar.name_mi18n, rule_name, final_weight)
    return [rule_name, final_weight]
  }

}

/** 预设权重规则 */
const predefinedWeights: Record<string, {
  rule: (avatar: ZZZAvatarInfo) => boolean,
  value: Record<string, number>
}> = {
  主C·双爆: {
    rule: (avatar) => {
      const { ATK, CRITRate, CRITDMG, AnomalyMastery, AnomalyProficiency } = avatar.initial_properties
      return ATK > 2400 && getCritValue(CRITRate, CRITDMG) >= 2.2 && AnomalyMastery < 150 && AnomalyProficiency < 200
    },
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 0.75,
      "防御力百分比": 0,
      "冲击力": 0,
      "暴击率": 1,
      "暴击伤害": 1,
      "穿透率": 1,
      "穿透值": 0.25,
      "能量自动回复": 0,
      "异常精通": 0,
      "异常掌控": 0,
      "属性伤害加成": 1
    }
  },
  主C·异常: {
    rule: (avatar) => {
      const { ATK, CRITRate, CRITDMG, AnomalyMastery, AnomalyProficiency } = avatar.initial_properties
      if (getCritValue(CRITRate, CRITDMG) >= 2) return false
      if (ATK < 2400) return false
      if (AnomalyMastery >= 180 && AnomalyProficiency >= 200) return true
      if (AnomalyMastery >= 120 && AnomalyProficiency >= 300) return true
      if (AnomalyMastery >= 150 && AnomalyProficiency >= 250) return true
      return false
    },
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 0.75,
      "防御力百分比": 0,
      "冲击力": 0,
      "暴击率": 0,
      "暴击伤害": 0,
      "穿透率": 1,
      "穿透值": 0.25,
      "能量自动回复": 0,
      "异常精通": 1,
      "异常掌控": 1,
      "属性伤害加成": 1
    }
  },
  命破·双爆: {
    rule: (avatar) => {
      return true
    },
    value: {
      "生命值百分比": 0.5,
      "攻击力百分比": 0.25,
      "防御力百分比": 0,
      "冲击力": 0,
      "暴击率": 1,
      "暴击伤害": 1,
      "穿透率": 0,
      "穿透值": 0,
      "能量自动回复": 0,
      "异常精通": 0,
      "异常掌控": 0,
      "属性伤害加成": 1
    }
  },
  锋御·双爆: {
    rule: () => true,
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 0,
      "防御力百分比": 1,
      "冲击力": 0,
      "暴击率": 1,
      "暴击伤害": 0.75,
      "穿透率": 1,
      "穿透值": 0.3,
      "能量自动回复": 0,
      "异常精通": 0,
      "异常掌控": 0,
      "属性伤害加成": 1
    }
  },
  辅助·双爆: {
    rule: (avatar) => {
      const { CRITRate, CRITDMG, AnomalyProficiency } = avatar.initial_properties
      return getCritValue(CRITRate, CRITDMG) >= 1.5 && AnomalyProficiency < 200
    },
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 0.75,
      "防御力百分比": 0,
      "冲击力": 0,
      "暴击率": 1,
      "暴击伤害": 1,
      "穿透率": 0.75,
      "穿透值": 0.25,
      "能量自动回复": 1,
      "异常精通": 0,
      "异常掌控": 0,
      "属性伤害加成": 1
    }
  },
  辅助·攻击: {
    rule: (avatar) => {
      const { CRITRate, CRITDMG } = avatar.initial_properties
      return getCritValue(CRITRate, CRITDMG) >= 1.5
    },
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 1,
      "防御力百分比": 0,
      "冲击力": 0,
      "暴击率": 1,
      "暴击伤害": 0.75,
      "穿透率": 0.75,
      "穿透值": 0.25,
      "能量自动回复": 1,
      "异常精通": 0,
      "异常掌控": 0,
      "属性伤害加成": 1
    }
  },
  辅助·异常: {
    rule: (avatar) => {
      const { CRITRate, CRITDMG, AnomalyProficiency } = avatar.initial_properties
      return getCritValue(CRITRate, CRITDMG) < 2 && AnomalyProficiency >= 200
    },
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 0.75,
      "防御力百分比": 0,
      "冲击力": 0,
      "暴击率": 0,
      "暴击伤害": 0,
      "穿透率": 0.75,
      "穿透值": 0.25,
      "能量自动回复": 1,
      "异常精通": 1,
      "异常掌控": 1,
      "属性伤害加成": 1
    }
  },
  冲击·双爆: {
    rule: (avatar) => {
      const { CRITRate, CRITDMG, AnomalyMastery, AnomalyProficiency } = avatar.initial_properties
      return getCritValue(CRITRate, CRITDMG) >= 1.5 && AnomalyMastery < 150 && AnomalyProficiency < 200
    },
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 0.75,
      "防御力百分比": 0,
      "冲击力": 1,
      "暴击率": 1,
      "暴击伤害": 1,
      "穿透率": 0.75,
      "穿透值": 0.25,
      "能量自动回复": 1,
      "异常精通": 0,
      "异常掌控": 0,
      "属性伤害加成": 1
    }
  },
  冲击·攻击: {
    rule: (avatar) => {
      const { ATK, CRITRate, CRITDMG, AnomalyMastery, AnomalyProficiency } = avatar.initial_properties
      return ATK > 2000 && getCritValue(CRITRate, CRITDMG) >= 1 && AnomalyMastery < 150 && AnomalyProficiency < 200
    },
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 1,
      "防御力百分比": 0,
      "冲击力": 1,
      "暴击率": 1,
      "暴击伤害": 0.75,
      "穿透率": 0.75,
      "穿透值": 0.25,
      "能量自动回复": 1,
      "异常精通": 0,
      "异常掌控": 0,
      "属性伤害加成": 1
    }
  },
  冲击·异常: {
    rule: (avatar) => {
      const { CRITRate, CRITDMG, AnomalyMastery, AnomalyProficiency } = avatar.initial_properties
      return getCritValue(CRITRate, CRITDMG) < 2 && (AnomalyMastery >= 150 || AnomalyProficiency >= 200)
    },
    value: {
      "生命值百分比": 0,
      "攻击力百分比": 0.75,
      "防御力百分比": 0,
      "冲击力": 1,
      "暴击率": 0,
      "暴击伤害": 0,
      "穿透率": 0.75,
      "穿透值": 0.25,
      "能量自动回复": 1,
      "异常精通": 1,
      "异常掌控": 1,
      "属性伤害加成": 1
    }
  },
}