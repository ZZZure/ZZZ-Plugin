// node scripts/collect-panel-colors.mjs <面板目录> [其他目录...]。仅导出角色 ID、皮肤 ID 和校验过的 RGB。
import fs from 'node:fs'
import path from 'node:path'

const target = new URL('../resources/map/PanelColors.json', import.meta.url)
const colors = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')) : {}
const dirs = process.argv.slice(2)
if (!dirs.length) throw Error('请指定面板目录')
let skipped = 0
const observed = new Map()
function collect(id, skin, raw) {
  if (!/^\d{4}$/.test(id) || !/^\d{1,9}$/.test(skin) || !/^#[\da-f]{6}$/i.test(raw)) return
  const key = id + '/' + skin
  const color = raw.toLowerCase()
  if (observed.has(key) && observed.get(key) !== color) throw Error('同一皮肤出现不同配色，请先核对 ' + key)
  observed.set(key, color)
  colors[id] ??= {}
  colors[id][skin] = color
}
function visit(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) visit(file)
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue
    let rows
    try { rows = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { skipped++; continue }
    if (!Array.isArray(rows)) continue
    for (const row of rows) {
      if (!row?.id) continue
      const skin = row.skin_id || row.role_vertical_painting_url?.match(/role_vertical_painting_\d+_(\d+)\./)?.[1] || 0
      collect(row.id, skin, row.vertical_painting_color)
      for (const item of row.skin_list ?? []) {
        collect(row.id, item.skin_id, item.skin_vertical_painting_color)
        if (item.is_original) collect(row.id, 0, item.skin_vertical_painting_color)
      }
    }
  }
}
dirs.forEach(visit)
if (!observed.size) throw Error('没有提取到有效配色')
fs.writeFileSync(target, JSON.stringify(colors, null, 2) + '\n')
console.log('代理人', Object.keys(colors).length, '采集色值', observed.size, '跳过的异常文件', skipped)
