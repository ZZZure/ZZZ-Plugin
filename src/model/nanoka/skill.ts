import { parseRichText, skillText } from './richText.js'

type Values = Record<string, unknown>
interface SkillParam {
  name: string
  desc: string
  param?: Record<string, Values>
}
interface SkillDescription {
  name: string
  desc?: string
  param?: SkillParam[]
}

type RateRow = {
  label: string
  damage?: string
  stun?: string
  energy: number
  decibels: number
  buildup: number
}

export interface SkillMove {
  name: string
  instructions: string[]
  rows: RateRow[]
  extras: { label: string, value: string }[]
}

// 数据中同一段攻击会分别给出伤害和失衡，其他三项在两条记录中重复。
function numberOf(data: Values, key: string) {
  const legacy = key.replace(/(^|_)(\w)/g, (_, prefix, letter: string) => letter.toUpperCase())
  const value = Number(data[key] ?? data[legacy])
  return Number.isFinite(value) ? value : 0
}

// 多段倍率可能由多条技能数据相加，或带每段的乘除系数。只解析技能 ID 和数字系数。
function skillTerms(formula: string, params: Record<string, Values>) {
  const terms: { stats: Values, factor: number }[] = []
  for (const part of formula.split('+')) {
    const match = /^@(\d+)((?:[*/]\d+(?:\.\d+)?)*)$/.exec(part)
    if (!match || !params[match[1]]) return
    let factor = 1
    for (const [, op, n] of match[2].matchAll(/([*/])(\d+(?:\.\d+)?)/g)) {
      factor = op === '*' ? factor * Number(n) : factor / Number(n)
    }
    if (!Number.isFinite(factor)) return
    terms.push({ stats: params[match[1]], factor })
  }
  return terms
}

function addRates(move: SkillMove, params: SkillParam[], level: number) {
  const stages = new Map<string, RateRow>()
  for (const { name, desc, param } of params) {
    const first = param && Object.values(param)[0]
    if (!first) {
      move.extras.push({ label: name, value: skillText(desc, level) })
      continue
    }
    const formula = desc.replace(/\{Skill:(\d+),\s*Prop:\d+\}/g, '@$1').replace(/[{}\s]/g, '')
    const terms = skillTerms(formula, param) ?? [{ stats: first, factor: 1 }]
    const total = (key: string, divisor: number, growth?: string) => {
      const value = terms.reduce((sum, { stats, factor }) => {
        const increase = growth ? numberOf(stats, growth) * (level - 1) : 0
        return sum + (numberOf(stats, key) + increase) * factor
      }, 0)
      return Number((value / divisor).toFixed(4))
    }

    const percent = (first.format ?? first.Format) === '%'
    const value = String(total('main', percent ? 100 : 1, 'growth')) + (percent ? '%' : '')
    if (!/(伤害|失衡)倍率/.test(name)) {
      move.extras.push({ label: name, value })
      continue
    }
    const kind = name.includes('失衡倍率') ? 'stun' : 'damage'
    const label = name.replace(/(伤害|失衡)倍率/, '').replace(/^（(.+)）$/, '$1')
    const key = label + ':' + formula
    let row = stages.get(key)
    if (!row || row[kind] !== undefined) {
      row = {
        label,
        energy: total('sp_recovery', 10000, 'sp_recovery_growth'),
        decibels: total('fever_recovery', 10000, 'fever_recovery_growth'),
        buildup: total('attribute_infliction', 100)
      }
      stages.set(key, row)
      move.rows.push(row)
    }
    row[kind] = value
  }
}

// 同一招式有两种独立操作时，分别保留触发条件和随后的效果。
function instructions(text: string, level: number) {
  const lines = text.trim().split(/\r?\n/)
  const triggers = lines.flatMap((line, i) => line.includes('<IconMap:') && /[：:]$/.test(line) ? [i] : [])
  if (triggers.length === 2 && triggers[0] === 0 && triggers[1] > 1 && triggers[1] < lines.length - 1) {
    return [lines.slice(0, triggers[1]), lines.slice(triggers[1])].map(part => parseRichText(part.join('\n'), level))
  }
  return [parseRichText(text, level)]
}

/** 同名招式按出现顺序关联说明和倍率。无对应说明的独立倍率也保留。 */
export function skillMoves(descriptions: SkillDescription[], level: number) {
  const moves: SkillMove[] = []
  for (const { name, desc } of descriptions) {
    if (desc) moves.push({ name: name.trim(), instructions: instructions(desc, level), rows: [], extras: [] })
  }
  for (const { name: title, param } of descriptions) {
    if (!param?.length) continue
    const name = title.trim()
    let move = moves.find(item => item.name === name && !item.rows.length && !item.extras.length)
    if (!move) {
      move = { name, instructions: [], rows: [], extras: [] }
      moves.push(move)
    }
    addRates(move, param, level)
  }
  return moves
}
