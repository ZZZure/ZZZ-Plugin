import { getNanokaCharacterData, isSkillLevelLegal } from '../lib/nanoka.js';
import { getCinemaImage } from '../model/nanoka/character.js';
import { char } from '../lib/convert.js';
import { getPanelData } from '../lib/db.js';
import { agentColor } from '../lib/agentColor.js';
import { panelTheme } from '../lib/panelTheme.js';
import { getMapData } from '../utils/file.js';
import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { readFile } from 'node:fs/promises';
import _ from 'lodash';
const displays = [
    {
        key: 'Basic',
        name: '普通攻击',
        icon: 'basic'
    },
    {
        key: 'Dodge',
        name: '闪避',
        icon: 'dodge'
    },
    {
        key: 'Assist',
        name: '支援技',
        icon: 'assist'
    },
    {
        key: 'Special',
        name: '特殊技',
        icon: 'special'
    },
    {
        key: 'Chain',
        name: '连携技',
        icon: 'chain'
    }
];
const elements = getMapData('ElementData');
const renderOptions = { scale: ZZZPlugin.widePageScale, waitUntil: 'load' };
const wikiPrefix = rulePrefix + '(?!(?:插件)?版本)';
const skillsCommand = new RegExp(`${wikiPrefix}(.*)(?:天赋|技能)(.*)$`);
const cinemaCommand = new RegExp(`${wikiPrefix}(.*?)(?:意象影画|意象|影画|命座)$`);
const cinemaImageCommand = new RegExp(`${rulePrefix}(.+?)(?:意象)?影画图$`);
export class Wiki extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]wiki',
            dsc: 'zzzWiki',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'wiki', 70),
            rule: [
                {
                    reg: cinemaImageCommand.source,
                    fnc: 'cinemaImage'
                },
                {
                    reg: skillsCommand.source,
                    fnc: 'skills'
                },
                {
                    reg: cinemaCommand.source,
                    fnc: 'cinema'
                }
            ]
        });
    }
    theme(id) {
        try {
            const uid = this.e.user?.getUid?.('zzz');
            const panel = uid ? getPanelData(String(uid)).find(item => item?.id === id) : undefined;
            return panelTheme(agentColor(id, panel));
        }
        catch {
            return panelTheme(agentColor(id));
        }
    }
    profile(agent) {
        const elementId = Number(Object.keys(agent.ElementType)[0]);
        const element = elements.find(item => item.element_type === elementId &&
            (agent.SpecialElement ? item.zh_sub === agent.SpecialElement : item.sub_element_type === 0));
        return {
            theme: this.theme(agent.Id),
            name: agent.PartnerInfo.FullName || agent.PartnerInfo.Name || agent.Name,
            rarity: agent.Rarity === 4 ? 'S' : 'A',
            camp: Object.values(agent.Camp)[0],
            profession: Object.values(agent.WeaponType)[0],
            element: agent.SpecialElement || Object.values(agent.ElementType)[0],
            elementIcon: element?.en_sub,
            avatar: agent.square_icon,
            impressions: [agent.PartnerInfo.ImpressionF, agent.PartnerInfo.ImpressionM]
        };
    }
    async skills() {
        const match = this.e.msg.match(skillsCommand);
        const charname = match?.[4]?.trim();
        if (!charname)
            return false;
        const levelsChar = match?.[5]?.trim();
        const levels = levelsChar
            ? levelsChar.split(/\.|\s+/).map(x => {
                const trimmed = x.trim();
                const _x = Number(trimmed);
                if (!_.isNaN(_x))
                    return _x;
                if (_.isString(trimmed) && trimmed.length > 0)
                    return trimmed.toUpperCase().charCodeAt(0) - 64;
                return undefined;
            })
            : [];
        const parsedLevels = levels;
        const [BasicLevel = 12, DodgeLevel = 12, AssistLevel = 12, SpecialLevel = 12, ChainLevel = 12, CoreLevel = 6] = parsedLevels;
        if (!isSkillLevelLegal('BasicLevel', BasicLevel) ||
            !isSkillLevelLegal('DodgeLevel', DodgeLevel) ||
            !isSkillLevelLegal('AssistLevel', AssistLevel) ||
            !isSkillLevelLegal('SpecialLevel', SpecialLevel) ||
            !isSkillLevelLegal('ChainLevel', ChainLevel) ||
            !isSkillLevelLegal('CoreLevel', CoreLevel)) {
            return false;
        }
        const charData = await getNanokaCharacterData(charname);
        if (!charData) {
            return this.reply(`暂无${charname}角色数据`);
        }
        charData.Skill.getAllSkillData({
            BasicLevel,
            DodgeLevel,
            AssistLevel,
            SpecialLevel,
            ChainLevel
        });
        charData.Passive.getPassiveData(CoreLevel);
        await charData.get_assets(false);
        const sections = displays.map(({ key, name, icon }) => {
            const { level, moves } = charData.Skill[key];
            return { name, icon, level, moves };
        });
        const core = charData.Passive.currentLevel;
        if (core) {
            sections.push({
                name: '核心技', icon: 'core', level: CoreLevel,
                moves: core.description.map((description, i) => ({
                    name: core.Name[i], instructions: [description], rows: [], extras: []
                }))
            });
        }
        await this.render('skills/index.html', { agent: this.profile(charData), sections }, renderOptions);
    }
    async cinemaImage() {
        const name = this.e.msg.match(cinemaImageCommand)?.[4]?.trim();
        if (!name)
            return false;
        const id = char.aliasToId(name);
        if (!id)
            return this.reply(`未找到${name}的数据`);
        const image = await getCinemaImage(id);
        if (!image)
            return this.reply(`暂时无法获取${name}的影画图`);
        return this.reply(segment.image(image));
    }
    async cinema() {
        const match = this.e.msg.match(cinemaCommand);
        const charname = match?.[4]?.trim();
        if (!charname)
            return false;
        const charData = await getNanokaCharacterData(charname);
        const cinemaData = charData?.Talent;
        if (!cinemaData) {
            return this.reply(`未找到${charname}的数据`);
        }
        await charData.get_assets();
        const artwork = charData.cinema_image
            ? await readFile(charData.cinema_image, 'base64').catch(() => null)
            : null;
        await this.render('cinema/index.html', {
            agent: { ...this.profile(charData), artwork: artwork ? 'data:image/webp;base64,' + artwork : null },
            talents: cinemaData.map(({ Name: name, Level: level, description }) => ({ name, level, description }))
        }, renderOptions);
    }
}
//# sourceMappingURL=wiki.js.map