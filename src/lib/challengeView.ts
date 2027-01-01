import { modes, type Mode, type Report } from './challenge.js'
import { ZZZPlugin } from './plugin.js'
import { getSquareAvatar, getSquareBangboo } from './download.js'
import { idToName } from './convert/char.js'
import { idToName as buddyName } from './convert/bangboo.js'
import { optionalImage } from './playerAvatar.js'
import { getRegisteredGameAvatar } from './panelRank.js'
import { battleIcon } from './publicImages.js'
import { agentColor } from './agentColor.js'

type Member = Report['stages'][number]['teams'][number]['members'][number]
export type Summary = { mode: Mode, report?: Report, error?: string }

function leaders(report: Report) {
  // 每个战场优先取一位出战代理人。队伍不满时从其他队员补足，不重复人物。
  const squads = report.stages.flatMap(stage => stage.teams.map(t => t.members.filter(m => !m.pet)))
  const units = [...squads.flatMap(s => s.slice(0, 1)), ...squads.flat()]
  return units.filter((unit, i) => units.findIndex(u => u.id === unit.id) === i).slice(0, 3)
}

async function portrait(member: Member, featured = false) {
  const { id, pet } = member
  member.name = (id && (pet ? buddyName(id) : idToName(id, false))) || (pet ? '邦布' : '代理人')
  // 在原始地址被缓存路径替换前，按同一套出战外观选取面板色和封面图。
  const source = member.icon?.match(/(?:^|\/)role_square_avatar_(\d+)(?:_(\d+))?\.png(?:[?#]|$)/)
  const matched = source && source[1] === String(id)
  const skin = matched && source[2] ? Number(source[2]) : undefined
  if (id && !pet) member.color = agentColor(id, { skin_id: skin })
  const crop = featured && matched && id ? await optionalImage(getSquareAvatar(id, skin)) : null
  const icon = crop || await battleIcon(member.icon)
  member.icon = icon || (id && await optionalImage(pet ? getSquareBangboo(id) : getSquareAvatar(id))) || ''
  return member.icon
}

const options = { scale: ZZZPlugin.widePageScale, waitUntil: 'load' as const }

export async function showBattle(app: ZZZPlugin, report: Report, previous: boolean, userRankAllowed: boolean | null) {
  const cover = leaders(report)
  await Promise.all([
    battleIcon(report.ending).then(pic => { report.ending = pic }),
    ...report.stages.map(async stage => {
      await Promise.all([
        battleIcon(stage.art).then(pic => { stage.art = pic }),
        battleIcon(stage.emblem).then(pic => { stage.emblem = pic }),
        ...(stage.bonds ?? []).map(async bond => { bond.icon = await battleIcon(bond.icon) }),
        ...[...stage.teams, ...(stage.support ?? [])].map(async team => {
          await Promise.all([
            battleIcon(team.icon).then(pic => { team.icon = pic }),
            ...team.members.map(member => portrait(member, cover.includes(member)))
          ])
        })
      ])
    })
  ])
  const uid = app.e.playerCard?.player.game_uid
  const gameAvatar = report.avatar || (uid && await getRegisteredGameAvatar(app.e, uid, app.queryUserId))
  return app.render('challenge/index.html', {
    report, ...modes[report.mode], previous, userRankAllowed, gameAvatar,
    cover: cover.map(m => m.icon).filter(Boolean),
    saveId: [report.mode, uid, previous ? 'previous' : 'current'].join('-')
  }, options)
}

export async function showSummary(app: ZZZPlugin, rows: Summary[], previous: boolean) {
  // 综合页只用每项的一张封面，不预载五份完整战报。
  const chosen = new Set<number>()
  const cards = await Promise.all(rows.map(async ({ mode, report, error }) => {
    const unit = report && leaders(report).find(m => m.id && !chosen.has(m.id))
    if (unit?.id) chosen.add(unit.id)
    const boss = report?.stages.find(s => s.art)?.art
    const [face, art] = await Promise.all([unit && portrait(unit, true), battleIcon(boss)])
    return { mode, ...modes[mode], report, error, face, art }
  }))
  const cover = cards.map(card => card.face).filter(Boolean).slice(0, 3)
  const completed = cards.filter(card => card.report).length
  return app.render('challenge/summary.html', {
    cards, previous, cover, completed, gameAvatar: rows.find(row => row.report?.avatar)?.report?.avatar,
    saveId: [app.e.playerCard?.player.game_uid, previous ? 'previous' : 'current'].join('-')
  }, options)
}
