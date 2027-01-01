import { parseRichText, skillText } from './richText.js';
function numberOf(data, key) {
    const legacy = key.replace(/(^|_)(\w)/g, (_, prefix, letter) => letter.toUpperCase());
    const value = Number(data[key] ?? data[legacy]);
    return Number.isFinite(value) ? value : 0;
}
function skillTerms(formula, params) {
    const terms = [];
    for (const part of formula.split('+')) {
        const match = /^@(\d+)((?:[*/]\d+(?:\.\d+)?)*)$/.exec(part);
        if (!match || !params[match[1]])
            return;
        let factor = 1;
        for (const [, op, n] of match[2].matchAll(/([*/])(\d+(?:\.\d+)?)/g)) {
            factor = op === '*' ? factor * Number(n) : factor / Number(n);
        }
        if (!Number.isFinite(factor))
            return;
        terms.push({ stats: params[match[1]], factor });
    }
    return terms;
}
function addRates(move, params, level) {
    const stages = new Map();
    for (const { name, desc, param } of params) {
        const first = param && Object.values(param)[0];
        if (!first) {
            move.extras.push({ label: name, value: skillText(desc, level) });
            continue;
        }
        const formula = desc.replace(/\{Skill:(\d+),\s*Prop:\d+\}/g, '@$1').replace(/[{}\s]/g, '');
        const terms = skillTerms(formula, param) ?? [{ stats: first, factor: 1 }];
        const total = (key, divisor, growth) => {
            const value = terms.reduce((sum, { stats, factor }) => {
                const increase = growth ? numberOf(stats, growth) * (level - 1) : 0;
                return sum + (numberOf(stats, key) + increase) * factor;
            }, 0);
            return Number((value / divisor).toFixed(4));
        };
        const percent = (first.format ?? first.Format) === '%';
        const value = String(total('main', percent ? 100 : 1, 'growth')) + (percent ? '%' : '');
        if (!/(伤害|失衡)倍率/.test(name)) {
            move.extras.push({ label: name, value });
            continue;
        }
        const kind = name.includes('失衡倍率') ? 'stun' : 'damage';
        const label = name.replace(/(伤害|失衡)倍率/, '').replace(/^（(.+)）$/, '$1');
        const key = label + ':' + formula;
        let row = stages.get(key);
        if (!row || row[kind] !== undefined) {
            row = {
                label,
                energy: total('sp_recovery', 10000, 'sp_recovery_growth'),
                decibels: total('fever_recovery', 10000, 'fever_recovery_growth'),
                buildup: total('attribute_infliction', 100)
            };
            stages.set(key, row);
            move.rows.push(row);
        }
        row[kind] = value;
    }
}
function instructions(text, level) {
    const lines = text.trim().split(/\r?\n/);
    const triggers = lines.flatMap((line, i) => line.includes('<IconMap:') && /[：:]$/.test(line) ? [i] : []);
    if (triggers.length === 2 && triggers[0] === 0 && triggers[1] > 1 && triggers[1] < lines.length - 1) {
        return [lines.slice(0, triggers[1]), lines.slice(triggers[1])].map(part => parseRichText(part.join('\n'), level));
    }
    return [parseRichText(text, level)];
}
export function skillMoves(descriptions, level) {
    const moves = [];
    for (const { name, desc } of descriptions) {
        if (desc)
            moves.push({ name: name.trim(), instructions: instructions(desc, level), rows: [], extras: [] });
    }
    for (const { name: title, param } of descriptions) {
        if (!param?.length)
            continue;
        const name = title.trim();
        let move = moves.find(item => item.name === name && !item.rows.length && !item.extras.length);
        if (!move) {
            move = { name, instructions: [], rows: [], extras: [] };
            moves.push(move);
        }
        addRates(move, param, level);
    }
    return moves;
}
//# sourceMappingURL=skill.js.map