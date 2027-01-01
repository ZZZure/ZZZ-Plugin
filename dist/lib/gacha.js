import { gacha_type_meta_data, gacha_type_meta_data_ck, item_type_ck, rarity_ck, } from './gacha/const.js';
import { getZZZGachaLogByAuthkey } from './gacha/core.js';
import { getGachaLog, saveGachaLog, getGachaHistory, saveGachaHistory } from './db.js';
import { historyClient, poolNames } from './gacha/history.js';
import { syncGacha } from './gacha/sync.js';
import { sleep } from '../utils/time.js';
export function gachaLinkAllowed(config, group) {
    const list = config.allow_group ? config.black_list : config.white_list;
    const listed = list?.some(id => String(id) === String(group)) ?? false;
    return config.allow_group ? !listed : listed;
}
async function updateDetails(uid, names, types, read) {
    const data = getGachaLog(uid) ?? {};
    const count = {};
    for (const name of names) {
        const previous = data[name] ?? [];
        const saved = new Set(previous.map(item => String(item.id)));
        const seen = new Set();
        const added = [];
        for (const type of types[name]) {
            let endId = '0';
            const cursors = new Set([endId]);
            pages: for (let page = 1;; page++) {
                const list = await read(type, page, endId);
                if (!list.length)
                    break;
                for (const item of list) {
                    if (String(item.uid) !== String(uid))
                        throw new Error('抽卡记录与链接中的角色不一致，已取消更新');
                    if (!item.id || typeof item.time !== 'string' || !item.time || !item.rank_type) {
                        throw new Error('抽卡记录字段不完整，已取消更新');
                    }
                    const id = String(item.id);
                    if (saved.has(id))
                        break pages;
                    if (seen.has(id))
                        continue;
                    seen.add(id);
                    added.push(item);
                }
                endId = String(list[list.length - 1].id);
                if (cursors.has(endId))
                    throw new Error('抽卡记录分页异常，已取消更新');
                cursors.add(endId);
                await sleep(1000);
            }
        }
        count[name] = added.length;
        data[name] = added.length ? [...added, ...previous] : previous;
    }
    if (names.some(name => count[name]))
        saveGachaLog(uid, data);
    return { data, count };
}
export function updateGachaLog(authKey, uid, region, game_biz) {
    return updateDetails(uid, Object.keys(gacha_type_meta_data), gacha_type_meta_data, async (type, page, endId) => {
        const log = await getZZZGachaLogByAuthkey(authKey, type, type[0], page, endId, region, game_biz);
        return log.list;
    });
}
export function updateGachaLog_ck(api, uid, deviceFp, names = poolNames) {
    return updateDetails(uid, names, gacha_type_meta_data_ck, async (type, _page, endId) => {
        const log = await api.getFinalData('zzzGacha_Record', { deviceFp, type, endId });
        if (!Array.isArray(log?.gacha_item_list))
            throw new Error('抽卡记录接口返回的数据格式异常，请稍后重试');
        return log.gacha_item_list.map(item => {
            const date = item.date;
            const rank = item.rarity && rarity_ck[item.rarity];
            if (!date || !rank || !item.item_name)
                throw new Error('抽卡记录字段不完整，已取消更新');
            const pad = (value) => String(value).padStart(2, '0');
            return {
                uid, gacha_id: '0', gacha_type: '2', item_id: item.item_id, count: '1',
                time: `${date.year}-${pad(date.month)}-${pad(date.day)} ${pad(date.hour)}:${pad(date.minute)}:${pad(date.second)}`,
                name: item.item_name, lang: 'zh-cn',
                item_type: item_type_ck[item.item_type],
                rank_type: rank, id: item.id, square_icon: ''
            };
        });
    });
}
export function refreshGacha(api, uid, deviceFp, supplement) {
    return syncGacha({
        read: api.server === 'prod_gf_cn' ? historyClient(uid, api.cookie) : undefined,
        previous: getGachaHistory(uid),
        save: pools => saveGachaHistory(uid, pools),
        supplement,
        async details(names) {
            const { data, count } = await updateGachaLog_ck(api, uid, deviceFp, names);
            return Object.fromEntries(names.map(name => [name, { added: count[name] ?? 0, total: data[name].length }]));
        }
    });
}
//# sourceMappingURL=gacha.js.map