import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import settings from '../lib/settings.js';
import { maintenance } from './manage/maintenance.js';
import manage from './manage/index.js';
import _ from 'lodash';
export class Manage extends ZZZPlugin {
    maintenance = maintenance;
    showSettings;
    downloadAll;
    deleteAll;
    setDefaultGuide;
    setMaxForwardGuide;
    setRenderPrecision;
    setRecallMsg;
    setRefreshGachaInterval;
    setGachaDetails;
    setRefreshPanelInterval;
    setRefreshCharInterval;
    setPanelButtons;
    addAlias;
    deleteAlias;
    listAlias;
    uploadCharacterImg;
    getCharacterImages;
    deleteCharacterImg;
    getChangeLog;
    getCommitLog;
    hasUpdate;
    enableAutoUpdatePush;
    setCheckUpdateCron;
    setDefaultDevice;
    toSetDefaultDevice;
    switchGroupRank;
    resetGroupRank;
    constructor() {
        super({
            name: '[ZZZ-Plugin]Manage',
            dsc: 'zzzmanage',
            event: 'message',
            priority: _.get(settings.getConfig('priority'), 'manage', 70),
            rule: [
                {
                    reg: `${rulePrefix}(?:清(?:理|除)(?:排名|图片|日历|帮助|插件)缓存|(?:确认)?恢复(?:渲染|排名|抽卡|面板)默认设置)$`,
                    fnc: 'maintenance'
                },
                {
                    reg: `${rulePrefix}(?:插件)?设置$`,
                    fnc: 'showSettings'
                },
                {
                    reg: `${rulePrefix}下载(全部|所有)资源$`,
                    fnc: 'downloadAll'
                },
                {
                    reg: `${rulePrefix}删除(全部|所有)资源$`,
                    fnc: 'deleteAll'
                },
                {
                    reg: `${rulePrefix}设置默认攻略(\\d+|all)$`,
                    fnc: 'setDefaultGuide'
                },
                {
                    reg: `${rulePrefix}设置所有攻略显示个数(\\d+)$`,
                    fnc: 'setMaxForwardGuide'
                },
                {
                    reg: `${rulePrefix}设置渲染精度(\\d+)$`,
                    fnc: 'setRenderPrecision'
                },
                {
                    reg: `${rulePrefix}设置撤回时间(\\d+)$`,
                    fnc: 'setRecallMsg'
                },
                {
                    reg: `${rulePrefix}刷新抽卡间隔(\\d+)$`,
                    fnc: 'setRefreshGachaInterval'
                },
                {
                    reg: `${rulePrefix}(开启|关闭)抽卡明细补充$`,
                    fnc: 'setGachaDetails'
                },
                {
                    reg: `${rulePrefix}刷新面板间隔(\\d+)$`,
                    fnc: 'setRefreshPanelInterval'
                },
                {
                    reg: `${rulePrefix}刷新角色间隔(\\d+)$`,
                    fnc: 'setRefreshCharInterval'
                },
                {
                    reg: `${rulePrefix}(开启|关闭)(QQBot)?面板按钮$`,
                    fnc: 'setPanelButtons'
                },
                {
                    reg: `${rulePrefix}添加(\\S+)别名(\\S+)$`,
                    fnc: 'addAlias'
                },
                {
                    reg: `${rulePrefix}删除别名(\\S+)$`,
                    fnc: 'deleteAlias'
                },
                {
                    reg: `${rulePrefix}(\\S+)别名$`,
                    fnc: 'listAlias'
                },
                {
                    reg: `${rulePrefix}(上传|添加)(\\S+)(角色|面板)图$`,
                    fnc: 'uploadCharacterImg'
                },
                {
                    reg: `${rulePrefix}(获取|查看)(\\S+)(角色|面板)图(\\d+)?$`,
                    fnc: 'getCharacterImages'
                },
                {
                    reg: `${rulePrefix}删除(\\S+)(角色|面板)图(.+)$`,
                    fnc: 'deleteCharacterImg'
                },
                {
                    reg: rulePrefix + manage.rank.groupRankPattern.source,
                    fnc: 'switchGroupRank'
                },
                {
                    reg: rulePrefix + manage.version.versionPattern,
                    fnc: 'getChangeLog'
                },
                {
                    reg: `${rulePrefix}(插件)?更新日志${manage.version.commitPageSuffix}`,
                    fnc: 'getCommitLog'
                },
                {
                    reg: `${rulePrefix}(插件)?检查更新${manage.version.commitPageSuffix}`,
                    fnc: 'hasUpdate'
                },
                {
                    reg: `${rulePrefix}设置默认设备`,
                    fnc: 'setDefaultDevice'
                },
                {
                    reg: `${rulePrefix}(开启|关闭)更新推送$`,
                    fnc: 'enableAutoUpdatePush'
                },
                {
                    reg: `${rulePrefix}设置检查更新时间(.+)$`,
                    fnc: 'setCheckUpdateCron'
                },
                {
                    reg: `${rulePrefix}(重置|清空)(式舆防卫战|式舆|深渊|防卫战|防卫|角色|面板|全部|活动|危局|临界|拟境|启幕编演|启幕|编演|爬塔(?:[Ss][1-4])?)排名$`,
                    fnc: 'resetGroupRank'
                }
            ]
        });
        this.showSettings = manage.config.showSettings;
        this.downloadAll = manage.assets.downloadAll;
        this.deleteAll = manage.assets.deleteAll;
        this.setDefaultGuide = manage.guides.setDefaultGuide;
        this.setMaxForwardGuide = manage.guides.setMaxForwardGuide;
        this.setRenderPrecision = manage.config.setRenderPrecision;
        this.setRecallMsg = manage.config.setRecallMsg;
        this.setRefreshGachaInterval = manage.config.setRefreshGachaInterval;
        this.setGachaDetails = manage.config.setGachaDetails;
        this.setRefreshPanelInterval = manage.config.setRefreshPanelInterval;
        this.setRefreshCharInterval = manage.config.setRefreshCharInterval;
        this.setPanelButtons = manage.config.setPanelButtons;
        this.addAlias = manage.alias.addAlias;
        this.deleteAlias = manage.alias.deleteAlias;
        this.listAlias = manage.alias.listAlias;
        this.uploadCharacterImg = manage.panel.uploadCharacterImg;
        this.getCharacterImages = manage.panel.getCharacterImages;
        this.deleteCharacterImg = manage.panel.deleteCharacterImg;
        this.getChangeLog = manage.version.getChangeLog;
        this.getCommitLog = manage.version.getCommitLog;
        this.hasUpdate = manage.version.hasUpdate;
        this.enableAutoUpdatePush = manage.version.enableAutoUpdatePush;
        this.setCheckUpdateCron = manage.version.setCheckUpdateCron;
        this.setDefaultDevice = manage.device.setDefaultDevice;
        this.toSetDefaultDevice = manage.device.toSetDefaultDevice;
        this.switchGroupRank = manage.rank.switchGroupRank;
        this.resetGroupRank = manage.rank.resetGroupRank;
    }
}
//# sourceMappingURL=manage.js.map