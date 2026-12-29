import type { Nanoka } from '#interface'
import { parseRichText as parseSkillText } from './richText.js'
import { skillMoves, type SkillMove } from './skill.js'
import { getNanokaUI, getSquareAvatar } from '../../lib/download.js'

class Stats {
  Armor: number
  ArmorGrowth: number
  Attack: number
  AttackGrowth: number
  AvatarPieceId: number
  BreakStun: number
  Crit: number
  CritDamage: number
  CritDmgRes: number
  CritRes: number
  Defence: number
  DefenceGrowth: number
  ElementAbnormalPower: number
  ElementMystery: number
  Endurance: number
  HpGrowth: number
  HpMax: number
  PenDelta: number
  PenRate: number
  Rbl: number
  RblCorrectionFactor: number
  RblProbability: number
  Shield: number
  ShieldGrowth: number
  SpBarPoint: number
  SpRecover: number
  Stun: number
  Tags: string[]

  constructor(data: Nanoka.PartnerData['stats']) {
    this.Armor = data.armor
    this.ArmorGrowth = data.armor_growth
    this.Attack = data.attack
    this.AttackGrowth = data.attack_growth
    this.AvatarPieceId = data.avatar_piece_id
    this.BreakStun = data.break_stun
    this.Crit = data.crit
    this.CritDamage = data.crit_damage
    this.CritDmgRes = data.crit_dmg_res
    this.CritRes = data.crit_res
    this.Defence = data.defence
    this.DefenceGrowth = data.defence_growth
    this.ElementAbnormalPower = data.element_abnormal_power
    this.ElementMystery = data.element_mystery
    this.Endurance = data.endurance
    this.HpGrowth = data.hp_growth
    this.HpMax = data.hp_max
    this.PenDelta = data.pen_delta
    this.PenRate = data.pen_rate
    this.Rbl = data.rbl
    this.RblCorrectionFactor = data.rbl_correction_factor
    this.RblProbability = data.rbl_probability
    this.Shield = data.shield
    this.ShieldGrowth = data.shield_growth
    this.SpBarPoint = data.sp_bar_point
    this.SpRecover = data.sp_recover
    this.Stun = data.stun
    this.Tags = data.tags
  }
}

class Level {
  HpMax: number
  Attack: number
  Defence: number
  LevelMax: number
  LevelMin: number
  Materials: {
    [key: string]: number
  }

  constructor(data: Nanoka.PartnerData['level'][string]) {
    this.HpMax = data.hp_max
    this.Attack = data.attack
    this.Defence = data.defence
    this.LevelMax = data.level_max
    this.LevelMin = data.level_min
    this.Materials = data.materials
  }
}

class ExtraLevel {
  MaxLevel: number
  Extra: { [key: string]: Part4 }

  constructor(data: Nanoka.PartnerData['extra_level'][string]) {
    this.MaxLevel = data.max_level
    this.Extra = {}
    for (const [key, value] of Object.entries(data.extra)) {
      this.Extra[key] = {
        Prop: value.prop,
        Name: value.name,
        Format: value.format,
        Value: value.value,
      }
    }
  }
}

interface Part4 {
  Prop: number
  Name: string
  Format: string
  Value?: number
  Icon?: string
}

class PartnerInfo {
  Birthday: string
  FullName: string
  Gender: string
  IconPath: string
  ImpressionF: string
  ImpressionM: string
  Name: string
  OutlookDesc: string
  ProfileDesc: string
  Race: string
  RoleIcon: string
  Stature: string
  UnlockCondition: string[]

  constructor(data: Nanoka.PartnerData['partner_info']) {
    this.Birthday = data.birthday
    this.FullName = data.full_name
    this.Gender = data.gender
    this.IconPath = data.icon_path
    this.ImpressionF = data.impression_f
    this.ImpressionM = data.impression_m
    this.Name = data.name
    this.OutlookDesc = data.outlook_desc
    this.ProfileDesc = data.profile_desc
    this.Race = data.race
    this.RoleIcon = data.role_icon
    this.Stature = data.stature
    this.UnlockCondition = data.unlock_condition
  }
}

const parseRichText = (text: string) => {
  return '<div class="line">' +
    text
      .replace(
        /<IconMap:Icon_(\w+)>/g,
        '<span class="skill-icon $1"></span>'
      )
      .replace(
        /<color=#(\w+?)>(.+?)<\/color>/g,
        '<span style="color:#$1"><strong>$2</strong></span>'
      )
      .split('\n')
      .join('</div><div class="line">') +
    '</div>'
}

class SkillDetail {
  Description: Nanoka.PartnerData['skill']['basic']['description']
  Material: { [key: string]: { [key: string]: number } }
  level: number
  moves: SkillMove[] = []

  constructor(data: Nanoka.PartnerData['skill']['basic']) {
    this.Description = data.description
    this.Material = data.material
  }

  getDetailData(level = 12) {
    this.level = level
    this.moves = skillMoves(this.Description, level)
    return this.moves
  }
}

