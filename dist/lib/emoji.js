import { readdirSync } from 'node:fs';
import path from 'node:path';
import _ from 'lodash';
import { resourcesPath } from './path.js';
const directory = 'common/images/emoji/';
const help = '丽都漫步-莱卡恩.png';
let pool;
const cycles = new WeakMap();
export function pickEmoji(renderPath, candidates) {
    if (renderPath === 'help/index.html')
        return directory + encodeURIComponent(help);
    if (!pool) {
        try {
            pool = readdirSync(path.join(resourcesPath, directory), { withFileTypes: true })
                .filter(file => file.isFile() && /\.png$/i.test(file.name) && file.name !== help)
                .map(file => file.name);
        }
        catch (err) {
            logger.debug('[ZZZ-Plugin] 读取表情目录失败', err);
            return '';
        }
    }
    if (!pool.length)
        return '';
    const group = candidates?.length ? candidates : pool;
    let cycle = cycles.get(group);
    if (!cycle?.remaining.length) {
        const available = group === pool ? pool : pool.filter(name => group.includes(name));
        if (!available.length)
            return pickEmoji(renderPath);
        const remaining = _.shuffle(available);
        if (remaining.length > 1 && remaining.at(-1) === cycle?.previous)
            remaining.reverse();
        cycle = { remaining };
        cycles.set(group, cycle);
    }
    cycle.previous = cycle.remaining.pop();
    return directory + encodeURIComponent(cycle.previous);
}
//# sourceMappingURL=emoji.js.map