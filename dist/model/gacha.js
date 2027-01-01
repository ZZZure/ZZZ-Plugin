import { getSquareAvatar, getSquareBangboo, getWeaponImage, } from '../lib/download.js';
export async function getGachaIcon(item) {
    const get = item.item_type === '音擎' ? getWeaponImage : item.item_type === '邦布' ? getSquareBangboo : getSquareAvatar;
    return await get(item.item_id) || '';
}
export class SingleGachaLog {
    uid;
    region_time_zone;
    gacha_id;
    gacha_type;
    item_id;
    count;
    time;
    name;
    lang;
    item_type;
    rank_type;
    id;
    square_icon;
    constructor(data) {
        const { uid, gacha_id, gacha_type, item_id, count, time, name, lang, item_type, rank_type, id, } = data;
        this.uid = uid;
        this.region_time_zone = data.region_time_zone;
        this.gacha_id = gacha_id;
        this.gacha_type = gacha_type;
        this.item_id = item_id;
        this.count = count;
        this.time = time;
        this.name = name;
        this.lang = lang;
        this.item_type = item_type;
        this.rank_type = rank_type;
        this.id = id;
        this.square_icon = '';
    }
    async get_assets() {
        this.square_icon = await getGachaIcon(this);
    }
}
export class ZZZGachaLogResp {
    page;
    size;
    list;
    region;
    region_time_zone;
    constructor(data) {
        const { page, size, list, region, region_time_zone } = data;
        this.page = page;
        this.size = size;
        this.list = list.map(item => new SingleGachaLog({ ...item, region_time_zone }));
        this.region = region;
        this.region_time_zone = region_time_zone;
    }
}
//# sourceMappingURL=gacha.js.map