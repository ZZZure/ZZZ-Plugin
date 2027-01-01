import settings from './settings.js';
export const DEFAULT_RANK_ALLOWED = 1;
export function isRankEnabled(config = settings.getConfig('rank')) {
    return config.enable ?? true;
}
export function setGroupRankAllowed(allowed) {
    return settings.setSingleConfig('rank', 'allow_group', !!allowed);
}
export function isGroupRankAllowed() {
    const config = settings.getConfig('rank');
    const group = this.e?.group_id;
    if (!group || this.e.isPrivate || !isRankEnabled(config))
        return false;
    const allowGroup = config.allow_group ?? true;
    const list = allowGroup ? config.black_list : config.white_list;
    const listed = list?.some(id => String(id) === String(group)) ?? false;
    return allowGroup ? !listed : listed;
}
export async function registerActivityRank(app, uid, type, save) {
    const { group_id: group, user_id: sender, playerCard } = app.e;
    if (!group || !sender || !uid || String(sender) !== String(app.queryUserId) ||
        String(playerCard?.player?.game_uid) !== String(uid) || !isGroupRankAllowed.call(app))
        return null;
    if (!save())
        return null;
    await setUidAndQQ(group, uid, sender);
    const types = Array.isArray(type) ? type : [type];
    const states = await Promise.all(types.map(async (rank) => {
        await addUserToGroupRank(rank, uid, group);
        return isUserRankAllowed(rank, uid, group);
    }));
    return states.every(Boolean);
}
export async function setUserRankAllowed(rank_type, uid, group_id, allowed) {
    const key = `ZZZ:RANK:${rank_type}:${group_id}:${uid}`;
    const pref = `ZZZ:RANK:HIDDEN:${rank_type}:${group_id}:${uid}`;
    if (allowed)
        await redis.del(pref);
    else
        await redis.set(pref, '1');
    await redis.set(key, Number(allowed), { XX: true });
}
export async function addUserToGroupRank(rank_type, uid, group_id) {
    await redis.set(`ZZZ:RANK:${rank_type}:${group_id}:${uid}`, DEFAULT_RANK_ALLOWED, { NX: true });
}
export async function isUserRankAllowed(rank_type, uid, group_id) {
    const rankPermissionStr = await redis.get(`ZZZ:RANK:${rank_type}:${group_id}:${uid}`);
    if (rankPermissionStr == '0') {
        return 0;
    }
    return (await redis.get(`ZZZ:RANK:HIDDEN:${rank_type}:${group_id}:${uid}`)) ? 0 : DEFAULT_RANK_ALLOWED;
}
async function scanKeys(pattern) {
    const keys = new Set();
    for await (const batch of redis.scanIterator({ MATCH: pattern, COUNT: 256 })) {
        for (const key of Array.isArray(batch) ? batch : [batch])
            keys.add(String(key));
    }
    return [...keys];
}
async function* batches(keys) {
    for (let i = 0; i < keys.length; i += 200) {
        const part = keys.slice(i, i + 200);
        yield { keys: part, values: await redis.mGet(part) };
    }
}
export async function getUsersInGroupRank(rank_type, group_id) {
    const users = await scanKeys(`ZZZ:RANK:${rank_type}:${group_id}:*`);
    return users
        .map((user) => user.split(':')[4])
        .filter((uid) => /^(?:10|13|15|17)?\d{8}$/.test(uid));
}
export async function currentMembers(e) {
    try {
        const members = await e.group?.getMemberMap?.();
        if (members?.size)
            return new Map(Array.from(members.keys(), id => [String(id), id]));
    }
    catch (err) {
        logger.debug('[ZZZ-Plugin] 无法获取群成员列表', err);
    }
}
export async function activityContext(e, group) {
    const [keys, members, owners] = await Promise.all([
        scanKeys(`ZZZ:RANK:*:${group}:*`), currentMembers(e), redis.hGetAll(`ZZZ:RANK:OWNER:${group}`)
    ]);
    const uid2qqs = {};
    const registered = new Map();
    for (const key of keys) {
        const [, , type, gid, uid, qq] = key.split(':');
        if (gid !== String(group) || !/^(?:10|13|15|17)?\d{8}$/.test(uid))
            continue;
        if (type === 'UID2QQS' && qq)
            (uid2qqs[uid] ??= []).push(qq);
        else if (ALL_RANK_TYPES.includes(type) && !qq) {
            const users = registered.get(type) ?? [];
            users.push(uid);
            registered.set(type, users);
        }
    }
    for (const [uid, owner] of Object.entries(owners))
        uid2qqs[uid] = [String(owner)];
    return { uid2qqs, members, registered, visible: new Map() };
}
async function visibleUsers(type, group, uids) {
    const keys = uids.flatMap(uid => [`ZZZ:RANK:${type}:${group}:${uid}`, `ZZZ:RANK:HIDDEN:${type}:${group}:${uid}`]);
    const visible = [];
    for await (const part of batches(keys)) {
        for (let i = 0; i < part.keys.length; i += 2) {
            if (String(part.values[i]) === '1' && !part.values[i + 1])
                visible.push(part.keys[i].split(':')[4]);
        }
    }
    return visible;
}
export async function activityRecords(e, type, group, read, context) {
    const { registered, visible, uid2qqs, members } = context ?? await activityContext(e, group);
    if (!visible.has(type))
        visible.set(type, visibleUsers(type, group, registered.get(type) ?? []));
    const owners = new Map();
    for (const uid of await visible.get(type)) {
        const users = (uid2qqs[uid] || []).filter(qq => !members || members.has(qq));
        const user = users.sort()[0];
        if (user) {
            const id = members?.get(user) ?? (user === String(e.user_id) ? e.user_id : user);
            owners.set(uid, id);
        }
        else if (members && uid2qqs[uid]) {
            delete uid2qqs[uid];
            await removeUidAllRecord(group, uid);
        }
    }
    const records = read([...owners.keys()]).filter(row => owners.has(String(row.player?.player?.game_uid)));
    return { records, owners };
}
export async function removeGroupRank(rank_type, group_id) {
    const users = await getUsersInGroupRank(rank_type, group_id);
    const keys = users.map(uid => `ZZZ:RANK:${rank_type}:${group_id}:${uid}`);
    for await (const part of batches(keys)) {
        await Promise.all(part.keys.map((key, i) => String(part.values[i]) === '0'
            ? redis.set(key.replace('ZZZ:RANK:', 'ZZZ:RANK:HIDDEN:'), '1') : undefined));
        await redis.del(part.keys);
    }
}
export async function removeUserRankRecord(rank_type, group_id, uid) {
    await redis.del(`ZZZ:RANK:${rank_type}:${group_id}:${uid}`);
}
export async function setUidAndQQ(group_id, uid, qq) {
    await redis.hSet(`ZZZ:RANK:OWNER:${group_id}`, uid, String(qq));
}
export async function removeUidFromUid2QQ(group_id, uid) {
    await redis.hDel(`ZZZ:RANK:OWNER:${group_id}`, uid);
    const keys = await scanKeys(`ZZZ:RANK:UID2QQS:${group_id}:${uid}:*`);
    if (keys.length > 0) {
        await redis.del(keys);
    }
}
export const ALL_RANK_TYPES = [
    'ABYSS',
    'DEADLY',
    'HOLO_BOSS',
    'VOID_FRONT_BATTLE',
    'CURTAIN',
    'CLIMBING_TOWER_S1',
    'CLIMBING_TOWER_S2',
    'CLIMBING_TOWER_S3',
    'CLIMBING_TOWER_S4',
];
export async function removeUidAllRecord(group_id, uid) {
    await redis.del(ALL_RANK_TYPES.map(type => `ZZZ:RANK:${type}:${group_id}:${uid}`));
    await removeUidFromUid2QQ(group_id, uid);
}
export async function removeUid2QQsMapping(group_id) {
    await redis.del(`ZZZ:RANK:OWNER:${group_id}`);
    const keys = await scanKeys(`ZZZ:RANK:UID2QQS:${group_id}:*`);
    if (keys.length > 0) {
        await redis.del(keys);
    }
}
//# sourceMappingURL=rank.js.map