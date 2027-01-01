import { deduction } from '../lib/challenge.js';
import { showBattle } from '../lib/challengeView.js';
import { rulePrefix } from "../lib/common.js";
import { ZZZPlugin } from "../lib/plugin.js";
import settings from "../lib/settings.js";
import { saveVoidFrontBattleData } from "../lib/db.js";
import { registerActivityRank } from "../lib/rank.js";
export class VoidFrontBattle extends ZZZPlugin {
    constructor() {
        super({
            name: "[ZZZ-Plugin]voidFrontBattle",
            dsc: "zzz临界推演",
            event: "message",
            priority: settings.getConfig("priority")?.voidFrontBattle ?? 70,
            rule: [
                {
                    reg: `${rulePrefix}(上期|往期)?(临界推演|临界|推演)$`,
                    fnc: "voidFrontBattle",
                },
            ],
        });
    }
    async voidFrontBattle() {
        const { api, deviceFp, uid } = await this.getAPI();
        await this.getPlayerInfo();
        const isPeriod = this.e.msg.match(`(上期|往期)`);
        const method = isPeriod ? 'zzzVoidFrontBattlePeriod' : 'zzzVoidFrontBattle';
        const voidFrontBattleDetail = await api
            .getFinalData(method, {
            deviceFp,
        })
            .catch((e) => {
            this.reply(e.message);
            throw e;
        });
        if (!voidFrontBattleDetail?.void_front_battle_detail) {
            return this.reply("暂无临界推演数据");
        }
        const userRankAllowed = isPeriod ? null : await registerActivityRank(this, uid, 'VOID_FRONT_BATTLE', () => saveVoidFrontBattleData(uid, { player: this.e.playerCard, result: voidFrontBattleDetail.void_front_battle_detail }));
        return showBattle(this, deduction(voidFrontBattleDetail.void_front_battle_detail), !!isPeriod, userRankAllowed);
    }
}
//# sourceMappingURL=voidFrontBattle.js.map