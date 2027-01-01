import { annualHighlights, agentRecords, versionRecords, dataStatus } from '../lib/gacha/insights.js';
import { aliasToId, aliasToName } from '../lib/convert/char.js';
import { beijingTime, mergeBanners, readBanners } from '../lib/poolHistory.js';
import { getMapData } from '../utils/file.js';
import { agentColor } from '../lib/agentColor.js';
import { updateGachaLog, refreshGacha, gachaLinkAllowed } from '../lib/gacha.js';
import { gachaEmojiPool } from '../lib/gacha/emoji.js';
import { withGachaCooldown } from '../lib/gacha/cooldown.js';
import { applyGachaThemes, buildGachaReport, gachaReportPattern, loadGachaIcons } from '../lib/gacha/report.js';
import { monthlyGacha } from '../lib/gacha/monthly.js';
import { getGachaIcon } from '../model/gacha.js';
import { getGachaLog, getGachaHistory, getPanelData } from '../lib/db.js';
import { getZZZGachaLink, getZZZGachaLogByAuthkey, parseGachaLink } from '../lib/gacha/core.js';
import { gacha_type_meta_data } from '../lib/gacha/const.js';
import { syncPage } from '../lib/gacha/sync.js';
import { getAuthKey } from '../lib/authkey.js';
import { getRecallMsg, rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import _ from 'lodash';
function readGachaData(uid) {
    try {
        return { records: getGachaLog(uid), history: getGachaHistory(uid) };
    }
    catch (error) {
        return error instanceof Error ? error.message : '本地抽卡记录不可读，请联系机器人主人检查';
    }
}
export class GachaLog extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]GachaLog',
            dsc: 'zzzGachaLog',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'gachalog', 70),
            rule: [
                {
                    reg: `^${rulePrefix}抽卡帮助$`,
                    fnc: 'gachaHelp'
                },
                {
                    reg: `${rulePrefix}抽卡链接$`,
                    fnc: 'startGachaLog'
                },
                {
                    reg: `${rulePrefix}(刷新|更新)抽卡(链接|记录)?$`,
                    fnc: 'refreshGachaLog'
                },
                {
                    reg: rulePrefix + /抽卡分析20\d\d$/.source,
                    fnc: 'insights'
                },
                {
                    reg: rulePrefix + gachaReportPattern,
                    fnc: 'gachaLogAnalysis'
                },
                {
                    reg: rulePrefix + /(?:抽卡分析(?:20)?\d\d[-年]\d{1,2}月?|抽卡年度报告(?:20\d\d)?|20\d\d年?抽卡年度报告|抽卡数据状态|[^\s]+抽卡记录)$/.source,
                    fnc: 'insights'
                },
                {
                    reg: `^${rulePrefix}获取抽卡链接$`,
                    fnc: 'getGachaLink'
                }
            ]
        });
    }
    async gachaHelp() {
        const reply_msg = [
            'ZZZ-Plugin 抽卡链接绑定方法：',
            '一、（不推荐）抓包获取',
            '1. 私聊 bot 发送【#zzz抽卡链接】，等待 bot 回复【请发送抽卡链接】',
            '2. 抓包获取抽卡链接',
            '3. 将获取到的抽卡链接发送给 bot',
            '二、通过 Cookie 直接刷新抽卡记录',
            '1. 绑定当前绝区零 UID 对应的有效 Cookie',
            '2. 发送【#zzz刷新抽卡记录】，不需要抽卡链接或 Stoken',
            '如需导出链接，请私聊发送【#zzz获取抽卡链接】。国服需要 Stoken 和逍遥插件，国际服需要含 CookieToken 的 HoYoLAB Cookie。',
            '国服优先查询开服以来的 S 级记录，国际服或查询失败时沿用逐抽接口。',
            '逐抽明细不全时，A、B 级数量用 ≥ 表示已知下限。手动导入抽卡链接可补充近期明细。',
            '发送【%抽卡记录】查看总览，【%抽卡分析】查看月度统计，按分类查询可发送【%角色抽卡记录】【%音擎抽卡记录】【%常驻抽卡记录】【%邦布抽卡记录】。',
            '发送【%全部抽卡记录】在一张图中查看所有卡池的 S 级记录。'
        ].join('\n');
        await this.reply(reply_msg);
    }
    async startGachaLog() {
        if (!this.e.isPrivate) {
            const currentGroup = this.e?.group_id;
            if (!currentGroup) {
                return this.reply('获取群聊ID失败，请尝试私聊发送抽卡链接', false, {
                    at: true,
                    recallMsg: getRecallMsg()
                });
            }
            if (!gachaLinkAllowed(settings.getConfig('gacha'), currentGroup)) {
                return this.reply('当前群聊未开启链接刷新抽卡记录功能，请私聊发送', false, {
                    at: true, recallMsg: getRecallMsg()
                });
            }
            await this.reply('请注意，当前在群聊中发送抽卡链接，包含authkey，其他人获取authkey可能导致未知后果，请谨慎操作，请在机器人回复你获取链接成功后及时撤回抽卡链接消息。', false, { at: true, recallMsg: getRecallMsg() });
        }
        this.setContext('gachaLog');
        await this.reply('请发送抽卡链接，发送“取消”即可取消本次抽卡链接刷新', false, { at: true, recallMsg: getRecallMsg() });
    }
    async gachaLog() {
        const msg = this.e.msg.trim();
        if (msg.includes('取消')) {
            this.finish('gachaLog');
            return this.reply('已取消', false, { at: true, recallMsg: getRecallMsg() });
        }
        this.finish('gachaLog');
        const link = parseGachaLink(msg);
        if (!link) {
            return this.reply('抽卡链接格式错误，请重新发起%抽卡链接并发送完整链接（含 authkey、region 和 game_biz）', false, {
                at: true,
                recallMsg: getRecallMsg()
            });
        }
        try {
            return await this.getLogWithOutUID(link.key, link.region, link.gameBiz);
        }
        catch (error) {
            return this.reply(error instanceof Error ? error.message : '更新抽卡记录失败，请稍后重试', false, {
                at: true,
                recallMsg: getRecallMsg()
            });
        }
    }
    async refreshGachaLog() {
        try {
            const { api, uid, deviceFp } = await this.getAPI();
            const config = settings.getConfig('gacha');
            const message = await withGachaCooldown(uid, config.interval, async () => {
                await this.reply('抽卡记录获取中请稍等...可能需要一段时间，请耐心等待');
                return refreshGacha(api, uid, deviceFp, config.sync_details !== false);
            });
            return this.showSync(uid, message);
        }
        catch (error) {
            await this.reply(error.message);
        }
    }
    async getLog(key, linkUid, region, game_biz) {
        const uid = linkUid ?? await this.getUID();
        if (!uid)
            return false;
        const { count } = await withGachaCooldown(uid, settings.getConfig('gacha').interval, () => updateGachaLog(key, uid, region, game_biz));
        return this.showSync(uid, { mode: '链接导入', official: [], detailCounts: count, detailFailed: false, newGold: {} });
    }
    async showSync(uid, result) {
        const data = readGachaData(uid);
        if (typeof data === 'string')
            return this.reply(data);
        await redis.set('ZZZ:GACHA:' + uid + ':SYNC', String(Date.now())).catch(() => { });
        const page = syncPage(result, data.records ?? {}, data.history);
        const image = await this.render('gachalog/sync.html', { ...page, uid, saveId: uid }, {
            scale: ZZZPlugin.widePageScale, waitUntil: 'load', retType: 'base64'
        }).catch(() => false);
        return this.reply(image || page.text);
    }
    async getLogWithOutUID(key, region, game_biz) {
        await this.reply('抽卡链接解析成功，正在识别账号，请勿重复发送', false, { at: true, recallMsg: getRecallMsg() });
        let uid;
        queryLabel: for (const name in gacha_type_meta_data) {
            for (const type of gacha_type_meta_data[name]) {
                const log = await getZZZGachaLogByAuthkey(key, type, type[0], 1, '0', region, game_biz);
                if (log && log.list && log.list.length > 0) {
                    uid = log.list[0].uid;
                    break queryLabel;
                }
            }
        }
        if (!uid) {
            return this.reply('未查询到uid，请检查链接是否正确', false, {
                at: true,
                recallMsg: getRecallMsg()
            });
        }
        return this.getLog(key, uid, region, game_biz);
    }
    async insights() {
        const message = this.parseMsgPrefix();
        const annual = message.includes('年度报告');
        const version = /^v?(\d+\.\d+)抽卡记录$/i.exec(message)?.[1];
        const raw = message.endsWith('抽卡记录') && !version ? message.slice(0, -4) : '';
        const agent = raw && aliasToId(raw);
        if (raw && !agent)
            return false;
        const uid = await this.getUID();
        if (!uid)
            return false;
        const saved = readGachaData(uid);
        if (typeof saved === 'string')
            return this.reply(saved);
        const { records, history } = saved;
        const report = buildGachaReport('全部抽卡记录', records, Date.now(), history);
        if (typeof report === 'string')
            return this.reply(report);
        const options = { scale: ZZZPlugin.widePageScale, waitUntil: 'load' };
        const common = { uid, saveId: uid + '-insights' };
        if (message === '抽卡数据状态') {
            const synced = Number(await redis.get('ZZZ:GACHA:' + uid + ':SYNC'));
            return this.render('gachalog/insights.html', {
                ...common, status: dataStatus(report, records, history),
                last: synced ? beijingTime(synced) : '待更新'
            }, options);
        }
        if (agent || version) {
            const data = agent ? agentRecords(agent, aliasToName(raw) || raw, report, records, history)
                : versionRecords(version, mergeBanners(getMapData('PoolHistory'), await readBanners(), []), report, records, history);
            if (typeof data === 'string')
                return this.reply(data);
            if (!data.count)
                return this.reply(data.title + ' 暂无已收录的抽卡记录');
            return this.render('gachalog/insights.html', {
                ...common, ...data, saveId: common.saveId + '-' + (agent || version),
                color: agent ? agentColor(agent) : undefined
            }, options);
        }
        const match = message.match(/(?:20)?(\d{2})(?:[-年](\d{1,2}))?/);
        const year = match ? '20' + match[1] : String(Number(beijingTime(Date.now()).slice(0, 4)) - 1);
        const month = match?.[2];
        if (month && (+month < 1 || +month > 12))
            return this.reply('月份应为 1～12');
        const date = year + (month ? '-' + month.padStart(2, '0') : '');
        const data = monthlyGacha(records, history, date);
        if (typeof data === 'string')
            return this.reply(data);
        return this.render('gachalog/monthly.html', {
            ...common, ...data, annual: annual && annualHighlights(year, report, records, history)
        }, options);
    }
    async gachaLogAnalysis() {
        const uid = await this.getUID();
        if (!uid)
            return false;
        const message = this.parseMsgPrefix().trim();
        const saved = readGachaData(uid);
        if (typeof saved === 'string')
            return this.reply(saved);
        const { records, history } = saved;
        if (message === '抽卡分析') {
            const data = monthlyGacha(records, history);
            if (typeof data === 'string')
                return this.reply(data);
            return this.render('gachalog/monthly.html', { ...data, uid, saveId: uid }, {
                scale: ZZZPlugin.widePageScale, waitUntil: 'load'
            });
        }
        const report = buildGachaReport(message, records, Date.now(), history);
        if (typeof report === 'string')
            return this.reply(report, false, { at: true, recallMsg: getRecallMsg() });
        applyGachaThemes(report, () => getPanelData(uid));
        await Promise.all([
            this.getPlayerInfo(),
            loadGachaIcons(report, getGachaIcon)
        ]);
        await this.render('gachalog/index.html', {
            ...report, uid, saveId: [uid, report.mode, report.category].filter(Boolean).join('-')
        }, { scale: ZZZPlugin.widePageScale, waitUntil: 'load', emojiPool: gachaEmojiPool(report) });
    }
    async getGachaLink() {
        if (!this.e.isPrivate || this.e.isGroup || this.e.isGuild) {
            return this.reply('请私聊获取抽卡链接', false, { at: true });
        }
        if (this.e.at && String(this.e.at) !== String(this.e.user_id)) {
            return this.reply('只能获取自己绑定账号的抽卡链接');
        }
        const uid = await this.getUID();
        if (!uid)
            return false;
        let link;
        try {
            const { authKey, region, gameBiz } = await getAuthKey(this.e, this.User, uid);
            link = await getZZZGachaLink(authKey, '2001', '2', 1, '0', region, gameBiz);
        }
        catch (error) {
            return this.reply(error instanceof Error ? error.message : '获取抽卡链接失败，请稍后重试');
        }
        await this.reply(link);
    }
}
//# sourceMappingURL=gachalog.js.map