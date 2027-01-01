import { towerSeasons } from "../model/climbingTower.js";
import { rulePrefix } from "../lib/common.js";
import { ZZZPlugin } from "../lib/plugin.js";
import settings from "../lib/settings.js";
import { saveClimbingTowerData } from "../lib/db.js";
import { registerActivityRank } from "../lib/rank.js";
export class ClimbingTower extends ZZZPlugin {
    constructor() {
        super({
            name: "[ZZZ-Plugin]climbingTower",
            dsc: "zzz爬塔",
            event: "message",
            priority: settings.getConfig("priority")?.climbingTower ?? 70,
            rule: [
                {
                    reg: `${rulePrefix}(拟真鏖战试炼|鏖战|爬塔)$`,
                    fnc: "climbingTower",
                },
            ],
        });
    }
    async climbingTower() {
        const { api, deviceFp, uid } = await this.getAPI();
        await this.getPlayerInfo();
        const climbingTowerDetail = await api
            .getFinalData("zzzClimbingTower", {
            deviceFp,
        })
            .catch((e) => {
            this.reply(e.message);
            throw e;
        });
        if (!climbingTowerDetail) {
            return this.reply("暂无爬塔数据");
        }
        const rank_types = ["CLIMBING_TOWER_S1", "CLIMBING_TOWER_S2", "CLIMBING_TOWER_S3", "CLIMBING_TOWER_S4"];
        const userRankAllowed = await registerActivityRank(this, uid, rank_types, () => saveClimbingTowerData(uid, { player: this.e.playerCard, result: climbingTowerDetail }));
        const finalData = {
            seasons: towerSeasons(climbingTowerDetail),
            userRankAllowed,
        };
        await this.render("climbingTower/index.html", finalData, { scale: ZZZPlugin.widePageScale, waitUntil: 'load' });
    }
}
//# sourceMappingURL=climbingTower.js.map