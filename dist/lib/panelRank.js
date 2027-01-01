import { setImmediate } from 'node:timers/promises';
import { avatar_calc, damageReady, damageRevision } from '../model/damage/avatar.js';
import { getSquareAvatar, getWeaponImage } from './download.js';
import { optionalImage, playerAvatar } from './playerAvatar.js';
import { char } from './convert.js';
import { formatPanelData } from './avatar.js';
import { panelTheme } from './panelTheme.js';
import { currentMembers, isRankEnabled } from './rank.js';
import { getPanelData, panelRevision } from './db.js';
import settings from './settings.js';
export const MAX_PANEL_RANK_PAGE_SIZE = 30;
export function panelRankPageSize(config = settings.getConfig('rank')) {
    const limit = Math.floor(config.panel_page_size ?? 15);
    return Number.isFinite(limit) ? Math.max(1, Math.min(MAX_PANEL_RANK_PAGE_SIZE, limit)) : 15;
}
const switchKey = (group) => `ZZZ:PANEL:RANK:ENABLED:${group}`;
const rosterKey = (group) => `ZZZ:PANEL:RANK:GROUP:${group}`;
const hiddenKey = (group, uid) => `ZZZ:PANEL:RANK:HIDDEN:${group}:${uid}`;
export async function setPanelRankVisible(group, uid, visible) {
    if (visible)
        await redis.del(hiddenKey(group, uid));
    else
        await redis.set(hiddenKey(group, uid), '1');
}
export async function resetPanelRank(group) {
    await redis.del(rosterKey(group));
}
export async function panelRankEnabled(group) {
    return isRankEnabled() && await redis.get(switchKey(group)) !== '0';
}
export async function setPanelRankEnabled(group, enabled) {
    await redis.set(switchKey(group), enabled ? '1' : '0');
}
async function gameAvatar(profile) {
    if ('api' in profile) {
        const index = await profile.api.getFinalData('zzzIndex', { deviceFp: profile.deviceFp });
        return index?.cur_head_icon_url || null;
    }
    const role = /^323(\d{4})$/.exec(String(profile.profileId))?.[1];
    return role && char.idToSprite(role) ? getSquareAvatar(role) : null;
}
export async function registerPanelRank(e, uid, profile) {
    const group = e.group_id;
    if (!group || e.isPrivate || !e.user_id || !/^\d+$/.test(uid) || !await panelRankEnabled(group))
        return;
    const player = {
        user: e.user_id,
        nickname: e.playerCard?.player?.nickname || e.sender?.card || e.sender?.nickname || '绳匠',
        gameAvatar: profile && await optionalImage(gameAvatar(profile))
    };
    await redis.hSet(rosterKey(group), String(uid), JSON.stringify(player));
    return player.gameAvatar;
}
export async function getRegisteredGameAvatar(e, uid, user = e.user_id) {
    const group = e.group_id;
    if (!group || e.isPrivate || !user || !/^\d+$/.test(uid))
        return;
    try {
        if (!await panelRankEnabled(group))
            return;
        const record = await redis.hGet(rosterKey(group), uid);
        if (!record)
            return;
        const player = JSON.parse(record);
        if (String(player.user) === String(user))
            return player.gameAvatar;
    }
    catch (err) {
        logger.debug('[ZZZ-Plugin] 读取已登记的游戏头像失败', err);
    }
}
export function mainDamage(panel) {
    try {
        const calc = avatar_calc(panel);
        const skill = calc?.find_main_skill();
        if (!calc || !skill)
            return;
        const value = calc.calc_skill(skill)?.result?.expectDMG;
        if (Number.isFinite(value) && value >= 0)
            return { name: skill.name, value };
    }
    catch (err) {
        logger.warn(`[ZZZ-Plugin] ${panel.name_mi18n}主技能伤害计算失败`, err);
    }
}
export async function refreshHighlights(previous, updated) {
    const old = new Map(previous.map(p => [p.id, p]));
    const added = [];
    let score, damage;
    await damageReady;
    for (const [i, panel] of updated.entries()) {
        const name = panel.name_mi18n || panel.full_name_mi18n;
        const raw = old.get(panel.id);
        if (!raw) {
            added.push(name);
            continue;
        }
        if (i % 8 === 7)
            await setImmediate();
        try {
            const before = formatPanelData(raw);
            const gain = Number((panel.equip_score - before.equip_score).toFixed(2));
            if (gain > (score?.gain ?? 0))
                score = { name, gain };
            const a = mainDamage(before), b = mainDamage(panel);
            if (!a || !b || a.name !== b.name)
                continue;
            const diff = Math.round(b.value) - Math.round(a.value);
            if (diff > (damage?.gain ?? 0))
                damage = { name, gain: diff };
        }
        catch (err) {
            logger.warn('[ZZZ-Plugin] 跳过无法比较的旧面板', err);
        }
    }
    return { added, score, damage };
}
function rankMetrics(raw) {
    if (!raw)
        return;
    const panel = formatPanelData(raw);
    const score = panel.equip_score;
    if (!Number.isFinite(score))
        return;
    const { weapon } = panel;
    return {
        level: panel.level,
        rank: panel.rank,
        element: panel.sub_element_str || panel.element_str,
        paintingColor: panel.vertical_painting_color,
        weapon: weapon && { id: weapon.id, name: weapon.name, star: weapon.star, level: weapon.level },
        sets: panel.equip_sets,
        score,
        equipped: !!panel.equip?.length,
        grade: panel.equip?.some(disc => typeof disc.score === 'number') ? panel.equip_comment : undefined,
        damage: mainDamage(panel)
    };
}
const roleIds = new Map();
const metrics = new Map();
export function rankCacheSize() {
    const now = Date.now();
    return [...metrics.values()].filter(item => item.expires > now).length;
}
export function clearRankCache() {
    metrics.clear();
    roleIds.clear();
}
function rankEntry(id, uid, player, stamp = panelRevision(uid), load) {
    const revision = stamp + ':' + damageRevision;
    const key = uid + ':' + id;
    const cached = metrics.get(key);
    const now = Date.now();
    let data;
    if (stamp && cached?.revision === revision && cached.expires > now) {
        data = cached.data;
    }
    else {
        data = rankMetrics(load ? load() : getPanelData(uid).find(item => item.id === id));
        if (stamp) {
            metrics.delete(key);
            if (metrics.size >= 5000)
                metrics.delete(metrics.keys().next().value);
            metrics.set(key, { revision, expires: now + 300000, data });
        }
    }
    if (data)
        return { ...player, uid, initial: Array.from(player.nickname)[0], ...data };
}
function rankTheme(rows) {
    for (const row of rows) {
        const theme = panelTheme(row.paintingColor);
        if (theme)
            return theme;
    }
}
async function roster(e) {
    const players = [];
    if (!e.group_id || e.isPrivate || !isRankEnabled())
        return players;
    const records = await redis.hGetAll(rosterKey(e.group_id));
    if (!Object.keys(records).length)
        return players;
    const members = await currentMembers(e);
    const uids = Object.keys(records).filter(uid => /^\d+$/.test(uid));
    const hidden = new Set();
    for (let i = 0; i < uids.length; i += 100) {
        const part = uids.slice(i, i + 100);
        const flags = await redis.mGet(part.map(uid => hiddenKey(e.group_id, uid)));
        part.forEach((uid, index) => { if (flags[index])
            hidden.add(uid); });
    }
    await damageReady;
    for (const [uid, record] of Object.entries(records)) {
        if (!/^\d+$/.test(uid) || hidden.has(uid))
            continue;
        try {
            const player = JSON.parse(record);
            if (!player.user || !player.nickname || (members && !members.has(String(player.user))))
                continue;
            player.user = members?.get(String(player.user)) ?? player.user;
            players.push({ uid, player });
        }
        catch (err) {
            logger.warn('[ZZZ-Plugin] 跳过异常的角色排名数据', err);
        }
    }
    return players;
}
function order(a, b) {
    return (b.damage?.value ?? -1) - (a.damage?.value ?? -1) || b.score - a.score || a.uid.localeCompare(b.uid);
}
export async function myPanelRanks(e) {
    const players = await roster(e);
    const isMine = (player) => String(player.user) === String(e.user_id);
    players.sort((a, b) => Number(isMine(b.player)) - Number(isMine(a.player)));
    const groups = new Map();
    let work = 0;
    for (const { uid, player } of players) {
        const mine = isMine(player);
        if (!mine && !groups.size)
            break;
        let stamp;
        let ids;
        let panels;
        const load = () => panels ??= new Map(getPanelData(uid).filter(p => p?.id).map(p => [p.id, p]));
        try {
            stamp = panelRevision(uid);
            const known = roleIds.get(uid);
            if (stamp && known?.stamp === stamp)
                ids = known.ids;
            else {
                ids = [...load().keys()];
                if (stamp) {
                    if (roleIds.size >= 1000)
                        roleIds.delete(roleIds.keys().next().value);
                    roleIds.set(uid, { stamp, ids });
                }
            }
        }
        catch (err) {
            logger.warn('[ZZZ-Plugin] 跳过不可读的面板文件', err);
            continue;
        }
        for (const id of ids) {
            if (!mine && !groups.has(id))
                continue;
            if (++work % 16 === 0)
                await setImmediate();
            try {
                const entry = rankEntry(id, uid, player, stamp, () => load().get(id));
                if (!entry)
                    continue;
                const rows = groups.get(id) ?? [];
                rows.push(entry);
                groups.set(id, rows);
            }
            catch (err) {
                logger.warn('[ZZZ-Plugin] 跳过异常角色面板', err);
            }
        }
    }
    const result = [...groups].map(([id, rows]) => {
        rows.sort(order);
        const index = rows.findIndex(isMine);
        const entry = rows[index];
        const value = rows[0].damage ? entry.damage?.value.toFixed(0) ?? '—' : entry.score.toFixed(2);
        return {
            id, name: char.idToName(id, false) || String(id), position: index + 1, total: rows.length,
            metric: rows[0].damage ? '伤害' : '盘分', value, score: entry.score.toFixed(2)
        };
    }).sort((a, b) => a.position - b.position || b.total - a.total || a.id - b.id);
    return Promise.all(result.map(async (row) => ({ ...row, icon: await optionalImage(getSquareAvatar(row.id)) })));
}
export async function getPanelRank(e, id, page) {
    const config = settings.getConfig('rank');
    const players = await roster(e);
    const rows = [];
    let readCount = 0;
    for (const { uid, player } of players) {
        try {
            if (++readCount % 8 === 0)
                await setImmediate();
            const entry = rankEntry(id, uid, player);
            if (entry)
                rows.push(entry);
        }
        catch (err) {
            logger.warn('[ZZZ-Plugin] 跳过异常的角色排名数据', err);
        }
    }
    if (!rows.length)
        return;
    rows.sort(order);
    const best = rows[0];
    const fullName = char.idToName(id);
    const top = best.damage?.value ?? best.score;
    const size = panelRankPageSize(config);
    const pages = Math.ceil(rows.length / size);
    page = Math.max(1, Math.min(pages, page));
    const start = (page - 1) * size;
    const isMe = (row) => String(row.user) === String(e.user_id);
    const mine = rows.findIndex(isMe) + 1;
    const list = rows.slice(start, start + size).map((row, i) => {
        const value = best.damage ? row.damage?.value : row.score;
        return {
            ...row,
            position: start + i + 1,
            isMe: isMe(row),
            percentage: top && value ? (value / top * 100).toFixed(2) : '0',
            value: best.damage ? value?.toLocaleString('en-US', { maximumFractionDigits: 0 }) ?? '—' : row.score.toFixed(2),
        };
    });
    const weaponIds = new Set(list.map(row => row.weapon?.id).filter(id => id !== undefined));
    const users = new Set(list.map(row => row.user));
    const [portrait, icons, avatars] = await Promise.all([
        optionalImage(getSquareAvatar(id)),
        Promise.all([...weaponIds].map(async (id) => [id, await optionalImage(getWeaponImage(id))])),
        Promise.all([...users].map(async (user) => [user, await optionalImage(playerAvatar(e, user))]))
    ]);
    const faces = new Map(avatars);
    return {
        total: rows.length, mine, page, pages,
        theme: rankTheme(rows),
        list: list.map(row => ({ ...row, avatar: faces.get(row.user) })),
        title: fullName && fullName.length <= 6 ? fullName : char.idToName(id, false) || fullName || String(id),
        portrait, element: best.element, icons: Object.fromEntries(icons),
        skill: best.damage?.name
    };
}
//# sourceMappingURL=panelRank.js.map