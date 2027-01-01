import { getRecallMsg, MAX_RECALL_MSG } from '../../lib/common.js';
import settings from '../../lib/settings.js';
import { ZZZPlugin } from '../../lib/plugin.js';
import { isGroupRankAllowed, isRankEnabled } from '../../lib/rank.js';
import { panelRankEnabled, panelRankPageSize } from '../../lib/panelRank.js';
import { activityRankLimit } from '../../lib/activityRank.js';
import { gachaLinkAllowed } from '../../lib/gacha.js';
import { gachaInterval } from '../../lib/gacha/cooldown.js';
import guides from '../../lib/guides.js';
const value = (name, text, hint) => ({ name, text, hint });
function toggle(name, enabled, command) {
    return { name, enabled, text: enabled ? '已开启' : '已关闭', hint: '%' + (enabled ? '关闭' : '开启') + command };
}
export async function showSettings(e = this.e) {
    if (!e.isMaster)
        return e.reply('仅限机器人主人查看插件设置', false, { at: true, recallMsg: getRecallMsg() });
    const config = settings.getConfig('config');
    const panel = settings.getConfig('panel');
    const gacha = settings.getConfig('gacha');
    const rank = settings.getConfig('rank');
    const remind = settings.getConfig('remind');
    const guide = settings.getConfig('guide');
    const { precision, quality } = ZZZPlugin.renderSettings();
    const recall = getRecallMsg();
    const interval = gachaInterval(gacha.interval);
    const enabled = isRankEnabled(rank);
    const source = Number(guide.default_guide);
    const group = !e.isPrivate && e.group_id;
    const access = [];
    if (group) {
        const activity = isGroupRankAllowed.call({ e });
        const links = gachaLinkAllowed(gacha, group);
        const disabled = (name) => ({ ...value(name, '全局停用', '%开启全局排名'), enabled: false });
        access.push(enabled ? toggle('角色排名', await panelRankEnabled(group), '角色排名') : disabled('角色排名'), enabled ? { ...value('活动排名', activity ? '可用' : '未开放', '受活动榜群名单限制'), enabled: activity } : disabled('活动排名'), { ...value('抽卡链接导入', links ? '允许' : '仅限私聊', '建议私聊发送链接'), enabled: links });
    }
    const sections = [
        { title: '渲染与交互', icon: 'Ether', items: [
                value('渲染精度', precision + '%', '%设置渲染精度150'),
                value('JPEG 质量', String(quality), '锅巴设置 · 1～100'),
                value('提示消息撤回', recall ? recall + ' 秒' : '不撤回', '%设置撤回时间10'),
                value('查询他人信息', config.query?.others === false ? '禁止' : '允许', '锅巴设置')
            ] },
        { title: '群排名', icon: 'Physical', items: [
                toggle('排名总开关', enabled, '全局排名'),
                value('角色榜每页', panelRankPageSize(rank) + ' 条', '%设置角色排名每页20条'),
                value('活动榜上限', activityRankLimit(rank.max_display) + ' 条', 'rank.yaml · max_display'),
                value('活动榜群范围', rank.allow_group === false ? '仅白名单' : '黑名单除外', 'rank.yaml · 群名单')
            ] },
        { title: '角色面板', icon: 'Ice', items: [
                value('面板刷新间隔', panel.interval + ' 秒', '%刷新面板间隔300'),
                value('单个角色间隔', panel.roleInterval + ' 毫秒', '%刷新角色间隔500'),
                value('历史面板保留数量', (panel.historyLimit ?? 10) + ' 份', '锅巴 · 面板设置，锁定另计'),
                toggle('QQBot 面板按钮', panel.buttons, '面板按钮')
            ] },
        { title: '抽卡记录', icon: 'Fire', items: [
                toggle('国服明细补充', gacha.sync_details !== false, '抽卡明细补充'),
                value('抽卡刷新间隔', interval ? interval + ' 秒' : '不限制', '%刷新抽卡间隔300'),
                value('链接导入群范围', gacha.allow_group ? '黑名单除外' : '仅白名单', '锅巴设置 · 群名单')
            ] },
        { title: '挑战提醒', icon: 'Electric', items: [
                toggle('全局提醒', remind.enable, '全局挑战提醒'),
                value('默认时间', remind.globalRemindTime || '每日20时', '%设置全局提醒时间每日20时'),
                value('式舆阈值', remind.abyssCheckLevel ? remind.abyssCheckLevel + ' 层' : '不提醒', '%设置全局式舆阈值5'),
                value('危局阈值', remind.deadlyStars ? remind.deadlyStars + ' 星' : '不提醒', '%设置全局危局阈值6')
            ] },
        { title: '排名管理', icon: 'Physical', items: [
                value('本群角色榜', '清空参榜名单', '%重置角色排名'),
                value('本群活动榜', '按活动清理', '%重置深渊排名 · %重置爬塔S4排名'),
                value('全部榜单', '仅限本群', '%重置全部排名 · 保留个人隐藏设置')
            ] },
        { title: '缓存与恢复', icon: 'Ether', items: [
                value('内存缓存', '保留本地资源', '%清理插件缓存 · %清理排名缓存'),
                value('按类清理', '图片 / 日历 / 帮助', '%清理图片缓存 · %清理日历缓存'),
                value('恢复默认设置', '需确认', '%恢复渲染默认设置 · 可换排名/抽卡/面板')
            ] },
        { title: '攻略与更新', icon: 'HonedEdge', items: [
                value('默认攻略', guides.guideSources[source - 1] || '攻略合集', '%设置默认攻略1'),
                value('合集数量', guide.max_forward_guides + ' 份', '%设置所有攻略显示个数5'),
                toggle('更新推送', config.update?.autoCheck ?? false, '更新推送'),
                value('检查周期', config.update?.cron ?? '0 0/10 * * * ?', '%设置检查更新时间0 0/10 * * * ?')
            ] }
    ];
    return this.render('help/settings.html', { sections, access }, { e, scale: ZZZPlugin.widePageScale, waitUntil: 'load' });
}
export async function setRenderPrecision(e) {
    e ||= this.e;
    if (!e.isMaster) {
        return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() });
    }
    const match = /渲染精度(\d+)$/.exec(e.msg);
    if (!match)
        return false;
    const render_precision = Number(match[1]);
    if (render_precision < 50) {
        return e.reply('渲染精度不能小于50', false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    if (render_precision > 200) {
        return e.reply('渲染精度不能大于200', false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    settings.setSingleConfig('config', 'render', {
        scale: render_precision
    });
    await e.reply(`绝区零渲染精度已设置为: ${render_precision}`);
}
export async function setGachaDetails(e = this.e) {
    if (!e.isMaster)
        return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() });
    const enable = e.msg.endsWith('开启抽卡明细补充');
    settings.setSingleConfig('gacha', 'sync_details', enable);
    return e.reply(`已${enable ? '开启' : '关闭'}国服抽卡明细补充。国际服、历史查询失败时的回退和链接导入不受影响。`);
}
export async function setRefreshGachaInterval(e) {
    e ||= this.e;
    if (!e.isMaster) {
        return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() });
    }
    const match = /刷新抽卡间隔(\d+)$/.exec(e.msg);
    if (!match)
        return false;
    const refresh_gacha_interval = Number(match[1]);
    if (refresh_gacha_interval < 0) {
        return e.reply('刷新抽卡间隔不能小于0秒', false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    if (refresh_gacha_interval > 1000) {
        return e.reply('刷新抽卡间隔不能大于1000秒', false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    if (!settings.setSingleConfig('gacha', 'interval', refresh_gacha_interval)) {
        return e.reply('抽卡刷新间隔保存失败');
    }
    await e.reply(refresh_gacha_interval ? `抽卡刷新间隔已设为 ${refresh_gacha_interval} 秒，同一 UID 共用` : '已关闭抽卡刷新冷却');
}
export async function setRefreshPanelInterval(e) {
    e ||= this.e;
    if (!e.isMaster) {
        return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() });
    }
    const match = /刷新面板间隔(\d+)$/.exec(e.msg);
    if (!match)
        return false;
    const refresh_panel_interval = Number(match[1]);
    if (refresh_panel_interval < 0) {
        return e.reply('刷新面板间隔不能小于0秒', false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    if (refresh_panel_interval > 1000) {
        return e.reply('刷新面板间隔不能大于1000秒', false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    settings.setSingleConfig('panel', 'interval', refresh_panel_interval);
    await e.reply(`绝区零刷新面板间隔已设置为: ${refresh_panel_interval}`, false, { at: true, recallMsg: getRecallMsg() });
}
export async function setRefreshCharInterval(e) {
    e ||= this.e;
    if (!e.isMaster) {
        return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() });
    }
    const match = /刷新角色间隔(\d+)$/.exec(e.msg);
    if (!match)
        return false;
    const refresh_char_interval = Number(match[1]);
    if (refresh_char_interval < 100) {
        return e.reply('刷新角色间隔不能小于100毫秒', false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    if (refresh_char_interval > 10000) {
        return e.reply('刷新角色间隔不能大于10000毫秒', false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    settings.setSingleConfig('panel', 'roleInterval', refresh_char_interval);
    await e.reply(`绝区零刷新角色间隔已设置为: ${refresh_char_interval}毫秒`);
}
export async function setPanelButtons(e) {
    e ||= this.e;
    if (!e.isMaster) {
        return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() });
    }
    let enable = true;
    if (e.msg.includes('关闭')) {
        enable = false;
    }
    settings.setSingleConfig('panel', 'buttons', enable);
    await e.reply(`绝区零 QQBot 面板按钮${enable ? '已开启' : '已关闭'}`, false, { at: true, recallMsg: getRecallMsg() });
}
export async function setRecallMsg(e) {
    e ||= this.e;
    if (!e.isMaster) {
        return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() });
    }
    const match = /撤回时间(\d+)$/.exec(e.msg);
    if (!match)
        return false;
    const recall_msg = Number(match[1]);
    if (recall_msg > MAX_RECALL_MSG) {
        return e.reply(`撤回时间不能大于${MAX_RECALL_MSG}秒`, false, {
            at: true,
            recallMsg: getRecallMsg()
        });
    }
    settings.setSingleConfig('config', 'recallMsg', recall_msg);
    await e.reply(recall_msg > 0
        ? `绝区零提示消息撤回时间已设置为: ${recall_msg}秒`
        : '绝区零提示消息已设置为不自动撤回');
}
//# sourceMappingURL=config.js.map