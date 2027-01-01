import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { assault, deduction, defense, opening, simulation } from '../lib/challenge.js';
import { showSummary } from '../lib/challengeView.js';
export class Challenge extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]challenge', dsc: '综合战绩', event: 'message',
            priority: settings.getConfig('priority')?.abyss ?? 70,
            rule: [{ reg: rulePrefix + '(上期|往期)?(综合)?战绩$', fnc: 'overview' }]
        });
    }
    async overview() {
        const previous = /上期|往期/.test(this.e.msg);
        const { api, deviceFp } = await this.getAPI();
        await this.getPlayerInfo();
        const read = async (mode, fetch) => {
            try {
                const report = await fetch();
                return { mode, report, error: report ? undefined : '暂无战绩' };
            }
            catch {
                logger.warn('[ZZZ-Plugin] 综合战绩查询失败 ' + mode);
                return { mode, error: '暂时无法获取' };
            }
        };
        const rows = await Promise.all([
            read('abyss', async () => {
                const d = await api.getFinalData(previous ? 'zzzChallengePeriod' : 'zzzChallenge', { deviceFp });
                if (d?.hadal_ver !== 'v2' || !d.hadal_info_v2)
                    return;
                const report = defense(d);
                return report.stages.length || Number(report.value) > 0 ? report : undefined;
            }),
            read('deadly', async () => {
                const d = await api.getFinalData(previous ? 'zzzDeadlyPeriod' : 'zzzDeadly', { deviceFp });
                return d?.has_data ? assault(d) : undefined;
            }),
            read('void', async () => {
                const d = await api.getFinalData(previous ? 'zzzVoidFrontBattlePeriod' : 'zzzVoidFrontBattle', { deviceFp });
                const detail = d?.void_front_battle_detail;
                const brief = detail?.void_front_battle_abstract_info_brief;
                if (!brief || !(brief.total_score || detail?.boss_challenge_record?.main_challenge_record || detail?.main_challenge_record_list?.length))
                    return;
                return deduction(detail);
            }),
            read('holo', async () => {
                const d = await api.getFinalData(previous ? 'zzzHoloBossPeriod' : 'zzzHoloBoss', { deviceFp });
                return d?.unlock && d.list?.length ? simulation(d) : undefined;
            }),
            read('curtain', async () => {
                const d = await api.getFinalData(previous ? 'zzzVoidFrontBattlePeriodDetailPeriod' : 'zzzVoidFrontBattlePeriodDetail', { deviceFp });
                return d?.has_detail_record ? opening(d) : undefined;
            })
        ]);
        if (rows.every(row => row.error === '暂时无法获取'))
            return this.reply('暂时无法获取挑战战绩，请稍后重试');
        return showSummary(this, rows, previous);
    }
}
//# sourceMappingURL=challenge.js.map