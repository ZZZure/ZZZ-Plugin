import { pluginName, pluginPath } from './path.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import _ from 'lodash';
const runFile = promisify(execFile);
let Update = null;
try {
    Update = (await import('../../../other/update.js').catch(e => null))?.update;
    Update ||= (await import('../../system/apps/update.js')).update;
}
catch (e) {
    logger.error(`[${pluginName}]未获取到更新js ${logger.yellow('更新功能')} 将无法使用`);
}
let ZZZUpdate = null;
if (Update) {
    ZZZUpdate = class ZZZUpdate extends Update {
        remoteCached = false;
        async handleLog(remote = false) {
            const opts = { cwd: pluginPath, windowsHide: true };
            const args = ['log', '-100', '--format=%h%x00%cd%x00%an%x00%ae%x00%s', '--date=format:%Y-%m-%d %H:%M:%S'];
            if (remote) {
                try {
                    await runFile('git', ['fetch', 'origin', 'main'], opts);
                    this.remoteCached = false;
                }
                catch {
                    this.remoteCached = true;
                }
                args.push('origin/main');
            }
            const { stdout } = await runFile('git', args, opts);
            if (!stdout)
                throw new Error('未获取到更新日志');
            const log = [];
            let current = true;
            for (const str of stdout.split(/\r?\n/)) {
                if (!str)
                    continue;
                const [id, date, author, email, msg] = str.split('\0');
                if (msg == null || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(date)) {
                    throw new Error('提交记录格式异常');
                }
                if (id === this.oldCommitId)
                    break;
                if (msg.includes('Merge'))
                    continue;
                const commit = {
                    commit: id,
                    date,
                    author: /\S+@\S+/.test(author) ? '' : author,
                    githubId: /^(\d+)\+[^@]+@users\.noreply\.github\.com$/i.exec(email)?.[1],
                    msg,
                    local: !remote,
                    current: false,
                };
                if (!remote && current) {
                    commit.current = true;
                    current = false;
                }
                log.push(commit);
            }
            return log;
        }
        async getZZZLog() {
            const log = await this.handleLog();
            return log;
        }
        async getZZZRemoteLog() {
            const log = await this.handleLog(true);
            return log;
        }
        async getZZZAllLog() {
            const localLog = await this.getZZZLog();
            const remoteLog = await this.getZZZRemoteLog();
            const logs = _.unionBy(localLog, remoteLog, 'commit');
            logs.sort((a, b) => {
                return new Date(b.date).getTime() - new Date(a.date).getTime();
            });
            return logs;
        }
        async hasUpdate() {
            const logs = await this.getZZZAllLog();
            const newLogs = logs.filter(log => !log.local);
            const result = {
                hasUpdate: false,
                logs: [],
            };
            if (newLogs.length) {
                result.hasUpdate = true;
                result.logs = newLogs;
            }
            return result;
        }
    };
}
export { ZZZUpdate };
//# sourceMappingURL=update.js.map