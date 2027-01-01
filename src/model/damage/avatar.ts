import type { ZZZAvatarInfo } from '#interface'
import type { skill } from './Calculator.js'
import { buff, BuffManager } from './BuffManager.js'
import { fileURLToPath, pathToFileURL } from 'url'
import { elementEnum } from './BuffManager.js'
import settings from '../../lib/settings.js'
import { Calculator } from './Calculator.js'
import { srcPath } from '../../lib/path.js'
import { char } from '../../lib/convert.js'
import chokidar from 'chokidar'
import path from 'path'
import fs from 'fs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDamagePath = path.join(srcPath, 'model', 'damage')
const damagePath = fs.existsSync(srcDamagePath) ? srcDamagePath : __dirname
const prefix = pathToFileURL(damagePath).href

export const charData: {
  [id: string]: {
    skill: { [skillName: string]: number[] }
    buff: { [buffName: string]: number[] }
  }
} = Object.create(null)

export const scoreFnc: {
  [charID: string]: (charData: ZZZAvatarInfo) => [string, { [propID: string]: number }] | undefined
} = Object.create(null)

export type scoreFunction = typeof scoreFnc[string]

/** 角色伤害计算文件默认导出模型 */
export interface CharCalcModel {
  /** 规则名 */
  name: string
  /** 规则作者 */
  author: string
  /**
   * 判断此规则是否生效
   * - 用于加强角色应用新规则
   * - 若皆不符合，选择最后一个规则
   */
  rule?: (avatar: ZZZAvatarInfo) => boolean
  /**
   * 处理函数，用于动态定义`buff`和`skill`
   * - 若同时存在`buffs`或`skills`，会先注册直接导出的buffs和skills，然后调用此函数
   */
  calc?: (buffM: BuffManager, calc: Calculator, avatar: ZZZAvatarInfo) => void
  /** buff列表 */
  buffs: buff[]
  /** 技能列表 */
  skills: skill[]
}

/** 武器伤害计算文件导出模型 */
export interface WeaponCalcModel {
  calc?: (buffM: BuffManager, star: number) => void
  buffs: buff[]
}

/** 套装伤害计算文件导出模型 */
export interface SetCalcModel {
  calc?: (buffM: BuffManager, count: number) => void
  buffs: buff[]
}

const calcFnc: {
  character: {
    [charID: string]: CharCalcModel[]
  }
  weapon: {
    [name: string]: WeaponCalcModel
  }
  set: {
    [name: string]: SetCalcModel
  }
} = {
  character: Object.create(null),
  weapon: Object.create(null),
  set: Object.create(null)
}

async function init() {
  // debug模式下监听文件变化
  const isWatch = await (async () => {
    try {
      // @ts-ignore
      return (await import('../../../../../lib/config/config.js')).default.bot.log_level === 'debug'
    } catch {
      return false
    }
  })()
  await Promise.all(fs.readdirSync(path.join(damagePath, 'character')).filter(v => v !== '模板').map(v => importChar(v, isWatch)))
  for (const type of ['weapon', 'set'] as const) {
    await Promise.all(
      fs.readdirSync(path.join(damagePath, type)).filter(v => v !== '模板.js' && !v.endsWith('_user.js') && v.endsWith('.js'))
        .map(v => importFile(type, v.replace('.js', ''), isWatch))
    )
  }
}

export let damageRevision = 0
function watchFile(path: string, fnc: () => void | Promise<void>) {
  if (!fs.existsSync(path)) return
  const watcher = chokidar.watch(path, {
    awaitWriteFinish: {
      stabilityThreshold: 251
    }
  })
  watcher.on('change', (path) => {
    debug('重载' + path)
    void Promise.resolve().then(fnc).catch(err => logger.error('计算规则重载失败', err)).finally(() => { damageRevision++ })
  })
}

async function importChar(charName: string, isWatch = false) {
  const id = char.aliasToId(charName)
  if (!id) return logger.warn(`未找到角色${charName}的ID`)
  const dir = path.join(damagePath, 'character', charName)
  const getFileName = (name: string, ext: '.js' | '.json') =>
    fs.existsSync(path.join(dir, `${name}_user${ext}`)) ? `${name}_user${ext}` : `${name}${ext}`
  const dataPath = path.join(dir, getFileName('data', '.json'))
  const calcFile = getFileName('calc', '.js')
  const scoreFile = getFileName('score', '.js')
  try {
    const loadCharData = () => {
      if (!fs.existsSync(dataPath)) return
      charData[id] = JSON.parse(fs.readFileSync(dataPath, 'utf8'))
    }
    const calcFilePath = path.join(dir, calcFile)
    const loadCalcJS = async () => {
      if (!fs.existsSync(calcFilePath)) return
      const m = await import(`${prefix}/character/${charName}/${calcFile}?${Date.now()}`)
      if (m.default) {
        if (Array.isArray(m.default)) {
          calcFnc.character[id] = m.default
        } else {
          calcFnc.character[id] = [m.default]
        }
      } else {
        calcFnc.character[id] = [{ ...m }]
      }
      const models = calcFnc.character[id]
      if (!models.every(m => typeof m === 'object' && (m.calc || (m.buffs && m.skills)))) {
        delete calcFnc.character[id]
        throw '伤害计算代码导出格式错误'
      }
      models.forEach(m => {
        const isDefault = calcFile === 'calc.js'
        m.name ??= isDefault ? '默认' : '自定义'
        m.author ??= isDefault ? 'UCPr' : '未知'
      })
    }
    const scoreFilePath = path.join(dir, scoreFile)
    const loadScoreJS = async () => {
      if (!fs.existsSync(scoreFilePath)) return
      const m = await import(`${prefix}/character/${charName}/${scoreFile}?${Date.now()}`)
      const fnc = m.default
      if (!fnc || typeof fnc !== 'function') '评分权重代码导出格式错误'
      scoreFnc[id] = fnc
    }
    if (isWatch) {
      watchFile(dataPath, loadCharData)
      watchFile(calcFilePath, loadCalcJS)
      watchFile(scoreFilePath, loadScoreJS)
    }
    loadCharData()
    await loadCalcJS()
    await loadScoreJS()
  } catch (e) {
    logger.error(`导入角色${charName}计算文件错误:`, e)
  }
}

