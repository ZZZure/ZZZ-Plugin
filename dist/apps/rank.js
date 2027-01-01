import { ALL_RANK_TYPES, isRankEnabled, isGroupRankAllowed, activityRecords, activityContext, setUserRankAllowed, } from '../lib/rank.js';
import { getCurtainDataInGroupRank, getAbyssDataInGroupRank, getDeadlyDataInGroupRank, getVoidFrontBattleDataInGroupRank, getClimbingTowerDataInGroupRank, getHoloBossDataInGroupRank } from '../lib/db.js';
import { rulePrefix } from '../lib/common.js';
import { myPanelRanks, getPanelRank, setPanelRankVisible, MAX_PANEL_RANK_PAGE_SIZE, panelRankEnabled, setPanelRankEnabled } from '../lib/panelRank.js';
import { resolvePanelChar } from '../lib/avatar.js';
import { ZZZPlugin } from '../lib/plugin.js';
import { activityBoards, activityRankData, towerStats } from '../lib/activityRank.js';
import { compareHoloBoss, holoBossStats } from '../model/holoBoss.js';
import { battleRating } from '../lib/battleRating.js';
import settings from '../lib/settings.js';
import _ from 'lodash';
const panelPageSizeCommand = new RegExp(`${rulePrefix}设置(?:角色|面板)排名(?:每页(?:条数|数量|上限)?|单页上限|上限)(?<size>.*?)条?$`);
const panelRankQuery = new RegExp(`${rulePrefix}(?:群内?)?(?<name>.+?)(?:群内?)?(?:面板)?(?:排名|排行榜?)\\s*(?<page>\\d*)$`);
function seconds(value) {
    if (typeof value === 'number')
        return value;
    if (!value)
        return 0;
    const { year, month, day, hour, minute, second } = value;
    return new Date(year, month - 1, day, hour, minute, second).getTime() / 1000 || 0;
}
function latestChallenge(stages, fallback) {
    return Math.max(0, ...stages.map(stage => seconds(stage?.challenge_time))) || fallback;
}
function inPeriod(result, now) {
    return !!result.start_time && !!result.end_time && seconds(result.start_time) <= now && now <= seconds(result.end_time);
}
export class Rank extends ZZZPlugin {
    isGroupRankAllowed;
    constructor() {
        super({
            name: '[ZZZ-Plugin]rank',
            dsc: 'zzz群排名',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'rank', 70),
            rule: [
                { reg: rulePrefix + '我的排名$', fnc: 'myRanks' },
                {
                    reg: `${rulePrefix}(开启|关闭|启用|禁用)(?:全局(?:群内?)?排名|所有群排名|群排名总开关)$`,
                    fnc: 'switchGlobalRank'
                },
                {
                    reg: `${rulePrefix}(式舆防卫战|式舆|深渊|防卫战|防卫)排名$`,
                    fnc: 'abyssRank'
                },
                {
                    reg: `${rulePrefix}(危局强袭战|危局|强袭|强袭战)排名$`,
                    fnc: 'deadlyRank'
                },
                {
                    reg: `${rulePrefix}(绝境|(危局|强袭|强袭战|危局强袭战)绝境|绝境(危局|强袭|强袭战|危局强袭战))排名$`,
                    fnc: 'deadlyHardRank'
                },
                {
                    reg: `${rulePrefix}(拟境湮灭战|拟境|湮灭|湮灭战)排名$`,
                    fnc: 'holoBossRank'
                },
                {
                    reg: `${rulePrefix}(临界推演|临界|推演)排名$`,
                    fnc: 'voidFrontBattleRank'
                },
                {
                    reg: `${rulePrefix}(启幕编演|启幕|编演)排名$`,
                    fnc: 'curtainRank'
                },
                {
                    reg: `${rulePrefix}(爬塔|鏖战)排名$`,
                    fnc: 'climbingTowerHelp'
                },
                {
                    reg: `${rulePrefix}(爬塔S1|爬塔s1|拟真鏖战试炼)排名$`,
                    fnc: 'climbingTowerS1'
                },
                {
                    reg: `${rulePrefix}(爬塔S2|爬塔s2|鏖战试炼末路|鏖战试炼：末路|鏖战试炼:末路)排名$`,
                    fnc: 'climbingTowerS2'
                },
                {
                    reg: `${rulePrefix}(爬塔S3|爬塔s3|鏖战试炼荣耀|鏖战试炼：荣耀|鏖战试炼:荣耀)排名$`,
                    fnc: 'climbingTowerS3'
                },
                {
                    reg: `${rulePrefix}(爬塔S4|爬塔s4|鏖战试炼狂澜|鏖战试炼：狂澜|鏖战试炼:狂澜)排名$`,
                    fnc: 'climbingTowerS4'
                },
                {
                    reg: `${rulePrefix}(显示|展示|开启|打开|on|启用|启动|隐藏|取消显示|关闭|关掉|off|禁用|停止)(式舆防卫战|式舆|深渊|防卫战|防卫|危局强袭战|危局|强袭|强袭战|拟境湮灭战|拟境|湮灭|湮灭战|临界推演|临界|推演|启幕编演|启幕|编演|爬塔 ?[sS][1-4])?(群(内)?)?排名$`,
                    fnc: 'switchRank'
                },
                {
                    reg: `${rulePrefix}(开启|关闭|启用|禁用)(?:群内?)?(?:角色|面板)(?:群内?)?排名$`,
                    fnc: 'switchPanelRank'
                },
                {
                    reg: `${rulePrefix}(显示|隐藏|取消显示)(?:角色|面板)排名$`,
                    fnc: 'switchPanelVisibility'
                },
                {
                    reg: panelPageSizeCommand,
                    fnc: 'setPanelRankPageSize'
                },
                {
                    reg: panelRankQuery,
                    fnc: 'panelRank'
                }
            ]
        });
        this.isGroupRankAllowed = isGroupRankAllowed;
    }
    async switchPanelVisibility() {
        const group = this.e.group_id;
        if (!group || this.e.isPrivate)
            return this.reply('请在群聊中设置角色排名');
        if (!await panelRankEnabled(group))
            return true;
        if (this.e.at && !this.e.atBot)
            return this.reply('只能设置自己的排名显示状态');
        const uid = await this.getUID();
        if (!uid)
            return false;
        const visible = this.parseMsgPrefix().startsWith('显示');
        await setPanelRankVisible(group, uid, visible);
        return this.reply(visible ? '已允许当前 UID 在本群显示角色排名，参榜需在本群更新过面板' : '已隐藏当前 UID 在本群的角色排名');
    }
    async switchGlobalRank() {
        if (!this.e.isMaster)
            return this.reply('仅限机器人主人设置群排名总开关');
        const enabled = /^(开启|启用)/.test(this.parseMsgPrefix());
        if (!settings.setSingleConfig('rank', 'enable', enabled)) {
            return this.reply('群排名总开关保存失败');
        }
        return this.reply(enabled
            ? '群排名总开关已开启，各群沿用原有排名设置'
            : '群排名总开关已关闭，所有群的角色榜和活动榜均已停用');
    }
    async setPanelRankPageSize() {
        if (!this.e.isMaster)
            return this.reply('仅限机器人主人设置角色排名每页条数');
        const input = this.e.msg.match(panelPageSizeCommand)?.groups?.size.trim() ?? '';
        const size = Number(input);
        if (!/^\d+$/.test(input) || size < 1 || size > MAX_PANEL_RANK_PAGE_SIZE) {
            return this.reply(`请输入 1～${MAX_PANEL_RANK_PAGE_SIZE} 的整数，例如 %设置角色排名每页20条`);
        }
        if (!settings.setSingleConfig('rank', 'panel_page_size', size)) {
            return this.reply('角色排名每页条数保存失败');
        }
        return this.reply(`所有群的角色排名已设为每页 ${size} 条`);
    }
    async switchPanelRank() {
        const { group_id: group, isMaster, isPrivate } = this.e;
        if (!group || isPrivate)
            return this.reply('请在要设置的群聊中使用该命令！');
        if (!isMaster)
            return this.reply('仅限机器人主人设置本群角色排名');
        const enabled = /^(开启|启用)/.test(this.parseMsgPrefix());
        await setPanelRankEnabled(group, enabled);
        if (enabled && !isRankEnabled())
            return this.reply('已保存本群设置，群排名总开关开启后生效');
        return this.reply(`本群角色排名已${enabled ? '开启' : '关闭'}`);
    }
    async panelRank() {
        const query = this.e.msg.match(panelRankQuery)?.groups;
        if (!query)
            return false;
        const name = query.name.trim();
        const role = resolvePanelChar(name);
        if (!role && !['角色', '面板'].includes(name))
            return false;
        const { group_id: group, isPrivate } = this.e;
        if (!group || isPrivate)
            return this.reply('请在群聊中查看角色排名！');
        if (!await panelRankEnabled(group))
            return true;
        if (!role)
            return this.reply('发送 %角色名排名 查看本群排名，例如 %星见雅排名。在本群发送 %更新面板 或 %更新展柜面板 即可参与。');
        const data = await getPanelRank(this.e, role.id, Number(query.page) || 1);
        if (!data)
            return this.reply(`本群暂无${name}排名，请在本群发送 %更新面板 或 %更新展柜面板 参与。`);
        await this.render('rank/panel/index.html', { ...data, name: role.name }, { scale: ZZZPlugin.widePageScale, waitUntil: 'networkidle0' });
    }
    async myActivityRanks(group) {
        const context = await activityContext(this.e, group);
        const mine = async (result) => {
            const { board, scoredData, owners } = await result;
            const index = scoredData.findIndex(row => String(owners.get(String(row.player.player.game_uid))) === String(this.e.user_id));
            if (index < 0)
                return [];
            const { metrics } = board.details(scoredData[index].result);
            return [{
                    name: board.title, tag: board.tag, position: index + 1, total: scoredData.length,
                    summary: metrics.map(item => item.label + ' ' + item.value).join(' · ')
                }];
        };
        const results = await Promise.all([
            mine(this.loadAbyss(group, context)), mine(this.loadDeadly(group, context)),
            mine(this.loadDeadlyHard(group, context)), mine(this.loadHoloBoss(group, context)),
            mine(this.loadVoidFrontBattle(group, context)), mine(this.loadCurtain(group, context)),
            ...[1, 2, 3, 4].map(season => mine(this.loadClimbingTower(group, season, context)))
        ]);
        return results.flat();
    }
    async myRanks() {
        if (!isRankEnabled())
            return true;
        const group = this.e.group_id;
        if (!group || this.e.isPrivate)
            return this.reply('请在群聊中查看我的排名');
        const panelsEnabled = await panelRankEnabled(group);
        const activitiesEnabled = this.isGroupRankAllowed();
        if (!panelsEnabled && !activitiesEnabled)
            return true;
        const [panels, activities] = await Promise.all([
            panelsEnabled ? myPanelRanks(this.e) : [],
            activitiesEnabled ? this.myActivityRanks(group) : []
        ]);
        const podium = [...panels, ...activities].filter(item => item.position <= 3).length;
        return this.render('rank/mine.html', {
            panels, activities, podium, panelsEnabled, activitiesEnabled, saveId: group + '-' + this.e.user_id,
            nickname: this.e.sender?.card || this.e.sender?.nickname || '绳匠'
        }, { scale: ZZZPlugin.widePageScale, waitUntil: 'load' });
    }
    rankClosed(name) {
        if (!isRankEnabled())
            return true;
        return this.reply(`当前群${name}排名功能已关闭！`);
    }
    async renderActivity(board, records, owners) {
        const limit = settings.getConfig('rank').max_display ?? 15;
        const data = await activityRankData(board, records, owners, this.e, limit);
        await this.render('rank/activity/index.html', data, { scale: ZZZPlugin.widePageScale, waitUntil: 'networkidle0' });
    }
    async abyssRank() {
        if (!(this.e?.group_id)) {
            return this.reply('请在群聊中使用该命令！');
        }
        if (!this.isGroupRankAllowed())
            return this.rankClosed('深渊');
        const { board, scoredData, owners } = await this.loadAbyss(this.e.group_id);
        if (scoredData.length === 0) {
            return this.reply('没有式舆防卫战排名，请先 %显示深渊排名，并且用 %深渊 查询战绩');
        }
        await this.renderActivity(board, scoredData, owners);
    }
    async loadAbyss(group, context) {
        const rank_type = 'ABYSS';
        const { records, owners } = await activityRecords(this.e, rank_type, group, getAbyssDataInGroupRank, context);
        const currentTimestamp = Math.floor(Date.now() / 1000);
        const scoredData = records
            .filter(({ result }) => {
            const info = result.hadal_info_v2;
            return result.hadal_ver === 'v2' && currentTimestamp >= Number(info?.begin_time) && currentTimestamp <= Number(info?.end_time);
        })
            .map(item => {
            const info = item.result.hadal_info_v2;
            const score = info.brief?.score ?? 0;
            const rating = battleRating(info.brief?.rating).order;
            const updateTime = latestChallenge(info.fitfh_layer_detail?.layer_challenge_info_list ?? [], currentTimestamp);
            return { ...item, score: { score, rating, updateTime } };
        });
        scoredData.sort((a, b) => {
            if (a.score.score !== b.score.score) {
                return b.score.score - a.score.score;
            }
            if (a.score.rating !== b.score.rating) {
                return b.score.rating - a.score.rating;
            }
            return a.score.updateTime - b.score.updateTime;
        });
        return { board: activityBoards.abyss, scoredData, owners };
    }
    async deadlyRank() {
        if (!(this.e?.group_id)) {
            return this.reply('请在群聊中使用该命令！');
        }
        if (!this.isGroupRankAllowed())
            return this.rankClosed('危局强袭战');
        const { board, scoredData, owners } = await this.loadDeadly(this.e.group_id);
        if (scoredData.length === 0) {
            return this.reply('没有危局强袭战排名，请先 %显示危局排名，并且用 %危局 查询战绩');
        }
        await this.renderActivity(board, scoredData, owners);
    }
    async loadDeadly(group, context) {
        const rank_type = 'DEADLY';
        const { records, owners } = await activityRecords(this.e, rank_type, group, getDeadlyDataInGroupRank, context);
        const currentTimestamp = Math.floor(Date.now() / 1000);
        const scoredData = records
            .filter(({ result }) => result.has_data && inPeriod(result, currentTimestamp))
            .map(item => ({
            ...item,
            score: {
                totalStar: item.result.total_star ?? 0,
                totalScore: item.result.total_score ?? 0,
                updateTime: latestChallenge(item.result.list ?? [], currentTimestamp)
            }
        }));
        scoredData.sort((a, b) => {
            if (a.score.totalStar !== b.score.totalStar) {
                return b.score.totalStar - a.score.totalStar;
            }
            if (a.score.totalScore !== b.score.totalScore) {
                return b.score.totalScore - a.score.totalScore;
            }
            return a.score.updateTime - b.score.updateTime;
        });
        return { board: activityBoards.deadly, scoredData, owners };
    }
    async deadlyHardRank() {
        if (!(this.e?.group_id)) {
            return this.reply('请在群聊中使用该命令！');
        }
        if (!this.isGroupRankAllowed())
            return this.rankClosed('危局强袭战');
        const { board, scoredData, owners } = await this.loadDeadlyHard(this.e.group_id);
        if (scoredData.length === 0) {
            return this.reply('没有危局强袭战绝境排名，请先 %显示危局排名，并且用 %危局 查询战绩');
        }
        await this.renderActivity(board, scoredData, owners);
    }
    async loadDeadlyHard(group, context) {
        const rank_type = 'DEADLY';
        const { records, owners } = await activityRecords(this.e, rank_type, group, getDeadlyDataInGroupRank, context);
        const currentTimestamp = Math.floor(Date.now() / 1000);
        const scoredData = records
            .filter(({ result }) => result.has_data && result.has_hard && result.hard_list?.length && inPeriod(result, currentTimestamp))
            .map(item => {
            const teams = item.result.hard_list ?? [];
            const score = teams.reduce((sum, stage) => sum + (stage.score ?? 0), 0);
            const updateTime = latestChallenge(teams, currentTimestamp);
            return { ...item, score: { score, updateTime } };
        });
        scoredData.sort((a, b) => {
            if (a.score.score !== b.score.score) {
                return b.score.score - a.score.score;
            }
            return a.score.updateTime - b.score.updateTime;
        });
        return { board: activityBoards.deadlyHard, scoredData, owners };
    }
    async holoBossRank() {
        if (!(this.e?.group_id)) {
            return this.reply('请在群聊中使用该命令！');
        }
        if (!this.isGroupRankAllowed())
            return this.rankClosed('拟境湮灭战');
        const { board, scoredData, owners } = await this.loadHoloBoss(this.e.group_id);
        if (scoredData.length === 0) {
            return this.reply('没有拟境湮灭战排名，请先 %显示拟境排名，并且用 %拟境 查询战绩');
        }
        await this.renderActivity(board, scoredData, owners);
    }
    async loadHoloBoss(group, context) {
        const rank_type = 'HOLO_BOSS';
        const { records, owners } = await activityRecords(this.e, rank_type, group, getHoloBossDataInGroupRank, context);
        const currentTimestamp = Math.floor(Date.now() / 1000);
        const scoredData = records
            .filter(({ result }) => result.unlock && Array.isArray(result.list) && inPeriod(result, currentTimestamp))
            .map(item => ({ ...item, result: holoBossStats(item.result) }))
            .sort((a, b) => compareHoloBoss(a.result, b.result)
            || (a.updateTime ?? currentTimestamp) - (b.updateTime ?? currentTimestamp));
        return { board: activityBoards.holoBoss, scoredData, owners };
    }
    async voidFrontBattleRank() {
        if (!(this.e?.group_id)) {
            return this.reply('请在群聊中使用该命令！');
        }
        if (!this.isGroupRankAllowed())
            return this.rankClosed('临界推演');
        const { board, scoredData, owners } = await this.loadVoidFrontBattle(this.e.group_id);
        if (scoredData.length === 0) {
            return this.reply('没有临界推演排名，请先 %显示临界排名，并且用 %临界 查询战绩');
        }
        await this.renderActivity(board, scoredData, owners);
    }
    async loadVoidFrontBattle(group, context) {
        const rank_type = 'VOID_FRONT_BATTLE';
        const { records, owners } = await activityRecords(this.e, rank_type, group, getVoidFrontBattleDataInGroupRank, context);
        const currentTimestamp = Math.floor(Date.now() / 1000);
        const expired = new Set();
        const periods = records.flatMap(item => {
            const brief = item.result?.void_front_battle_abstract_info_brief;
            if (!brief)
                return [];
            const start = Math.max(0, seconds(brief.start_time));
            const end = Number(brief.end_ts) || Math.max(0, seconds(brief.end_time));
            const id = Number(brief.void_front_id) || 0;
            if (start > currentTimestamp)
                return [];
            if (end && end < currentTimestamp) {
                if (id)
                    expired.add(id);
                return [];
            }
            if (!end && !(Number(brief.end_ts) === 0 && brief.end_ts_over_42_days === true))
                return [];
            return [{ item, start, end, id }];
        });
        const active = periods.filter(row => row.end || !expired.has(row.id));
        const latest = active.reduce((start, row) => Math.max(start, row.start), 0);
        const identified = active.filter(row => row.start === latest && row.id);
        const confirmed = identified.filter(row => row.end);
        const ids = new Set((confirmed.length ? confirmed : identified).map(row => row.id));
        const scoredData = active
            .filter(({ item, start, id }) => item.result.void_front_battle_abstract_info_brief.has_ending_record === true
            && (!start || start === latest) && (!id || !ids.size || ids.has(id)))
            .flatMap(({ item, start }) => {
            const result = item.result;
            const totalScore = result.void_front_battle_abstract_info_brief.total_score ?? 0;
            const stages = [result.boss_challenge_record?.main_challenge_record, ...(result.main_challenge_record_list || [])];
            const updateTime = latestChallenge(stages, currentTimestamp);
            if (!start && updateTime < latest)
                return [];
            return [{ ...item, score: { totalScore, updateTime } }];
        });
        scoredData.sort((a, b) => {
            if (a.score.totalScore !== b.score.totalScore) {
                return b.score.totalScore - a.score.totalScore;
            }
            return a.score.updateTime - b.score.updateTime;
        });
        return { board: activityBoards.voidFrontBattle, scoredData, owners };
    }
    async curtainRank() {
        const group = this.e.group_id;
        if (!group || this.e.isPrivate)
            return this.reply('请在群聊中查看启幕排名');
        if (!this.isGroupRankAllowed())
            return this.rankClosed('启幕编演');
        const { board, scoredData, owners } = await this.loadCurtain(group);
        if (!scoredData.length)
            return this.reply('暂无本期启幕排名，请在本群发送 %启幕 查询战绩。已隐藏的账号可用 %显示启幕排名 恢复。');
        await this.renderActivity(board, scoredData, owners);
    }
    async loadCurtain(group, context) {
        const { records, owners } = await activityRecords(this.e, 'CURTAIN', group, getCurtainDataInGroupRank, context);
        const now = Date.now() / 1000;
        const candidates = records.filter(({ result }) => result?.has_detail_record && Number(result.total_score) > 0 && seconds(result.start_time) <= now);
        const active = ({ result, updateTime }) => {
            const duration = result.end_ts_over_42_days ? 42 * 86400 : Number(result.refresh_time || 0);
            const end = seconds(result.end_time) || (duration > 0 ? updateTime + duration : 0);
            return now <= end;
        };
        const newest = candidates.filter(active).sort((a, b) => seconds(b.result.start_time) - seconds(a.result.start_time)
            || b.updateTime - a.updateTime)[0]?.result;
        const scoredData = candidates.filter(row => {
            const { result } = row;
            if (!newest || result.season_id !== newest.season_id || seconds(result.start_time) !== seconds(newest.start_time))
                return false;
            return active(row) || (result.season_id && result.end_ts_over_42_days && !seconds(result.end_time));
        })
            .map(row => ({
            ...row, reached: latestChallenge(row.result.record_list ?? [], row.updateTime)
        }))
            .sort((a, b) => Number(b.result.total_score) - Number(a.result.total_score)
            || a.reached - b.reached || String(a.player.player.game_uid).localeCompare(String(b.player.player.game_uid)));
        return { board: activityBoards.curtain, scoredData, owners };
    }
    async climbingTowerHelp() {
        if (!isRankEnabled())
            return true;
        const help_msg = [
            '当前可供查询的爬塔排名有：',
            '- %爬塔S1排名（%拟真鏖战试炼排名）',
            '- %爬塔S2排名（%鏖战试炼：末路排名）',
            '- %爬塔S3排名（%鏖战试炼：荣耀排名）',
            '- %爬塔S4排名（%鏖战试炼：狂澜排名）',
        ];
        if (!(this.e?.group_id)) {
            help_msg.unshift('请在群聊中查询排名！');
        }
        return this.reply(help_msg.join('\n'));
    }
    async climbingTowerS1() { return this.climbingTowerRank(1); }
    async climbingTowerS2() { return this.climbingTowerRank(2); }
    async climbingTowerS3() { return this.climbingTowerRank(3); }
    async climbingTowerS4() { return this.climbingTowerRank(4); }
    async climbingTowerRank(season) {
        const group = this.e?.group_id;
        if (!group)
            return this.reply('请在群聊中使用该命令！');
        if (!this.isGroupRankAllowed())
            return this.rankClosed(`爬塔S${season}`);
        const { board, scoredData, owners } = await this.loadClimbingTower(group, season);
        if (!scoredData.length) {
            return this.reply(`没有爬塔S${season}排名，请先 %显示爬塔S${season}排名，并且用 %爬塔 查询战绩`);
        }
        await this.renderActivity(board, scoredData, owners);
    }
    async loadClimbingTower(group, season, context) {
        const { records, owners } = await activityRecords(this.e, `CLIMBING_TOWER_S${season}`, group, getClimbingTowerDataInGroupRank, context);
        const scoredData = records.flatMap(row => {
            const result = towerStats(row.result, season);
            return result ? [{ player: row.player, result }] : [];
        });
        scoredData.sort((a, b) => b.result.totalScore - a.result.totalScore
            || b.result.maxFloor - a.result.maxFloor
            || b.result.noDamageCount - a.result.noDamageCount);
        return { board: activityBoards[`towerS${season}`], scoredData, owners };
    }
    async switchRank() {
        if (!isRankEnabled())
            return true;
        if (!(this.e?.group_id)) {
            return this.reply('请在群聊中使用该命令！');
        }
        if (this.e.at && !this.e.atBot)
            return this.reply('只能设置自己的排名显示状态');
        const uid = await this.getUID();
        if (!uid) {
            return this.reply('未绑定UID，请先绑定');
        }
        const isEnable = /^(显示|展示|开启|打开|on|启用|启动)/i.test(this.parseMsgPrefix());
        let rank_types = [];
        let rank_type_str = '';
        if (/式舆防卫战|式舆|深渊|防卫战|防卫/.test(this.e.msg)) {
            rank_types = ['ABYSS'];
            rank_type_str = '式舆防卫战';
        }
        else if (/危局强袭战|危局|强袭|强袭战/.test(this.e.msg)) {
            rank_types = ['DEADLY'];
            rank_type_str = '危局强袭战';
        }
        else if (/拟境湮灭战|拟境|湮灭|湮灭战/.test(this.e.msg)) {
            rank_types = ['HOLO_BOSS'];
            rank_type_str = '拟境湮灭战';
        }
        else if (/临界推演|临界|推演/.test(this.e.msg)) {
            rank_types = ['VOID_FRONT_BATTLE'];
            rank_type_str = '临界推演';
        }
        else if (/启幕编演|启幕|编演/.test(this.e.msg)) {
            rank_types = ['CURTAIN'];
            rank_type_str = '启幕编演';
        }
        else if (/爬塔 ?S1|拟真鏖战试炼/i.test(this.e.msg)) {
            rank_types = ['CLIMBING_TOWER_S1'];
            rank_type_str = '爬塔S1';
        }
        else if (/爬塔 ?S2|鏖战试炼：末路/i.test(this.e.msg)) {
            rank_types = ['CLIMBING_TOWER_S2'];
            rank_type_str = '爬塔S2';
        }
        else if (/爬塔 ?S3|鏖战试炼：荣耀/i.test(this.e.msg)) {
            rank_types = ['CLIMBING_TOWER_S3'];
            rank_type_str = '爬塔S3';
        }
        else if (/爬塔 ?S4|鏖战试炼：狂澜/i.test(this.e.msg)) {
            rank_types = ['CLIMBING_TOWER_S4'];
            rank_type_str = '爬塔S4';
        }
        else {
            rank_types = ALL_RANK_TYPES;
            rank_type_str = '式舆防卫战、危局强袭战、拟境湮灭战、临界推演、启幕编演和爬塔';
        }
        for (const rank_type of rank_types) {
            await setUserRankAllowed(rank_type, uid, this.e.group_id, isEnable ? 1 : 0);
        }
        const enableString = isEnable ? '显示' : '隐藏';
        await this.e.reply(`绝区零 UID: ${uid}，${rank_type_str}排名功能已设置为: ${enableString}`, false, { at: true });
    }
}
//# sourceMappingURL=rank.js.map