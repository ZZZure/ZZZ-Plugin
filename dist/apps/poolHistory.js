import { aliasToName } from '../lib/convert/char.js';
import common from '../../../../lib/common/common.js';
import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { getMapData } from '../utils/file.js';
import { agentColor } from '../lib/agentColor.js';
import { getSmallSquareAvatar } from '../lib/download.js';
import { getGachaIcon } from '../model/gacha.js';
import { optionalImage } from '../lib/playerAvatar.js';
import { officialCalendar } from '../lib/officialCalendar.js';
import { appearances, bannerTimeline, calendarBanners, isWeapon, lastAppearances, mergeBanners, poolSections, readBanners, timeRange, versionBanners, versionOf } from '../lib/poolHistory.js';
async function portrait(name, weapon) {
    const agents = getMapData('PartnerId2Data');
    const weapons = getMapData('WeaponId2Data');
    const id = weapon ? Object.keys(weapons).find(id => weapons[id].Name === name)
        : Object.keys(agents).find(id => agents[id].name === name);
    const icon = id && await optionalImage(getGachaIcon({ item_type: weapon ? '音擎' : '代理人', item_id: id })
        .then(image => image || (weapon ? null : getSmallSquareAvatar(id))));
    const color = (!weapon && id && agentColor(id)) || (weapon ? '#9463da' : '#377e92');
    return { icon, color, initial: name.replace(/^「/, '').slice(0, 1) };
}
function describe(row) {
    return `${row.kind} · S ${row.s.join(' / ')}${row.a.length ? ' · A ' + row.a.join(' / ') : ''}
${timeRange(row)}`;
}
export class PoolHistory extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]PoolHistory',
            dsc: '查询绝区零全角色/武器卡池记录',
            event: 'message',
            priority: settings.getConfig('priority')?.panel ?? 70,
            rule: [
                {
                    reg: `${rulePrefix}.+(复刻|卡池)(统计|记录|历史)$`,
                    fnc: 'dispatchHandler'
                },
                {
                    reg: `${rulePrefix}(当前|本期|当期|下期|未来)?卡池$`,
                    fnc: 'queryCurrentPool'
                },
                {
                    reg: `${rulePrefix}(复刻|卡池)(统计|记录|历史)$`,
                    fnc: 'queryAllPool'
                },
                {
                    reg: `${rulePrefix}v?(\\d+\\.\\d+)(上半|下半)?卡池$`,
                    fnc: 'queryVersionPool'
                }
            ]
        });
    }
    async fetchData() {
        const [schedule, official] = await Promise.all([officialCalendar(), readBanners()]);
        const data = mergeBanners(getMapData('PoolHistory'), official, schedule ? calendarBanners(schedule.data) : []);
        return { data, now: schedule ? schedule.now * 1000 : Date.now(), stale: !schedule || schedule.stale };
    }
    async dispatchHandler() {
        const raw = this.parseMsgPrefix().replace(/(复刻|卡池)(统计|记录|历史)$/, '').trim();
        const { data, now } = await this.fetchData();
        const query = /^(五星|S级?|四星|A级?)?(角色|代理人|武器|音擎)$/i.exec(raw);
        if (query) {
            const weapon = /武器|音擎/.test(query[2]);
            const rank = /^(A|四)/i.test(query[1] || '') ? 'A' : 'S';
            const rows = lastAppearances(data, weapon, rank, now);
            const title = rank + '级' + (weapon ? '音擎' : '代理人');
            if (!rows.length)
                return this.reply('暂无已收录的' + title + '复刻统计');
            const items = await Promise.all(rows.map(async (row) => ({ ...row, ...await portrait(row.name, weapon) })));
            const text = [title + '复刻统计 · 按已收录的 UP 记录', ...rows.map(r => r.name + '  ' + r.days + ' 天 · UP ' + r.count + ' 次')].join('\n');
            return this.sendPage('history', { title, items, saveId: 'list-' + title }, text);
        }
        const name = aliasToName(raw) || raw;
        const { rows, summary } = appearances(data, name, now);
        if (!rows.length)
            return this.reply('暂未收录【' + name + '】的卡池记录');
        const weapon = isWeapon(rows[0].kind);
        const title = rows[0].rank + '级' + (weapon ? '音擎' : '代理人');
        const text = ['【' + name + '】调频记录 · ' + summary,
            ...rows.map(p => p.version + ' · ' + p.kind + '（' + p.state + '）\n' + p.dates)].join('\n');
        return this.sendPage('history', {
            name, title, weapon, summary, rows, ...await portrait(name, weapon), saveId: 'history-' + name
        }, text);
    }
    async queryCurrentPool() {
        const { data, now, stale } = await this.fetchData();
        const next = /^(下期|未来)/.test(this.parseMsgPrefix());
        const rows = data.filter(p => p.to >= now && (!next || p.from > now));
        if (!rows.length)
            return this.reply('暂无已收录的' + (next ? '下期' : '当期') + '卡池' + (stale ? '，官方日历暂不可用。' : '。'));
        return this.showPools(rows, now, next ? '下期' : '调频', stale);
    }
    async queryVersionPool() {
        const match = this.parseMsgPrefix().match(/^v?(\d+\.\d+)(上半|下半)?卡池$/);
        if (!match)
            return false;
        const { data, now } = await this.fetchData();
        const [, version, phase = ''] = match;
        const rows = versionBanners(data, version, phase);
        if (!rows.length)
            return this.reply('暂未收录 ' + version + phase + ' 卡池');
        return this.showPools(rows, now, 'V' + version + phase, false);
    }
    async queryAllPool() {
        const { data, now, stale } = await this.fetchData();
        if (!data.length)
            return this.reply('暂无已收录的卡池记录');
        const versions = [...new Set(data.map(versionOf))].reverse();
        const image = await this.render('pool/timeline.html', {
            rows: bannerTimeline(data, now), versions: versions.length, stale, saveId: 'timeline'
        }, { scale: ZZZPlugin.widePageScale, waitUntil: 'load', retType: 'base64' }).catch(() => false);
        if (image)
            return this.reply(image);
        const title = '绝区零全版本卡池记录';
        const messages = versions.map(v => ['【 V' + v + ' 】', ...versionBanners(data, v).map(describe)].join('\n\n'));
        return this.reply(await common.makeForwardMsg(this.e, messages, title));
    }
    async showPools(pools, now, heading, stale) {
        const sections = await Promise.all(poolSections(pools, now).map(async (section) => ({
            ...section,
            lines: await Promise.all(section.lines.map(line => Promise.all(line.map(async (card) => ({
                ...card, ...await portrait(card.name, card.weapon)
            })))))
        })));
        return this.sendPage('index', {
            heading, sections, stale, source: [...new Set(pools.map(p => p.source))].join(' + '),
            saveId: 'pool-' + heading
        }, pools.map(describe).join('\n\n'));
    }
    async sendPage(page, info, fallback) {
        const image = await this.render('pool/' + page + '.html', info, {
            scale: ZZZPlugin.widePageScale, waitUntil: 'load', retType: 'base64'
        }).catch(() => false);
        return this.reply(image || fallback);
    }
}
//# sourceMappingURL=poolHistory.js.map