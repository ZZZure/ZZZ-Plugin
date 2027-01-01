import { registerActivityRank } from '../lib/rank.js';
import { saveCurtainData } from '../lib/db.js';
import { opening } from '../lib/challenge.js';
import { showBattle } from '../lib/challengeView.js';
import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
export class voidFrontBattlePeriod extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]voidFrontBattlePeriod',
            dsc: 'zzz启幕编演',
            event: 'message',
            priority: settings.getConfig('priority')?.voidFrontBattlePeriod ?? 70,
            rule: [
                {
                    reg: `${rulePrefix}(上期|往期)?(启幕编演|启幕|编演)$`,
                    fnc: 'voidFrontBattlePeriod',
                },
            ],
        });
    }
    async voidFrontBattlePeriod() {
        const { api, deviceFp, uid } = await this.getAPI();
        await this.getPlayerInfo();
        const isPeriod = Boolean(this.e.msg.match('(上期|往期)'));
        const method = isPeriod ? 'zzzVoidFrontBattlePeriodDetailPeriod' : 'zzzVoidFrontBattlePeriodDetail';
        const periodData = await api
            .getFinalData(method, {
            deviceFp,
        })
            .catch((e) => {
            this.reply(e.message);
            throw e;
        });
        if (!periodData?.has_detail_record) {
            return this.reply('没有启幕编演数据');
        }
        const userRankAllowed = !isPeriod && Number(periodData.total_score) > 0
            ? await registerActivityRank(this, uid, 'CURTAIN', () => saveCurtainData(uid, {
                player: this.e.playerCard, result: periodData, updateTime: Math.floor(Date.now() / 1000)
            }))
            : null;
        return showBattle(this, opening(periodData), !!isPeriod, userRankAllowed);
    }
}
//# sourceMappingURL=voidFrontBattlePeriod.js.map