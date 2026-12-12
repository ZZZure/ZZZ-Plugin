import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import { VoidFrontBattlePeriod } from '../model/voidFrontBattlePeriod.js';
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
        const { api, deviceFp } = await this.getAPI();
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
        const voidFrontBattlePeriod = new VoidFrontBattlePeriod(periodData, this.e.playerCard);
        const timer = setTimeout(() => {
            if (this?.reply) {
                this.reply('查询成功，正在下载图片资源，请稍候。');
            }
        }, 5000);
        await voidFrontBattlePeriod.get_assets();
        clearTimeout(timer);
        const finalData = {
            voidFrontBattlePeriod,
            isPeriod,
        };
        await this.render('voidFrontBattlePeriod/index.html', finalData, this);
    }
}
//# sourceMappingURL=voidFrontBattlePeriod.js.map