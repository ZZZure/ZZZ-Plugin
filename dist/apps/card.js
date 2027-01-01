import { ZZZIndexResp } from '../model/index.js';
import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import _ from 'lodash';
export class Card extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]Card',
            dsc: '绳匠卡片、代理人和邦布列表',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'card', 70),
            rule: [
                {
                    reg: `${rulePrefix}(card|卡片(?:列表)?|个人信息|角色)$`,
                    fnc: 'card'
                }
            ]
        });
    }
    async card() {
        const { api, deviceFp } = await this.getAPI();
        const player = await this.getPlayerInfo();
        const [index, agents, buddies] = await Promise.all([
            api.getFinalData('zzzIndex', { deviceFp }),
            api.getFinalData('zzzAvatarList', { deviceFp }),
            api.getFinalData('zzzBuddyList', { deviceFp })
        ]).catch((e) => {
            this.reply(e.message);
            throw e;
        });
        if (!index || !agents || !buddies)
            return false;
        const brief = index.stats.void_front_brief;
        const checkLimit = brief?.has_ending_record && brief.void_front_id && !brief.max_score && Number(brief.total_score) === 481000;
        const detail = checkLimit
            ? api.getFinalData('zzzVoidFrontBattle', { deviceFp }).catch(() => null)
            : null;
        const card = new ZZZIndexResp({
            ...index,
            avatar_list: agents.avatar_list ?? [],
            buddy_list: (buddies.list ?? []).map(item => ({
                bangboo_rectangle_url: item.bangboo_square_url,
                ...item
            }))
        });
        const timer = setTimeout(() => {
            this.reply('查询成功，正在下载图片资源，请稍候。');
        }, 5000);
        try {
            const [result] = await Promise.all([detail, card.get_assets()]);
            const current = result?.void_front_battle_detail?.void_front_battle_abstract_info_brief;
            if (current?.max_score && current.void_front_id === brief?.void_front_id) {
                card.stats = { ...card.stats, void_front_brief: { ...brief, max_score: current.max_score } };
            }
        }
        finally {
            clearTimeout(timer);
        }
        await this.render('card/index.html', {
            card,
            player: { ...player, region_name: card.stats.world_level_name || player.region_name },
            gameAvatar: card.cur_head_icon_url || card.avatar_list[0]?.square_icon
        }, { scale: ZZZPlugin.widePageScale, waitUntil: 'networkidle0' });
    }
}
//# sourceMappingURL=card.js.map