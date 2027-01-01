import fs from 'fs';
import path from 'path';
import { pluginPath } from './path.js';
import { mdLogLineToHTML } from '../utils/data.js';
const _logPath = path.join(pluginPath, 'CHANGELOG.md');
export function parseChangelogs(source) {
    const releases = [];
    let section = '';
    for (const line of source.split(/\r?\n/)) {
        const header = /^#\s*([\w.~]+)\s*$/.exec(line);
        if (header) {
            releases.push({ version: header[1], logs: [] });
            section = '';
            continue;
        }
        const heading = /^##\s+(.+)$/.exec(line);
        if (heading) {
            section = heading[1].trim();
            continue;
        }
        const release = releases.at(-1);
        const item = /^(\s*)[-*]\s+(.+)$/.exec(line);
        if (!release || !item)
            continue;
        const title = mdLogLineToHTML(item[2]);
        const parent = release.logs.at(-1);
        if (item[1].length >= 2 && parent?.section === section)
            parent.logs.push(title);
        else
            release.logs.push({ section, title, logs: [] });
    }
    return releases;
}
let changelogs = [];
try {
    changelogs = parseChangelogs(fs.readFileSync(_logPath, 'utf8'));
}
catch {
}
const names = changelogs[0] ? sectionsFor(changelogs[0]).map(section => section.title) : [];
const filters = names.map(name => name.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'));
export const versionPattern = '(?:插件)?(?:历史版本|版本\\s*(?:' +
    ['历史', '列表', '\\d+(?:\\.\\d+)*(?:\\s+\\d+)?', ...filters].join('|') + ')?)$';
function sectionsFor(release) {
    const sections = [];
    for (const log of release.logs) {
        const title = log.section || '更新内容';
        const previous = sections.at(-1);
        if (previous?.title === title && previous.logs.length < 9)
            previous.logs.push(log);
        else
            sections.push({ title, logs: [log] });
    }
    const titles = new Set(sections.map(section => section.title));
    const counts = new Map();
    for (const section of sections) {
        const base = section.title;
        let n = (counts.get(base) ?? 0) + 1;
        if (n > 1) {
            while (titles.has(base + '（' + n + '）'))
                n++;
            section.title = base + '（' + n + '）';
        }
        counts.set(base, n);
    }
    return sections;
}
export function getVersionPage(message, releases = changelogs) {
    if (!releases.length)
        return '暂未找到插件版本日志。';
    const latest = releases[0].version;
    const query = message.replace(/^插件/, '').replace(/^版本\s*/, '');
    const example = releases.find(r => r.version !== latest && r.logs.length > 1)?.version ?? latest;
    if (['历史版本', '历史', '列表'].includes(query)) {
        const series = new Map();
        for (const release of releases) {
            const key = release.version.split('.')[0];
            if (!series.has(key))
                series.set(key, []);
            series.get(key).push({ version: release.version, count: release.logs.length });
        }
        return {
            mode: 'history', saveId: 'history', latest, example, count: releases.length,
            series: Array.from(series, ([major, items]) => ({ major, items }))
        };
    }
    const [number, selector = ''] = query.includes('.') ? query.split(/\s+/) : [latest, query];
    const release = releases.find(item => item.version === number);
    if (!release)
        return '未找到版本 ' + number + '，发送 %历史版本 查看可用版本号。';
    const sections = sectionsFor(release);
    if (!sections.length)
        return '版本 ' + number + ' 暂无更新内容。';
    const command = number === latest ? '%版本' : '%版本' + number;
    const shortcut = (id) => command + (number === latest ? '' : ' ') + id;
    const info = { latest, number, command, count: release.logs.length, total: sections.length };
    if (!selector && sections.length > 1) {
        return {
            ...info, mode: 'directory', saveId: number + '-directory', example,
            categories: sections.map(({ title, logs }, index) => ({
                title, count: logs.length, preview: logs[0].title, command: shortcut(index + 1)
            }))
        };
    }
    const id = !selector ? 1 : /^\d+$/.test(selector) ? Number(selector) :
        sections.findIndex(section => section.title === selector) + 1;
    const section = sections[id - 1];
    if (!section)
        return '没有该分类，发送 ' + command + ' 查看版本 ' + number + ' 的更新内容。';
    return {
        ...info, mode: 'detail', saveId: number + '-' + id, id, section,
        next: id < sections.length ? shortcut(id + 1) : undefined
    };
}
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const yunzaiVersion = packageJson.version;
const isV3 = yunzaiVersion[0] === '3';
let isMiao = false;
let name = 'Yunzai-Bot';
if (packageJson.name === 'miao-yunzai') {
    isMiao = true;
    name = 'Miao-Yunzai';
}
else if (packageJson.name === 'trss-yunzai') {
    isMiao = true;
    name = 'TRSS-Yunzai';
}
else if (packageJson.name === 'MangoCat-Yunzai') {
    isMiao = true;
    name = 'MangoCat-Yunzai';
}
const version = {
    isV3,
    isMiao,
    name,
    get version() {
        return changelogs[0]?.version ?? '';
    },
    get yunzai() {
        return yunzaiVersion;
    },
    get changelogs() {
        return changelogs;
    },
};
export default version;
//# sourceMappingURL=version.js.map