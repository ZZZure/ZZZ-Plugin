import { createHash } from 'node:crypto';
import NoteUser from '../../../genshin/model/mys/NoteUser.js';
import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import { getPanelHistory, savePanelHistory, getPanelData } from '../lib/db.js';
import { formatPanelData, resolvePanelChar } from '../lib/avatar.js';
import { comparePanels, compareValue, retention, trend, panelTime, sameBuild } from '../lib/panelHistory.js';
import { mainDamage } from '../lib/panelRank.js';
import { getSquareAvatar } from '../lib/download.js';
import { optionalImage, playerAvatar } from '../lib/playerAvatar.js';
import { damageReady } from '../model/damage/avatar.js';
import settings from '../lib/settings.js';
function summary(panel, time) {
    const weapon = panel.weapon;
    const damage = mainDamage(panel);
    return {
        time: panelTime(time), level: panel.level, rank: panel.rank,
        weapon: weapon ? weapon.name + ' · ' + weapon.star + '星 Lv.' + weapon.level : '未装备音擎',
        sets: panel.equip_sets.map(([name, count]) => name + ' ×' + count).join(' / ') || '无套装效果',
        score: panel.equip_score.toFixed(2), skill: damage?.name, value: damage?.value.toFixed(0),
        star: weapon?.star, weaponName: weapon?.name, effective: (panel.propertyStats || []).reduce((n, p) => n + p.count * p.weight, 0).toFixed(2),
        skills: panel.skill_levels
    };
}
const query = /^(?:(确认删除|删除|锁定|解锁)(.+?)历史面板(\d*)|(.+?)(成长记录|历史面板详情|历史面板|面板对比)(最高分|最高伤害|\d*))$/;
const pendingDeletes = new Map();
const confirmSeconds = 60;
export class PanelHistory extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]PanelHistory', dsc: '历史面板与面板对比', event: 'message',
            priority: settings.getConfig('priority')?.panel ?? 70,
            rule: [{ reg: rulePrefix + query.source.slice(1), fnc: 'show' }]
        });
    }
    async show() {
        const match = this.parseMsgPrefix().match(query);
        if (!match)
            return false;
        const [, action, editName, editIndex, viewName, mode, ref] = match;
        const role = resolvePanelChar((editName || viewName).trim());
        if (!role)
            return this.reply('未识别代理人，请检查名称或别名');
        const { id, name } = role;
        const compare = mode === '面板对比';
        const target = this.e.at && !this.e.atBot ? this.e.at : undefined;
        if (target && (!compare || ref))
            return this.reply('历史面板仅本人可查。与群友对比请发送 %' + name + '面板对比 @群友');
        if (target && (!this.e.group_id || this.e.isPrivate || settings.getConfig('config').query?.others === false)) {
            return this.reply('当前会话不允许对比他人面板');
        }
        const mine = await NoteUser.create(target || this.e.atBot ? this.e.user_id : this.e);
        const uid = String(mine?.getUid('zzz') || '');
        if (!/^\d+$/.test(uid))
            return this.reply('请先绑定自己的绝区零 UID');
        let saved;
        try {
            saved = getPanelHistory(uid, id);
        }
        catch (err) {
            logger.warn('[ZZZ-Plugin] 历史面板不可读', err);
            if (!target)
                return this.reply('历史面板文件不可读，已保留原文件，请联系机器人主人检查');
        }
        const entries = saved?.entries ?? [];
        const limit = retention(settings.getConfig('panel')?.historyLimit);
        if (action) {
            const { self_id, user_id, isPrivate, group_id, guild_id, channel_id } = this.e;
            const session = JSON.stringify([self_id, user_id, !!isPrivate, group_id, guild_id, channel_id]);
            const digest = () => createHash('sha256').update(JSON.stringify([uid, id, editIndex, saved])).digest('hex');
            if (action === '确认删除') {
                const pending = pendingDeletes.get(session);
                pendingDeletes.delete(session);
                if (!pending || pending.expires <= Date.now() || pending.digest !== digest()) {
                    return this.reply('删除确认已失效或历史记录有变化，请核对最新编号后重新发起删除');
                }
            }
            if (!saved || !entries.length)
                return this.reply('暂无历史面板');
            const i = Number(editIndex) - 1;
            if ((editIndex || !action.endsWith('删除')) && !entries[i])
                return this.reply('请指定有效的历史编号');
            if (action.endsWith('删除') && entries[i]?.locked)
                return this.reply('这份面板已锁定，请先解锁');
            if (action === '删除') {
                if (!user_id || (!isPrivate && !group_id && !channel_id))
                    return this.reply('无法识别当前会话，已取消删除');
                const now = Date.now();
                for (const [key, pending] of pendingDeletes) {
                    if (pending.expires <= now)
                        pendingDeletes.delete(key);
                }
                pendingDeletes.set(session, { digest: digest(), expires: now + confirmSeconds * 1000 });
                const scope = editIndex ? '历史 #' + editIndex : '所有未锁定的历史记录';
                return this.reply('请在 ' + confirmSeconds + ' 秒内发送 %确认删除' + name + '历史面板' + editIndex + ' 删除' + scope + '，当前面板不受影响');
            }
            if (action === '确认删除') {
                saved.entries = entries.filter((item, index) => item.locked || (editIndex && i !== index));
            }
            else {
                const locked = entries.filter(item => item.locked).length;
                if (action === '锁定' && !entries[i].locked && locked >= 10) {
                    return this.reply('每个角色最多锁定 10 份，请先解锁其他记录');
                }
                if (action === '解锁' && entries[i].locked && entries.length - locked >= limit) {
                    return this.reply('普通历史记录已满（上限 ' + limit + ' 份），请先清理或锁定其他普通记录，再按最新编号解锁');
                }
                entries[i].locked = action === '锁定';
            }
            if (!savePanelHistory(uid, id, saved))
                return this.reply('操作失败，原历史记录已保留');
            return this.reply(name + '历史面板已' + (action === '确认删除' ? '删除 ' + (entries.length - saved.entries.length) + ' 份' : action + ' #' + editIndex));
        }
        await damageReady;
        if (mode === '历史面板详情') {
            const index = Number(ref || 1);
            const entry = entries[index - 1];
            if (!entry)
                return this.reply('没有该编号，请发送 %' + name + '历史面板 查看可选记录');
            const charData = formatPanelData(entry.panel);
            await charData.get_detail_assets();
            return this.render('panel/card.html', { uid, charData, archive: '历史 #' + index + ' · ' + panelTime(entry.time), saveId: uid + '-' + id + '-' + index });
        }
        const raw = getPanelData(uid).find(item => item.id === id);
        if (!raw)
            return this.reply('暂无' + name + '面板，请先发送 %更新' + name + '面板');
        const panel = formatPanelData(raw);
        const left = summary(panel, saved?.updated);
        const common = {
            uid, name, left, theme: panel.panel_theme,
            portrait: await optionalImage(getSquareAvatar(id)), limit, saveId: uid + '-' + id
        };
        const options = { scale: ZZZPlugin.widePageScale, waitUntil: 'load' };
        let number = Number(ref || 1);
        if ((!compare && !ref) || mode === '成长记录' || ref === '最高分' || ref === '最高伤害') {
            const rows = entries.map((entry, i) => ({
                ...summary(formatPanelData(entry.panel), entry.time), index: i + 1, locked: entry.locked
            }));
            if (ref === '最高分' || ref === '最高伤害') {
                const field = ref === '最高分' ? 'score' : 'value';
                const best = rows.filter(r => r[field] != null).sort((a, b) => Number(b[field]) - Number(a[field]))[0];
                if (!best)
                    return this.reply('暂无可比较的历史' + ref);
                number = best.index;
            }
            else {
                const repeatsCurrent = !!entries.length && sameBuild(raw, entries[0].panel);
                const points = [{ ...left, index: 0 }, ...rows.slice(repeatsCurrent ? 1 : 0).slice(0, 9)];
                const charts = mode === '成长记录' && points.length > 1 ? [trend(points, false), trend(points, true)].filter(Boolean) : [];
                return this.render('panel/history.html', {
                    ...common, saveId: common.saveId + '-' + mode, rows, charts, repeatsCurrent, growth: mode === '成长记录', locked: rows.filter(r => r.locked).length
                }, options);
            }
        }
        const entry = entries[number - 1];
        let other = entry?.panel;
        let label = '历史 #' + number;
        let otherUid = '';
        if (target) {
            const user = await NoteUser.create(target);
            otherUid = String(user?.getUid('zzz') || '');
            if (!/^\d+$/.test(otherUid))
                return this.reply('对方尚未绑定绝区零 UID');
            other = getPanelData(otherUid).find(item => item.id === id);
            if (!other)
                return this.reply('对方暂无' + name + '的本地面板');
            label = '群友当前面板';
        }
        if (!other) {
            return this.reply(entries.length ? '没有该编号，请发送 %' + name + '历史面板 查看可选记录'
                : '暂无上次保存的' + name + '面板。养成数据变化并更新后即可对比，也可以发送 %' + name + '面板对比 @群友');
        }
        const reference = formatPanelData(other);
        const right = summary(reference, target ? undefined : entry.time);
        if (target)
            right.time = 'UID ' + otherUid;
        const damage = left.skill && left.skill === right.skill
            ? compareValue('主技能期望', left.value, right.value, 0) : undefined;
        const score = compareValue('驱动盘总分', left.score, right.score);
        const details = comparePanels(panel, reference);
        const effective = compareValue('有效词条', left.effective, right.effective);
        const ratio = damage && Number(right.value) > 0
            ? compareValue('伤害变化率', (Number(left.value) * 100 / Number(right.value)).toFixed(2) + '%', '100%') : undefined;
        const people = target ? await Promise.all([this.e.user_id, target || this.e.user_id].map(async (user) => {
            let nickname = '';
            try {
                const member = await this.e.group?.pickMember?.(user);
                nickname = member?.card || (member && 'nickname' in member ? String(member.nickname || '') : '');
            }
            catch { }
            return { nickname, face: await optionalImage(playerAvatar(this.e, user)) };
        })) : [];
        const source = target ? 'user-' + otherUid : 'history-' + number;
        return this.render('panel/compare.html', {
            ...common, saveId: common.saveId + '-' + source, pair: [left, right], label, people, ratio,
            main: [score, effective, damage].filter(Boolean), ...details
        }, options);
    }
}
//# sourceMappingURL=panelHistory.js.map