async function importFile(type: 'weapon' | 'set', name: string, isWatch = false) {
  const defaultFilePath = path.join(damagePath, type, `${name}.js`)
  const userFilePath = path.join(damagePath, type, `${name}_user.js`)
  const isUser = fs.existsSync(userFilePath)
  const filePath = isUser ? userFilePath : defaultFilePath
  try {
    if (isWatch) {
      watchFile(filePath, () => importFile(type, name))
    }
    const m = await import(`${prefix}/${type}/${name}${isUser ? '_user' : ''}.js?${Date.now()}`)
    if (!m.calc && !m.buffs) throw new Error(type + ' Buff计算文件格式错误')
    calcFnc[type][name] = m
  } catch (e) {
    logger.error(`导入${type}/${name}.js错误：`, e)
  }
}

// 首次查询群排名时，确保伤害和自定义评分规则都已加载。
export const damageReady = init()

const weakMapCalc = new WeakMap<ZZZAvatarInfo, Calculator>()

/** 角色计算实例 */
export function avatar_calc(avatar: ZZZAvatarInfo) {
  if (weakMapCalc.has(avatar)) return weakMapCalc.get(avatar)!
  const models = calcFnc.character[avatar.id]
  if (!models) return
  let m: CharCalcModel = models[models.length - 1]
  if (models.length > 1) {
    for (const model of models) {
      if (model.rule && model.rule(avatar)) {
        m = model
        break
      }
    }
  }
  debug(`${avatar.name_mi18n} 伤害计算规则：${m.name} by ${m.author}`)
  const buffM = new BuffManager(avatar)
  const calc = new Calculator(buffM)
  weakMapCalc.set(avatar, calc)
  debug('initial_properties', avatar.initial_properties)
  weapon_buff(avatar.weapon, buffM)
  set_buff(avatar.equip, buffM)
  if (m.buffs) {
    // 预筛选影画buff
    const vaildBuffs = m.buffs.filter(v => v.source ?
      (v.source !== '影画' || typeof v.check !== 'number' || v.check <= avatar.rank) :
      (!/^\d影/.test(v.name) || +v.name[0] <= avatar.rank))
    buffM.new(vaildBuffs)
  }
  if (m.skills) calc.new(m.skills)
  if (m.calc) m.calc(buffM, calc, avatar)
  debug(`Buff*${buffM.buffs.length}：`, buffM.buffs)
  return calc
}

/** 武器加成 */
export function weapon_buff(weapon: ZZZAvatarInfo['weapon'], buffM: BuffManager) {
  const name = weapon?.name
  if (!name) return
  debug('武器：' + name)
  const m = calcFnc.weapon[name]
  if (!m) return
  buffM.default({ name, source: '音擎' })
  if (m.buffs) buffM.new(m.buffs)
  if (m.calc) m.calc(buffM, weapon.star)
  buffM.default({})
}

/** 套装加成 */
export function set_buff(equips: ZZZAvatarInfo['equip'], buffM: BuffManager) {
  if (!equips || equips.length === 0) return
  buffM.default({ name: '', source: '套装' })
  const setCount: { [name: string]: number } = {}
  for (const equip of equips) {
    if (equip.equipment_type == 5) {
      // 属伤加成
      const index = [31503, 31603, 31703, 31803, 32303, 31903].indexOf(equip.main_properties[0].property_id)
      if (index > -1 && elementEnum[index + 200]) {
        // @ts-expect-error
        buffM.new({
          name: '驱动盘5号位',
          type: '增伤',
          value: Number(equip.main_properties[0].base.replace('%', '')) / 100,
          element: elementEnum[index + 200]
        })
      }
    }
    const suit_name = equip.equip_suit.name
    setCount[suit_name] = (setCount[suit_name] || 0) + 1
  }
  buffM.setCount = setCount
  for (const [name, count] of Object.entries(setCount)) {
    if (count < 2) continue
    debug(`套装：${name}*${count}`)
    const m = calcFnc.set[name]
    if (!m) continue
    buffM.default('name', name)
    if (m.buffs) {
      // 预筛选套装buff
      const vaildBuffs = m.buffs.filter(v => (v.source && v.source !== '套装') || typeof v.check !== 'number' || v.check <= count)
      buffM.new(vaildBuffs)
    }
    if (m.calc) m.calc(buffM, count)
  }
  buffM.default({})
}

function debug(...args: any[]) {
  if (!settings.getConfig('config').damage_debug_log) return
  logger.debug(...args)
}