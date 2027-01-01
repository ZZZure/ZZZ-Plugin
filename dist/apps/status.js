import { readdir, access, constants } from 'node:fs/promises';
import path from 'node:path';
import { rulePrefix } from '../lib/common.js';
import { ZZZPlugin } from '../lib/plugin.js';
import { dataPath } from '../lib/path.js';
import { isRankEnabled } from '../lib/rank.js';
import { rankCacheSize } from '../lib/panelRank.js';
import { imageStats } from '../lib/publicImages.js';
import { calendarStatus } from '../lib/officialCalendar.js';
import { helpImages } from '../lib/help.js';
import settings from '../lib/settings.js';
import version from '../lib/version.js';
async function files(folder) {
    try {
        const list = await readdir(path.join(dataPath, folder), { withFileTypes: true });
        if (folder === 'panelHistory') {
            const names = list.filter(item => item.isDirectory() ? /^\d+$/.test(item.name) : item.isFile() && /^\d+\.json$/.test(item.name));
            return new Set(names.map(item => item.name.split('.')[0])).size;
        }
        return list.filter(item => item.isFile() && /^\d+\.json$/.test(item.name)).length;
    }
    catch (error) {
        return error.code === 'ENOENT' ? 0 : '读取失败';
    }
}
async function ping() {
    const start = Date.now();
    let timer;
    try {
        const reply = await Promise.race([
            redis.ping(), new Promise(resolve => { timer = setTimeout(resolve, 1500); })
        ]);
        return reply === 'PONG' ? (Date.now() - start) + ' ms' : '未响应';
    }
    catch {
        return '不可用';
    }
    finally {
        clearTimeout(timer);
    }
}
export class Status extends ZZZPlugin {
    constructor() {
        super({
            name: '[ZZZ-Plugin]Status', dsc: '插件状态', event: 'message',
            priority: settings.getConfig('priority')?.manage ?? 70,
            rule: [{ reg: rulePrefix + '插件状态$', fnc: 'status' }]
        });
    }
    async status() {
        if (!this.e.isMaster)
            return this.reply('仅限机器人主人查看插件状态');
        const [redisTime, writable, panels, snapshots, pulls, official] = await Promise.all([
            ping(), access(dataPath, constants.R_OK | constants.W_OK).then(() => true, () => false),
            files('panel'), files('panelHistory'), files('gacha'), files('gachaHistory')
        ]);
        const images = imageStats();
        const { precision, quality } = ZZZPlugin.renderSettings();
        const minutes = Math.floor(process.uptime() / 60);
        const memory = process.memoryUsage();
        const healthy = redisTime.endsWith('ms') && writable;
        const sections = [
            { title: '运行环境', rows: [
                    ['机器人进程已运行', Math.floor(minutes / 1440) + ' 天 ' + Math.floor(minutes / 60) % 24 + ' 小时 ' + minutes % 60 + ' 分'],
                    ['Node.js', process.version + ' · ' + process.platform],
                    ['进程内存 RSS', Math.round(memory.rss / 1048576) + ' MB'],
                    ['已用堆内存', Math.round(memory.heapUsed / 1048576) + ' MB'],
                    ['Redis 延迟', redisTime], ['数据目录权限', writable ? '可读写' : '异常']
                ] },
            { title: '本地数据', rows: [
                    ['面板账号', panels], ['历史面板账号', snapshots], ['逐抽明细账号', pulls], ['官方调频账号', official]
                ] },
            { title: '服务与缓存', rows: [
                    ['群排名总开关', isRankEnabled() ? '开启' : '关闭'], ['角色排名缓存', rankCacheSize() + ' 条'],
                    ['日历更新', calendarStatus()], ['帮助图缓存', [...helpImages.values()].filter(item => item.expires > Date.now()).length + ' 张'],
                    ['公共图标缓存', images.cached + ' 张'], ['图片下载', images.active + ' 进行中 · ' + images.waiting + ' 等待'],
                    ['渲染精度', precision + '%'], ['JPEG 质量', quality]
                ] }
        ];
        const data = { sections, healthy, plugin: version.version, bot: version.name + ' ' + version.yunzai };
        const image = await this.render('help/status.html', data, {
            scale: ZZZPlugin.widePageScale, waitUntil: 'load', retType: 'base64'
        }).catch(() => false);
        return this.reply(image || sections.map(s => s.title + '\n' + s.rows.map(row => row.join('  ')).join('\n')).join('\n\n'));
    }
}
//# sourceMappingURL=status.js.map