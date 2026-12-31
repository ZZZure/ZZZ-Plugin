// @ts-ignore 云崽提供账号绑定
import NoteUser from '../../../genshin/model/mys/NoteUser.js'
import type { Mys, ZZZAvatarInfo } from '#interface'
import { rulePrefix } from '../lib/common.js'
import { ZZZPlugin } from '../lib/plugin.js'
import { getPanelHistory, getPanelData } from '../lib/db.js'
import { formatPanelData, resolvePanelChar } from '../lib/avatar.js'
import { comparePanels, compareValue, historyLimit, panelTime } from '../lib/panelHistory.js'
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
    score: panel.equip_score.toFixed(2), skill: damage?.name, value: damage?.value.toFixed(0),
    skills: [0, 1, 2, 3, 6, 5].map(id => panel.skills?.find(s => s.skill_type === id)?.level ?? '—').join(' / ')
  }
}

const query = /^(.+?)(历史面板|面板对比)(\d*)$/

export class PanelHistory extends ZZZPlugin {
  constructor() {
    super({
      name: '[ZZZ-Plugin]PanelHistory', dsc: '历史面板与面板对比', event: 'message',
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
    const history = match[2] === '历史面板'
    const target = this.e.at && !this.e.atBot ? this.e.at : undefined
    if (target && (history || match[3])) return this.reply('历史面板仅本人可查。与群友对比请发送 %' + name + '面板对比 @群友')
    if (target && (!this.e.group_id || this.e.isPrivate || settings.getConfig('config').query?.others === false)) {
      return this.reply('当前会话不允许对比他人面板')
    }
    // 直接查双方绑定，避免 getUID 在 @ 时切换事件的发送者。
    const mine = await NoteUser.create(target || this.e.atBot ? this.e.user_id : this.e)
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
    if (history && !match[3]) {
      const rows = entries.map((entry, i) => ({
        ...summary(formatPanelData(entry.panel), entry.time), index: i + 1
      }))
      return this.render('panel/history.html', { ...common, rows }, options)
    }

    const number = Number(match[3] || 1)
    const entry = entries[number - 1]
    let other: Mys.Avatar | undefined = entry?.panel
    let label = '历史 #' + number
    let otherUid = ''
    if (target) {
      const user = await NoteUser.create(target)
      otherUid = String(user?.getUid('zzz') || '')
      if (!/^\d+$/.test(otherUid)) return this.reply('对方尚未绑定绝区零 UID')
      other = getPanelData(otherUid).find(item => item.id === id)
      if (!other) return this.reply('对方暂无' + name + '的本地面板')
      label = '群友当前面板'
    }
    if (!other) {
      return this.reply(entries.length ? '没有该编号，请发送 %' + name + '历史面板 查看可选记录'
        : '暂无上次保存的' + name + '面板。下次成功更新该角色后即可对比，也可以发送 %' + name + '面板对比 @群友')
    }
    const reference = formatPanelData(other)
    const right = summary(reference, target ? undefined : entry.time)
    if (target) right.time = 'UID ' + otherUid
    const damage = left.skill && left.skill === right.skill
      ? compareValue('主技能期望', left.value, right.value, 0) : undefined
    const score = compareValue('驱动盘总分', left.score, right.score)
    const details = comparePanels(panel, reference)
    return this.render('panel/compare.html', { ...common, pair: [left, right], label, main: [score, damage].filter(Boolean), ...details }, options)
  }
}
