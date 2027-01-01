import { rememberBanners } from '../poolHistory.js';
import { gacha_type_meta_data_ck } from './const.js';
const channels = {
    独家频段: 2, 独家重映: 102, 音擎频段: 3, 音擎回响: 103, 常驻频段: 1, 邦布频段: 5
};
export const poolNames = Object.keys(channels);
const kinds = { ItemType_Avatar: '代理人', ItemType_Weapon: '音擎', ItemType_Bangboo: '邦布' };
export function historyClient(uid, cookie) {
    let lastRequest = 0;
    return async (method, params) => {
        const wait = lastRequest + 350 - Date.now();
        if (wait > 0)
            await new Promise(resolve => setTimeout(resolve, wait));
        lastRequest = Date.now();
        const url = new URL('https://act-api-takumi.mihoyo.com/event/nap_gacha_record/api/zzz/' + method);
        url.search = new URLSearchParams({ uid, region: 'prod_gf_cn', ...params }).toString();
        const response = await fetch(url, {
            headers: { Cookie: cookie, Accept: 'application/json', Referer: 'https://act.mihoyo.com/', Origin: 'https://act.mihoyo.com' },
            signal: AbortSignal.timeout(6000), redirect: 'error'
        });
        if (!response.ok)
            throw new Error('调频历史请求失败');
        const result = await response.json();
        if (result?.retcode !== 0 || !result.data)
            throw new Error('调频历史暂不可用');
        if (method === 'cur_pool_stat' && Array.isArray(result.data.list)) {
            await rememberBanners(result.data.list).catch(() => logger.debug('[ZZZ-Plugin] 卡池展示数据缓存不可用'));
        }
        return result.data;
    };
}
function integer(raw) {
    if (!/^\d+$/.test(String(raw)) || !Number.isSafeInteger(Number(raw)))
        throw new Error('调频历史数值异常');
    return Number(raw);
}
function parseHit(record) {
    const item_type = kinds[record.item_type];
    const timestamp = integer(record.record_time);
    if (record.rarity !== 'S' || !timestamp || !item_type || !record.name || !record.item_id || typeof record.is_up !== 'boolean') {
        throw new Error('出金记录字段不完整');
    }
    return {
        sort: integer(record.sort), count: integer(record.count), up: record.is_up,
        item: {
            item_id: String(record.item_id), name: record.name, item_type, region_time_zone: 8,
            time: new Date((timestamp + 8 * 3600) * 1000).toISOString().slice(0, 19).replace('T', ' ')
        }
    };
}
async function loadPool(read, name, version, stat, previous) {
    const count = integer(stat.total_count);
    const pity = integer(stat.next_s_cur_times);
    const expected = integer(stat.s_count);
    const limited = name !== '常驻频段' && name !== '邦布频段';
    const up = limited ? integer(stat.up_count) : 0;
    if (count < (previous?.count ?? 0) || expected < (previous?.hits.length ?? 0) || pity > count) {
        throw new Error('调频历史发生回退');
    }
    const records = new Map(previous?.hits.map(hit => [hit.sort, hit]));
    function complete() {
        if (records.size !== expected)
            return;
        const hits = [...records.values()].sort((a, b) => a.sort - b.sort);
        if (limited && hits.filter(hit => hit.up).length !== up)
            return;
        let position = 0;
        for (const hit of hits) {
            if (!hit.count || position + hit.count !== hit.sort)
                return;
            position = hit.sort;
        }
        if (position + pity === count)
            return { count, pity, hits };
    }
    const cached = complete();
    if (cached)
        return previous?.count === count ? previous : cached;
    const versions = stat.has_data_vers.filter(v => v !== version);
    const gacha_type = String(channels[name]);
    function collect(page) {
        for (const group of page.list) {
            if (group.gacha_type !== stat.gacha_type)
                throw new Error('调频历史卡池不一致');
            for (const entry of group.cur_records) {
                const hit = parseHit(entry);
                const old = records.get(hit.sort);
                if (old && (old.item.item_id !== hit.item.item_id || old.item.time !== hit.item.time || old.count !== hit.count)) {
                    throw new Error('同一抽次的出金记录冲突');
                }
                records.set(hit.sort, hit);
            }
        }
        return complete();
    }
    let result = collect(await read('cur_pool_stat', { gacha_type }));
    for (let offset = 0; !result && offset < versions.length; offset += 8) {
        const vers = versions.slice(offset, offset + 8).join(',');
        result = collect(await read('hist_pool_stat', { gacha_type, vers }));
    }
    if (result)
        return result;
    throw new Error('出金记录与总览不一致');
}
export async function fetchHistory(read, previous) {
    const { cur_ver, type_stats } = await read('index');
    if (!cur_ver || !Array.isArray(type_stats) || !type_stats.length)
        throw new Error('调频总览不可用');
    const pools = { ...previous };
    const failed = [];
    for (const name of poolNames) {
        const stat = type_stats.find(row => row.gacha_type === gacha_type_meta_data_ck[name][0]);
        try {
            if (!stat)
                throw new Error('调频总览缺少卡池');
            pools[name] = await loadPool(read, name, cur_ver, stat, previous[name]);
        }
        catch {
            failed.push(name);
        }
    }
    return { pools, failed };
}
//# sourceMappingURL=history.js.map