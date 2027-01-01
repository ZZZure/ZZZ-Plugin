import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import version, { getVersionPage, parseChangelogs, versionPattern } from '../dist/lib/version.js'
import { rulePrefix } from './helpers/panel-fixture.mjs'

const markdown = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')

test('图片页脚使用更新日志首个版本号', () => {
  assert.equal(version.version, markdown.match(/^# (\S+)/m)[1])
  assert.equal(version.changelogs[0].version, version.version)
  assert.ok(version.changelogs[0].logs.length > 0)
})

test('version cards include every release and its Markdown list items, including the final section', () => {
  const sections = markdown.split(/^# /m).slice(1)
  assert.equal(version.changelogs.length, sections.length)
  for (const [i, section] of sections.entries()) {
    const [heading, ...lines] = section.split(/\r?\n/)
    const { version: number, logs } = version.changelogs[i]
    assert.equal(number, heading.trim())
    assert.equal(logs.length, lines.filter(line => /^[-*] /.test(line)).length)
    assert.ok(logs.every(item => item.title.trim()))
  }
})

test('版本页按日志小标题生成分类，可用编号和分类名查看每一条内容', () => {
  const rule = new RegExp(rulePrefix + versionPattern)
  const home = getVersionPage('版本')
  assert.deepEqual(home, getVersionPage('插件版本'))
  assert.deepEqual(home, getVersionPage('版本' + version.version))
  assert.equal(home.count, version.changelogs[0].logs.length)
  const entries = home.mode === 'detail' ? home.section.logs : []
  for (const [i, group] of (home.categories ?? []).entries()) {
    for (const cmd of [group.command.slice(1), '版本' + group.title, '插件版本 ' + (i + 1)]) {
      assert.match('#绝区零' + cmd, rule)
      const page = getVersionPage(cmd)
      assert.equal(page.id, i + 1)
      assert.equal(page.section.title, group.title)
      assert.equal(page.section.logs.length, group.count)
      assert.equal(page.next, home.categories[i + 1]?.command)
    }
    entries.push(...getVersionPage('版本' + (i + 1)).section.logs)
  }
  assert.deepEqual(entries, version.changelogs[0].logs)
  assert.match(getVersionPage('版本99'), /没有该分类/)
  assert.match(getVersionPage('版本9.9.9'), /%历史版本/)
  assert.match(getVersionPage('版本', []), /暂无|暂未/)
  for (const msg of ['更新日志', '插件更新日志', '版本卡池', '版本号', '新版本', '版本2.5.3abc']) {
    assert.doesNotMatch('#zzz' + msg, rule)
  }
})

test('多分类日志支持按名称、序号切换，末页不显示下一分类', () => {
  const releases = parseChangelogs('# 3.0.0\n## 角色排名\n- 更新排名\n## 抽卡分析\n- 更新抽卡')
  const home = getVersionPage('版本', releases)
  assert.equal(home.mode, 'directory')
  assert.deepEqual(home.categories.map(item => item.command), ['%版本1', '%版本2'])
  assert.equal(getVersionPage('版本角色排名', releases).next, '%版本2')
  const last = getVersionPage('版本2', releases)
  assert.deepEqual(last, getVersionPage('版本抽卡分析', releases))
  assert.equal(last.next, undefined)
})

test('历史版本索引可逐一访问，保留版本号精度和原始顺序', () => {
  const rule = new RegExp(rulePrefix + versionPattern)
  const history = getVersionPage('历史版本')
  assert.equal(history.count, version.changelogs.length)
  for (const alias of ['版本列表', '版本历史', '插件历史版本', '插件版本列表']) {
    assert.match('#zzz' + alias, rule)
    assert.deepEqual(getVersionPage(alias), history)
  }
  const releases = history.series.flatMap(group => group.items)
  assert.deepEqual(releases.map(r => r.version), version.changelogs.map(r => r.version))
  for (const release of releases) {
    const message = '版本' + release.version
    assert.match('/zzz' + message, rule)
    const page = getVersionPage(message)
    assert.equal(page.number, release.version)
    assert.equal(page.count, release.count)
    assert.ok(page.categories || page.section.logs.length > 0)
  }
  assert.equal(getVersionPage('版本0.05').number, '0.05')
})

test('旧版无分类的长日志分段显示，保留子项，切换版本后重置分类', () => {
  const text = ['# 4.0', '## 常用指令', '- 本次更新', '  * 子项', '# 3.0',
    ...Array.from({ length: 20 }, (_, i) => '* 功能' + (i + 1))].join('\r\n')
  const releases = parseChangelogs(text)
  assert.deepEqual(getVersionPage('版本', releases).section.logs[0].logs, ['子项'])
  assert.equal(releases[1].logs[0].section, '')
  const page = getVersionPage('版本3.0', releases)
  assert.deepEqual(page.categories.map(g => g.count), [9, 9, 2])
  const children = page.categories.map(g => getVersionPage(g.command.slice(1), releases))
  assert.deepEqual(children.flatMap(group => group.section.logs), releases[1].logs)
})

test('日志超过九条时续页可按名查询，避免覆盖现有分类', () => {
  const releases = parseChangelogs(['# 3.0.0', '## 角色排名',
    ...Array.from({ length: 19 }, (_, i) => '- 更新' + i), '## 角色排名（2）', '- 其他'].join('\n'))
  const home = getVersionPage('版本', releases)
  assert.deepEqual(home.categories.map(group => group.title), ['角色排名', '角色排名（3）', '角色排名（4）', '角色排名（2）'])
  for (const group of home.categories) {
    assert.deepEqual(getVersionPage('版本' + group.title, releases), getVersionPage(group.command.slice(1), releases))
  }
})
