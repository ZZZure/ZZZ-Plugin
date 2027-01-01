export class SkillItem {

  constructor(public title: string, public text: string) {

  }

}

export class Skill {
  level: number
  skill_type: number
  items: SkillItem[]

  constructor(data: {
    level: number
    skill_type: number
    items: SkillItem[]
  }) {
    const { level, skill_type, items } = data
    this.level = level
    this.skill_type = skill_type
    this.items = items
  }

}

/** 普攻、闪避、支援、特殊、连携、核心。仅无类型的旧面板沿用原数组位置。 */
export function skillLevels(skills: Skill[]) {
  if (!skills.some(skill => skill.skill_type != null)) {
    return [0, 2, 5, 1, 3, 4].map(index => skills[index]?.level ?? '—')
  }
  return [0, 2, 6, 1, 3, 5].map(type =>
    skills.find(skill => skill.skill_type != null && Number(skill.skill_type) === type)?.level ?? '—')
}
