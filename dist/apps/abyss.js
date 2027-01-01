import { defense } from '../lib/challenge.js';
import { showBattle } from '../lib/challengeView.js';
import { registerActivityRank } from '../lib/rank.js';
import { rulePrefix } from '../lib/common.js';
import { saveAbyssData } from '../lib/db.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
export class Abyss extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]abyss',
            dsc: 'zzz式舆防卫战',
            event: 'message',
            priority: settings.getConfig('priority')?.abyss ?? 70,
            rule: [
                {
                    reg: `${rulePrefix}(上期|往期)?(式舆防卫战|式舆|深渊|防卫战|防卫)$`,
                    fnc: 'abyss'
                }
            ]
        });
    }
    async abyss() {
        const { api, deviceFp, uid } = await this.getAPI();
        await this.getPlayerInfo();
        const isPeriod = /上期|往期/.test(this.e.msg);
        const method = isPeriod ? 'zzzChallengePeriod' : 'zzzChallenge';
        const abyssData = await api.getFinalData(method, {
            deviceFp,
        }).catch((e) => {
            this.reply(e.message);
            throw e;
        });
        if (abyssData?.hadal_ver !== 'v2') {
            return this.reply('式舆防卫战数据不是最新版本，可能为之前的深渊');
        }
        const data = abyssData?.hadal_info_v2;
        if (['fitfh', 'fourth', 'third', 'second', 'first'].every(layer => !data?.[`${layer}_layer_detail`])) {
            return this.reply('式舆防卫战数据为空');
        }
        const userRankAllowed = isPeriod ? null : await registerActivityRank(this, uid, 'ABYSS', () => saveAbyssData(uid, { player: this.e.playerCard, result: abyssData }));
        return showBattle(this, defense(abyssData), !!isPeriod, userRankAllowed);
    }
}
//# sourceMappingURL=abyss.js.map