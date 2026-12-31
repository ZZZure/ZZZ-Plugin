import fs from 'fs'
import path from 'path'
import { pluginPath } from './path.js'
import { mdLogLineToHTML } from '../utils/data.js'

// 更新日志文件位置
const _logPath = path.join(pluginPath, 'CHANGELOG.md')

interface Change {
  section: string
  title: string
  logs: string[]
}
interface Release {
  version: string
  logs: Change[]
}

// 一级标题标记版本，二级标题可选。保留原有的扁平日志和缩进子项。
export function parseChangelogs(source: string) {
  const releases: Release[] = []
  let section = ''
  for (const line of source.split(/\r?\n/)) {
    const header = /^#\s*([\w.~]+)\s*$/.exec(line)
    if (header) {
      releases.push({ version: header[1], logs: [] })
      section = ''
      continue
    }
    const heading = /^##\s+(.+)$/.exec(line)
    if (heading) {
      section = heading[1].trim()
      continue
    }
    const release = releases.at(-1)
    const item = /^(\s*)[-*]\s+(.+)$/.exec(line)
    if (!release || !item) continue
    const title = mdLogLineToHTML(item[2])
    const parent = release.logs.at(-1)
    if (item[1].length >= 2 && parent?.section === section) parent.logs.push(title)
    else release.logs.push({ section, title, logs: [] })
  }
  return releases
}

// 更新日志缺失或读取失败时，其余插件功能仍可加载。
let changelogs: Release[] = []
try {
  changelogs = parseChangelogs(fs.readFileSync(_logPath, 'utf8'))
} catch {
  // getVersionPage 会提示暂无日志。
}

// 只匹配当前日志已有的分类名，以免接管其他查询。
const names = changelogs[0] ? sectionsFor(changelogs[0]).map(section => section.title) : []
const filters = names.map(name => name.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'))
export const versionPattern = '(?:插件)?(?:历史版本|版本\\s*(?:' +
  ['历史', '列表', '\\d+(?:\\.\\d+)*(?:\\s+\\d+)?', ...filters].join('|') + ')?)$'

function sectionsFor(release: Release) {
  const sections: { title: string, logs: Change[] }[] = []
  for (const log of release.logs) {
    const title = log.section || '更新内容'
    const previous = sections.at(-1)
    if (previous?.title === title && previous.logs.length < 9) previous.logs.push(log)
    else sections.push({ title, logs: [log] })
  }
  // 保留首段原名，续页提供唯一的分类名，确保按名和按编号都能访问。
  const titles = new Set(sections.map(section => section.title))
  const counts = new Map<string, number>()
  for (const section of sections) {
    const base = section.title
    let n = (counts.get(base) ?? 0) + 1
    if (n > 1) {
      while (titles.has(base + '（' + n + '）')) n++
      section.title = base + '（' + n + '）'
    }
    counts.set(base, n)
  }
  return sections
}

export function getVersionPage(message: string, releases = changelogs) {
  if (!releases.length) return '暂未找到插件版本日志。'
  const latest = releases[0].version
  const query = message.replace(/^插件/, '').replace(/^版本\s*/, '')
  const example = releases.find(r => r.version !== latest && r.logs.length > 1)?.version ?? latest
  if (['历史版本', '历史', '列表'].includes(query)) {
    const series = new Map<string, { version: string, count: number }[]>()
    for (const release of releases) {
      const key = release.version.split('.')[0]
      if (!series.has(key)) series.set(key, [])
      series.get(key)!.push({ version: release.version, count: release.logs.length })
    }
    return {
      mode: 'history', saveId: 'history', latest, example, count: releases.length,
      series: Array.from(series, ([major, items]) => ({ major, items }))
    }
  }
  // 版本号必须含有小数点，纯数字是最新版本的分类编号。
  const [number, selector = ''] = query.includes('.') ? query.split(/\s+/) : [latest, query]
  const release = releases.find(item => item.version === number)
  if (!release) return '未找到版本 ' + number + '，发送 %历史版本 查看可用版本号。'
  const sections = sectionsFor(release)
  if (!sections.length) return '版本 ' + number + ' 暂无更新内容。'
  const command = number === latest ? '%版本' : '%版本' + number
  const shortcut = (id: number) => command + (number === latest ? '' : ' ') + id
  const info = { latest, number, command, count: release.logs.length, total: sections.length }
  if (!selector && sections.length > 1) {
    return {
      ...info, mode: 'directory', saveId: number + '-directory', example,
      categories: sections.map(({ title, logs }, index) => ({
        title, count: logs.length, preview: logs[0].title, command: shortcut(index + 1)
      }))
    }
  }
  const id = !selector ? 1 : /^\d+$/.test(selector) ? Number(selector) :
    sections.findIndex(section => section.title === selector) + 1
  const section = sections[id - 1]
  if (!section) return '没有该分类，发送 ' + command + ' 查看版本 ' + number + ' 的更新内容。'
  return {
    ...info, mode: 'detail', saveId: number + '-' + id, id, section,
    next: id < sections.length ? shortcut(id + 1) : undefined
  }
}

const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'))

// 读取Yunzai-Bot的版本号
const yunzaiVersion = packageJson.version

// 判断是否为Yunzai-Bot v3
const isV3 = yunzaiVersion[0] === '3'

// 是否为喵（默认为否）
let isMiao = false
// bot名称
let name = 'Yunzai-Bot'
if (packageJson.name === 'miao-yunzai') {
  // 如果是喵，将 isMiao 设置为 true，name 设置为 Miao-Yunzai
  isMiao = true
  name = 'Miao-Yunzai'
} else if (packageJson.name === 'trss-yunzai') {
  // 如果是 TRSS-Yunzai，将 isMiao 设置为 true，name 设置为 TRSS-Yunzai
  isMiao = true
  name = 'TRSS-Yunzai'
} else if (packageJson.name === 'MangoCat-Yunzai') {
  // MangoCat-Yunzai 为 Miao 衍生分支，沿用 isMiao 约定
  isMiao = true
  name = 'MangoCat-Yunzai'
}

// 导出版本信息
const version = {
  isV3,
  isMiao,
  name,
  get version() {
    return changelogs[0]?.version ?? ''
  },
  get yunzai() {
    return yunzaiVersion
  },
  get changelogs() {
    return changelogs
  },
}

export default version
