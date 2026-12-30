import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import template from 'art-template'
import { commitPageSuffix, getCommitPage, loadCommitAvatars } from '../dist/lib/commitPage.js'

const render = page => template(fileURLToPath(new URL('../resources/help/commit.html', import.meta.url)), {
  ...page,
  defaultLayout: fileURLToPath(new URL('../resources/common/layout/index.html', import.meta.url)),
  sys: { resourcesPath: '', currentPath: '', scale: '', createdby: '' }
})
const logs = Array.from({ length: 24 }, (_, i) => ({
  commit: String(i).padStart(7, '0'), date: i < 4 ? '2026-12-31 00:43:12' : '2026-12-30 14:06:31',
  msg: 'feat(gacha): 更新 `%抽卡分析` <img src=x> [dca80cc]', local: i % 2 === 0, current: i === 0
}))

test('更新日志按日期分组，切页保留顺序、当前提交和前后页指令', () => {
  const rule = new RegExp('^(插件)?更新日志' + commitPageSuffix)
  for (const msg of ['更新日志', '插件更新日志 2', '更新日志3']) assert.match(msg, rule)
  assert.doesNotMatch('更新日志abc', rule)
  const pages = [1, 2, 3].map(page => getCommitPage(logs, false, page))
  assert.deepEqual(pages[0].days.map(day => day.items.length), [4, 6])
  assert.deepEqual(pages.flatMap(p => p.days.flatMap(d => d.items.map(item => item.commit))), logs.map(l => l.commit))
  assert.equal(pages[1].current, logs[0].commit)
  assert.equal(pages[1].next, '%更新日志3')
  assert.equal(pages[1].previous, '%更新日志1')
  assert.equal(pages[2].next, '')
  assert.match(getCommitPage(logs, false, 4), /共 3 页/)
  assert.match(getCommitPage(logs, false, 0), /共 3 页/)
})

test('检查更新只展示远端差异，先过滤再分页，保留源提交号并转义标题', () => {
  const page = getCommitPage(logs, true, 2)
  assert.equal(page.count, 12)
  assert.equal(page.previous, '%检查更新1')
  assert.equal(page.next, '')
  assert.deepEqual(page.days[0].items.map(item => item.commit), ['0000021', '0000023'])
  const html = render(page)
  assert.match(html, /源提交 dca80cc/)
  assert.match(html, /新增/)
  assert.match(html, /<span class="cmd">%抽卡分析<\/span>/)
  assert.doesNotMatch(html, /<img src=x>/)
})

test('检查更新在同步成功且没有差异时才展示已是最新', () => {
  const local = logs.filter(log => log.local)
  assert.match(render(getCommitPage(local, true, 1)), /已是最新/)
  const cached = render(getCommitPage(local, true, 1, true))
  assert.match(cached, /远端刷新失败/)
  assert.doesNotMatch(cached, /已是最新/)
  assert.match(render(getCommitPage(logs, true, 1, true)), /本地缓存/)
})

test('只获取当页作者头像并复用相同 ID，缺图和请求失败时保留作者和首字', async () => {
  const entries = logs.slice(0, 11).map(log => ({ ...log, author: 'UCPr' }))
  entries[1] = { ...entries[1], author: 'ZM.J' }
  entries[2] = { ...entries[2], author: '测试<作者>' }
  entries[3] = { ...entries[3], githubId: '123' }
  entries[10] = { ...entries[10], githubId: '456' }
  const calls = []
  const page = getCommitPage(entries, false, 1)
  await loadCommitAvatars(page, async id => {
    calls.push(id)
    if (id === '21689514') throw Error('offline')
    return 'avatar-' + id
  })
  assert.deepEqual(calls, ['140959970', '21689514', '123'])
  const [first, failed, unknown, other] = page.days[0].items
  assert.equal(first.avatar, 'avatar-140959970')
  assert.equal(failed.avatar, '')
  assert.equal(failed.initial, 'Z')
  assert.equal(unknown.initial, '测')
  assert.equal(other.avatar, 'avatar-123')
  const html = render(page)
  assert.match(html, /ZM\.J/)
  assert.match(html, /src="avatar-123"/)
  assert.doesNotMatch(html, /测试<作者>/)
})
