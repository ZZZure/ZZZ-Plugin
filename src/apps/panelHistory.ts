// @ts-ignore 云崽提供账号绑定
import NoteUser from '../../../genshin/model/mys/NoteUser.js'
import type { ZZZAvatarInfo } from '#interface'
import { rulePrefix } from '../lib/common.js'
import { ZZZPlugin } from '../lib/plugin.js'
import { getPanelHistory, getPanelData } from '../lib/db.js'
import { formatPanelData, resolvePanelChar } from '../lib/avatar.js'
import { historyLimit, panelTime } from '../lib/panelHistory.js'
import { mainDamage } from '../lib/panelRank.js'
import { getSquareAvatar } from '../lib/download.js'
import { optionalImage } from '../lib/playerAvatar.js'
import { damageReady } from '../model/damage/avatar.js'
import settings from '../lib/settings.js'

function summary(panel: ZZZAvatarInfo, time?: number) {
  const weapon = panel.weapon
  const damage = mainDamage(panel)
  return {
    time: panelTime(time), level: panel.level, rank: panel.rank,
    weapon: weapon ? weapon.name + ' · ' + weapon.star + '星 Lv.' + weapon.level : '未装备音擎',
    sets: panel.equip_sets.map(([name, count]) => name + ' ×' + count).join(' / ') || '无套装效果',
    score: panel.equip_score.toFixed(2), value: damage?.value.toFixed(0)
  }
}

const query = /^(.+?)历史面板$/

export class PanelHistory extends ZZZPlugin {
  constructor() {
    super({
      name: '[ZZZ-Plugin]PanelHistory', dsc: '历史面板', event: 'message',
      priority: settings.getConfig('priority')?.panel ?? 70,
      rule: [{ reg: rulePrefix + query.source.slice(1), fnc: 'show' }]
    })
  }

  async show() {
    const match = this.parseMsgPrefix().match(query)
    if (!match) return false
    const role = resolvePanelChar(match[1].trim())
    if (!role) return this.reply('未识别代理人，请检查名称或别名')
    const { id, name } = role
    if (this.e.at && !this.e.atBot) return this.reply('历史面板仅本人可查')
    const mine = await NoteUser.create(this.e.atBot ? this.e.user_id : this.e)
    const uid = String(mine?.getUid('zzz') || '')
    if (!/^\d+$/.test(uid)) return this.reply('请先绑定自己的绝区零 UID')
    const raw = getPanelData(uid).find(item => item.id === id)
    if (!raw) return this.reply('暂无' + name + '面板，请先发送 %更新' + name + '面板')
    const saved = getPanelHistory(uid)[id]
    const entries = saved?.entries ?? []
    await damageReady
    const panel = formatPanelData(raw)
    const left = summary(panel, saved?.updated)
    const common = {
      uid, name, left, theme: panel.panel_theme,
      portrait: await optionalImage(getSquareAvatar(id)), limit: historyLimit, saveId: uid + '-' + id
    }
    const options = { scale: ZZZPlugin.widePageScale, waitUntil: 'load' as const }
    const rows = entries.map((entry, i) => ({
      ...summary(formatPanelData(entry.panel), entry.time), index: i + 1
    }))
    return this.render('panel/history.html', { ...common, rows }, options)
  }
}
