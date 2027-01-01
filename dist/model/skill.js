export class SkillItem {
    title;
    text;
    constructor(title, text) {
        this.title = title;
        this.text = text;
    }
}
export class Skill {
    level;
    skill_type;
    items;
    constructor(data) {
        const { level, skill_type, items } = data;
        this.level = level;
        this.skill_type = skill_type;
        this.items = items;
    }
}
export function skillLevels(skills) {
    if (!skills.some(skill => skill.skill_type != null)) {
        return [0, 2, 5, 1, 3, 4].map(index => skills[index]?.level ?? '—');
    }
    return [0, 2, 6, 1, 3, 5].map(type => skills.find(skill => skill.skill_type != null && Number(skill.skill_type) === type)?.level ?? '—');
}
//# sourceMappingURL=skill.js.map