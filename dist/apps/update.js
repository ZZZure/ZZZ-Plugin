import config from '../../../../lib/config/config.js';
import { rulePrefix } from '../lib/common.js';
import { ZZZUpdate } from '../lib/update.js';
import { pluginName } from '../lib/path.js';
import settings from '../lib/settings.js';
import _ from 'lodash';
const updateInfo = {
    lastCheckCommit: ''
};
export class update extends plugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]Update',
            dsc: 'zzzupdate',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'update', 70),
            rule: [
                {
                    reg: `^${rulePrefix}(插件)?(强制)?更新(插件)?$`,
                    fnc: 'update'
                }
            ]
        });
        const updateConfig = _.get(settings.getConfig('config'), 'update', {});
        const cron = _.get(updateConfig, 'cron', '0 0/10 * * * ?');
        this.task = {
            name: 'ZZZ-Plugin自动检测更新',
            cron,
            fnc: () => this.checkUpdateTask().catch(error => {
                logger.warn(`[${pluginName}]检查更新或推送失败，将在下次定时任务重试`, error);
            })
        };
    }
    async update(e = this.e) {
        if (!e.isMaster || !ZZZUpdate)
            return false;
        e.msg = `#${e.msg.includes('强制') ? '强制' : ''}更新${pluginName}`;
        const up = new ZZZUpdate(e);
        up.e = e;
        return up.update();
    }
    async checkUpdateTask() {
        const updateConfig = _.get(settings.getConfig('config'), 'update', {});
        const enable = _.get(updateConfig, 'autoCheck', false);
        if (!enable || !ZZZUpdate)
            return;
        const master = config.masterQQ.find(id => /^[1-9]\d{0,10}$/.test(String(id)));
        if (!master)
            return;
        const up = new ZZZUpdate();
        const result = await up.hasUpdate();
        if (result.hasUpdate) {
            const logs = result.logs;
            if (!logs?.length)
                return;
            if (logs[0].commit === updateInfo.lastCheckCommit)
                return;
            const botInfo = { nickname: 'ZZZ-Plugin更新', user_id: Bot.uin };
            const msgs = [
                {
                    message: [`[${pluginName}]有${logs.length || 1}个更新`],
                    ...botInfo
                }
            ];
            for (const log of logs) {
                msgs.push({
                    message: [`[${log.commit}|${log.date}]${log.msg}`],
                    ...botInfo
                });
            }
            const msg = await Bot.makeForwardMsg(msgs);
            await Bot.pickFriend(Number(master)).sendMsg(msg);
            updateInfo.lastCheckCommit = logs[0].commit;
        }
    }
}
//# sourceMappingURL=update.js.map