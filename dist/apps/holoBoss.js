import { simulation } from '../lib/challenge.js';
import { compareHoloBoss, holoBossStats } from '../model/holoBoss.js';
import { showBattle } from '../lib/challengeView.js';
import { registerActivityRank } from '../lib/rank.js';
import { rulePrefix } from '../lib/common.js';
import { getHoloBossData, saveHoloBossData } from '../lib/db.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
export class holoBoss extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]holoBoss',
            dsc: 'zzz拟境湮灭战',
            event: 'message',
            priority: settings.getConfig('priority')?.holoBoss ?? 70,
            rule: [
                {
                    reg: `${rulePrefix}(上期|往期)?(拟境湮灭战|拟境|湮灭|湮灭战)$`,
                    fnc: 'holoBoss'
                }
            ]
        });
    }
    async holoBoss() {
        const { api, deviceFp, uid } = await this.getAPI();
        await this.getPlayerInfo();
        const isPeriod = /上期|往期/.test(this.e.msg);
        const method = isPeriod ? 'zzzHoloBossPeriod' : 'zzzHoloBoss';
        const holoBossData = await api.getFinalData(method, {
            deviceFp
        }).catch((e) => {
            this.reply(e.message);
            throw e;
        });
        if (!holoBossData?.unlock || !holoBossData?.list?.length) {
            return this.reply('没有拟境湮灭战数据');
        }
        const stats = holoBossStats(holoBossData);
        const userRankAllowed = isPeriod ? null : await registerActivityRank(this, uid, 'HOLO_BOSS', () => {
            const previous = getHoloBossData(uid)?.result;
            const before = previous?.start_time;
            const start = holoBossData.start_time;
            const sameSeason = before && start && before.year === start.year && before.month === start.month
                && before.day === start.day && before.hour === start.hour;
            if (previous && sameSeason && compareHoloBoss(stats, holoBossStats(previous)) >= 0)
                return true;
            return saveHoloBossData(uid, {
                player: this.e.playerCard,
                result: holoBossData,
                updateTime: Math.floor(Date.now() / 1000)
            });
        });
        return showBattle(this, simulation(holoBossData, stats), isPeriod, userRankAllowed);
    }
}
//# sourceMappingURL=holoBoss.js.map