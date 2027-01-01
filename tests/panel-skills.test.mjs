import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import template from 'art-template'
import { loadSource } from './helpers/isolated-source.mjs'

const context = vm.createContext({})
const { ZZZAvatarInfo } = loadSource(context, 'model/avatar.ts', {
  './skill.js': loadSource(context, 'model/skill.ts', {}),
  '../lib/convert.js': { element: { idToName() {}, idToPropertyId() {} } },
  '../lib/agentColor.js': { agentColor() {}, paintingSkin() {} },
  '../lib/panelTheme.js': { panelTheme() {} }, './score/Score.js': { default: { getFinalWeight: () => ['', {}] } },
  '../lib/convert/property.js': {}, '../lib/download.js': {}, '../lib/path.js': {}, '../lib/score.js': {},
  './damage/avatar.js': {}, './equip.js': {}, './property.js': {}, path: {}, fs: {}, lodash: {}
})
const panel = skills => new ZZZAvatarInfo({ skills, name_mi18n: '雅', properties: [], level: 60, rank: 0 })
const resource = file => fileURLToPath(new URL('../resources/' + file, import.meta.url))

test('技能展示按类型排列，不改变用于存储与伤害计算的技能顺序，旧面板仍按位置读取', () => {
  const skills = [6, 2, 3, 5, 1, 0].map(skill_type => ({ skill_type, level: skill_type + 1 }))
  const original = structuredClone(skills)
  const avatar = panel(skills)
  assert.deepEqual([...avatar.skill_levels], [1, 3, 7, 2, 4, 6])
  assert.deepEqual(skills, original)
  assert.deepEqual(avatar.skills.map(skill => skill.skill_type), original.map(skill => skill.skill_type))
  assert.deepEqual([...panel([1, 2, 3, 4, 5, 6].map(level => ({ level }))).skill_levels], [1, 3, 6, 2, 4, 5])
  const missing = panel(undefined)
  assert.deepEqual([...missing.skill_levels], Array(6).fill('—'))
  assert.ok(Number.isFinite(missing.proficiency_score))
})

test('面板和伤害共用的头图与练度在技能缺项时保留六格，未知技能不会挤掉支援和核心', () => {
  const avatar = panel([{ skill_type: '5', level: 7 }, { skill_type: 4, level: 16 },
    { skill_type: 0, level: 0 }, { skill_type: 6, level: 13 }])
  const sys = { templatePath: resource('proficiency'), playerAvatar: resource('common/layout/avatar.html') }
  const profile = template(resource('panel/_profile.html'), { sys, charData: avatar })
  const roster = template(resource('proficiency/index.html'), {
    sys, defaultLayout: resource('common/layout/index.html'), player: {}, list: [avatar], general: { SWeaponRate: 0 }
  })
  const levels = ['0', '—', '13', '—', '—', '7']
  const icons = [...profile.matchAll(/class="skill-icon (\w+)"><\/div>\s*<b>(.*?)<\/b>/g)]
  assert.deepEqual(icons.map(m => m[1]), ['basic', 'dodge', 'assist', 'special', 'chain', 'core'])
  assert.deepEqual(icons.map(m => m[2]), levels)
  assert.deepEqual([...roster.matchAll(/class="skill">([^<]*)<\/span>/g)].map(m => m[1]), levels)
})
