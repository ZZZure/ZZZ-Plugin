import { assault } from '../lib/challenge.js';
import { showBattle } from '../lib/challengeView.js';
import { registerActivityRank } from '../lib/rank.js';
import { rulePrefix } from '../lib/common.js';
import { saveDeadlyData } from '../lib/db.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
export class deadly extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]deadly',
            dsc: 'zzz危局强袭战',
            event: 'message',
            priority: settings.getConfig('priority')?.deadly ?? 70,
            rule: [
                {
                    reg: `${rulePrefix}(上期|往期)?(危局强袭战|危局|强袭|强袭战)$`,
                    fnc: 'deadly'
                }
            ]
        });
    }
    async deadly() {
        const { api, deviceFp, uid } = await this.getAPI();
        await this.getPlayerInfo();
        const isPeriod = /上期|往期/.test(this.e.msg);
        const method = isPeriod ? 'zzzDeadlyPeriod' : 'zzzDeadly';
        const deadlyData = await api.getFinalData(method, {
            deviceFp
        }).catch((e) => {
            this.reply(e.message);
            throw e;
        });
        if (!deadlyData?.has_data) {
            return this.reply('没有危局强袭战数据');
        }
        const userRankAllowed = isPeriod ? null : await registerActivityRank(this, uid, 'DEADLY', () => saveDeadlyData(uid, { player: this.e.playerCard, result: deadlyData }));
        return showBattle(this, assault(deadlyData), !!isPeriod, userRankAllowed);
    }
}
//# sourceMappingURL=deadly.js.map