class Skill {
  Basic: SkillDetail
  Dodge: SkillDetail
  Special: SkillDetail
  Chain: SkillDetail
  Assist: SkillDetail

  constructor(data: Nanoka.PartnerData['skill']) {
    this.Basic = new SkillDetail(data.basic)
    this.Dodge = new SkillDetail(data.dodge)
    this.Special = new SkillDetail(data.special)
    this.Chain = new SkillDetail(data.chain)
    this.Assist = new SkillDetail(data.assist)
  }

  getSkillData(skill: keyof Nanoka.PartnerData['skill'], level = 12) {
    return this[skill === 'basic' ? 'Basic' :
      skill === 'dodge' ? 'Dodge' :
        skill === 'assist' ? 'Assist' :
          skill === 'special' ? 'Special' : 'Chain'].getDetailData(level)
  }

  getAllSkillData(levels: {
    BasicLevel?: number
    DodgeLevel?: number
    AssistLevel?: number
    SpecialLevel?: number
    ChainLevel?: number
  }) {
    const {
      BasicLevel = 12,
      DodgeLevel = 12,
      AssistLevel = 12,
      SpecialLevel = 12,
      ChainLevel = 12,
    } = levels

    return {
      Basic: this.getSkillData('basic', BasicLevel),
      Dodge: this.getSkillData('dodge', DodgeLevel),
      Assist: this.getSkillData('assist', AssistLevel),
      Special: this.getSkillData('special', SpecialLevel),
      Chain: this.getSkillData('chain', ChainLevel),
    }
  }
}

class PassiveLevel {
  Level: number
  Id: number
  Name: string[]
  Desc: string[]
  description: string[]

  constructor(data: Nanoka.PartnerData['passive']['level'][string]) {
    this.Level = data.level
    this.Id = data.id
    this.Name = data.name
    this.Desc = data.desc
    this.description = data.desc.map(item => parseSkillText(item))
  }
}

class Passive {
  Level: {
    [level: number]: PassiveLevel
  }
  Materials: { [key: string]: { [key: string]: number } }
  _level: number
  currentLevel: PassiveLevel | null

  constructor(data: Nanoka.PartnerData['passive']) {
    this.Level = {}
    this.Materials = data.materials
    this._level = 0
    this.currentLevel = null

    for (const value of Object.values(data.level)) {
      this.Level[value.level - 1] = new PassiveLevel(value)
    }
  }

  getPassiveData(level = 6) {
    this._level = +level
    this.currentLevel = this.Level[this._level] || null
    return this.currentLevel
  }
}

class TalentLevel {
  Level: number
  Name: string
  Desc: string
  Desc2: string
  description: string
  description2: string

  constructor(data: Nanoka.PartnerData['talent'][string]) {
    this.Level = data.level
    this.Name = data.name
    this.Desc = data.desc
    this.Desc2 = data.desc2

    this.description = this.Desc ? parseRichText(this.Desc) : ''
    this.description2 = this.Desc2 ? parseRichText(this.Desc2) : ''
  }
}

export class Character {
  Id: number
  Icon: string
  Name: string
  CodeName: string
  Rarity: number
  WeaponType: { [profession_id: string]: string }
  ElementType: { [element_id: string]: string }
  SpecialElement?: string
  HitType: { [hit_id: string]: string }
  Camp: { [id: string]: string }
  Gender: number
  PartnerInfo: PartnerInfo
  Stats: Stats
  Level: { [level: string]: Level }
  ExtraLevel: { [extra_level: string]: ExtraLevel }
  Talent: TalentLevel[]
  Skill: Skill
  Passive: Passive
  square_icon: string | null
  cinema_image: string | null

  constructor(data: Nanoka.PartnerData) {
    this.Id = data.id
    this.Icon = data.icon
    this.Name = data.name
    this.CodeName = data.code_name
    this.Rarity = data.rarity
    this.WeaponType = data.weapon_type
    this.ElementType = data.element_type
    this.SpecialElement = data.special_element_type?.name
    this.HitType = data.hit_type
    this.Camp = data.camp
    this.Gender = data.gender
    this.PartnerInfo = new PartnerInfo(data.partner_info)
    this.Stats = new Stats(data.stats)
    this.Level = {}
    this.ExtraLevel = {}
    this.Talent = []
    this.square_icon = null
    this.cinema_image = null

    for (const [key, value] of Object.entries(data.level)) {
      this.Level[key] = new Level(value)
    }
    for (const [key, value] of Object.entries(data.extra_level)) {
      this.ExtraLevel[key] = new ExtraLevel(value)
    }

    this.Skill = new Skill(data.skill)
    this.Passive = new Passive(data.passive)

    for (const value of Object.values(data.talent)) {
      this.Talent.push(new TalentLevel(value))
    }
  }

  async get_assets(withCinema = true) {
    this.square_icon = await getSquareAvatar(this.Id).catch(() => null)
    if (withCinema) await this.get_cinema_assets()
  }

  async get_cinema_assets() {
    const result = await getNanokaUI(`Mindscape_${this.Id}_3.webp`)
    this.cinema_image = result
  }
}
