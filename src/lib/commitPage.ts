import _ from 'lodash'
import fetch from 'node-fetch'
import { mdLogLineToHTML } from '../utils/data.js'
import type { CommitLog } from './update.js'

export const commitPageSuffix = '\\s*(\\d*)$'
const pageSize = 10
// 部分贡献者的 Git 作者名和 GitHub 登录名不同，按本仓库公开提交核对。
const authorIds = new Map([
  ['UCPr', '140959970'], ['ZM-J', '21689514'], ['ZM.J', '21689514'], ['ZMJ', '21689514'],
  ['kissnavel', '53962152'], ['会飞的芒果猫', '116513759'], ['story-x', '45375162']
])
const labels: Record<string, string> = {
  feat: '新增', fix: '修复', perf: '性能', refactor: '重构', style: '样式',
  upd: '更新', update: '更新', docs: '文档', test: '测试', chore: '维护',
  build: '构建', ci: '构建', revert: '回退'
}

function formatCommit(log: CommitLog) {
  // 发布分支的提交标题末尾可能附有开发分支的原始提交号。
  const source = /\s+\[([a-f0-9]{7,40})\]$/i.exec(log.msg)
  const subject = source ? log.msg.slice(0, source.index) : log.msg
  const prefix = /^(\w+)(?:\(([^)]+)\))?[：:]\s*(.+)$/i.exec(subject)
  const type = prefix?.[1].toLowerCase() ?? ''
  const known = Object.hasOwn(labels, type)
  const author = log.author?.trim() || '未知作者'
  return {
    ...log,
    author,
    initial: Array.from(author)[0],
    githubId: log.githubId || authorIds.get(author),
    avatar: '',
    time: log.date.slice(11, 16),
    source: source?.[1],
    label: known ? labels[type] : '更新',
    scope: known ? prefix?.[2] : '',
    tone: type === 'feat' || type === 'fix' ? type : 'other',
    msg: mdLogLineToHTML(_.escape(known && prefix ? prefix[3] : subject))
  }
}

async function githubAvatar(id: string) {
  const response = await fetch(`https://avatars.githubusercontent.com/u/${id}?s=80`, {
    signal: AbortSignal.timeout(2000), size: 256 * 1024, redirect: 'error'
  })
  const type = response.headers.get('content-type')?.split(';')[0]
  if (!response.ok || !type || !/^image\/(png|jpeg|webp|gif)$/.test(type)) return ''
  return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`
}

/** 仅加载本页出现的 GitHub 头像，同一作者复用请求，失败时显示首字。 */
export async function loadCommitAvatars(
  page: Exclude<ReturnType<typeof getCommitPage>, string>, load = githubAvatar
) {
  const avatars = new Map<string, Promise<string>>()
  await Promise.all(page.days.flatMap(day => day.items).map(async item => {
    const id = item.githubId
    if (!id) return
    const avatar = avatars.get(id) ?? load(id).catch(() => '')
    avatars.set(id, avatar)
    item.avatar = await avatar
  }))
}

export function getCommitPage(logs: CommitLog[], check: boolean, page: number, cached = false) {
  const command = check ? '%检查更新' : '%更新日志'
  const rows = check ? logs.filter(log => !log.local) : logs
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  if (!Number.isInteger(page) || page < 1 || page > pages) {
    return pages === 1 ? `仅有一页，请发送 ${command}。` : `共 ${pages} 页，请发送 ${command}1 至 ${command}${pages}。`
  }
  const start = (page - 1) * pageSize
  const days: { date: string, items: ReturnType<typeof formatCommit>[] }[] = []
  for (const log of rows.slice(start, start + pageSize)) {
    const date = log.date.slice(0, 10)
    let day = days.at(-1)
    if (day?.date !== date) {
      day = { date, items: [] }
      days.push(day)
    }
    day.items.push(formatCommit(log))
  }
  return {
    check, cached, count: rows.length, current: logs.find(log => log.current)?.commit,
    days, page, pages, previous: page > 1 ? command + (page - 1) : '',
    next: page < pages ? command + (page + 1) : ''
  }
}
