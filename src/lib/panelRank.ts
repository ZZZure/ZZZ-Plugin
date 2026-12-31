import type { EventType, ZZZAvatarInfo } from '#interface'
import type MysZZZApi from './mysapi.js'
import { setImmediate } from 'node:timers/promises'
import { avatar_calc, damageReady, damageRevision } from '../model/damage/avatar.js'
import { getSquareAvatar, getWeaponImage } from './download.js'
import { optionalImage, playerAvatar } from './playerAvatar.js'
import { char } from './convert.js'
import { formatPanelData } from './avatar.js'
import { panelTheme } from './panelTheme.js'
import { currentMembers, isRankEnabled } from './rank.js'
import { getPanelData, panelRevision } from './db.js'
import settings from './settings.js'

type GroupId = string | number
type Player = { user: EventType['user_id'], nickname: string, gameAvatar?: string | null }
type MainDamage = { name: string, value: number }
export type RankProfile = { api: MysZZZApi, deviceFp: string } | { profileId?: number }
export const MAX_PANEL_RANK_PAGE_SIZE = 30

export function panelRankPageSize(config = settings.getConfig('rank')) {
  const limit = Math.floor(config.panel_page_size ?? 15)
  return Number.isFinite(limit) ? Math.max(1, Math.min(MAX_PANEL_RANK_PAGE_SIZE, limit)) : 15
}

const switchKey = (group: GroupId) => `ZZZ:PANEL:RANK:ENABLED:${group}`
const rosterKey = (group: GroupId) => `ZZZ:PANEL:RANK:GROUP:${group}`

const hiddenKey = (group: GroupId, uid: string) => `ZZZ:PANEL:RANK:HIDDEN:${group}:${uid}`

export async function setPanelRankVisible(group: GroupId, uid: string, visible: boolean) {
  if (visible) await redis.del(hiddenKey(group, uid))
  else await redis.set(hiddenKey(group, uid), '1')
}

export async function resetPanelRank(group: GroupId) {
  await redis.del(rosterKey(group))
}

export async function panelRankEnabled(group: GroupId) {
  return isRankEnabled() && await redis.get(switchKey(group)) !== '0'
}

export async function setPanelRankEnabled(group: GroupId, enabled: boolean) {
  await redis.set(switchKey(group), enabled ? '1' : '0')
}

/** 仅在本人更新成功时取游戏头像，查榜时不再请求其他玩家的米游社数据。 */
async function gameAvatar(profile: RankProfile) {
  if ('api' in profile) {
    const index = await profile.api.getFinalData('zzzIndex', { deviceFp: profile.deviceFp })
    return index?.cur_head_icon_url || null
  }
  // 展柜只返回头像编号。角色头像（如 3231491）可复用本地代理人图标。
  const role = /^323(\d{4})$/.exec(String(profile.profileId))?.[1]
  return role && char.idToSprite(role) ? getSquareAvatar(role) : null
}

/** 本人更新任意角色后，整个 UID 在该群获得资格。活动榜的 UID 映射不能当作报名记录。 */
export async function registerPanelRank(e: EventType, uid: string, profile?: RankProfile) {
  const group = e.group_id
  if (!group || e.isPrivate || !e.user_id || !/^\d+$/.test(uid) || !await panelRankEnabled(group)) return
  const player: Player = {
    user: e.user_id,
    nickname: e.playerCard?.player?.nickname || e.sender?.card || e.sender?.nickname || '绳匠',
    gameAvatar: profile && await optionalImage(gameAvatar(profile))
  }
  await redis.hSet(rosterKey(group), String(uid), JSON.stringify(player))
  return player.gameAvatar
}

/** 只复用同群、同 UID、同用户已登记的头像，查询时无需额外请求米游社。 */
export async function getRegisteredGameAvatar(e: EventType, uid: string, user = e.user_id) {
  const group = e.group_id
  if (!group || e.isPrivate || !user || !/^\d+$/.test(uid)) return
  try {
    if (!await panelRankEnabled(group)) return
    const record = await redis.hGet(rosterKey(group), uid)
    if (!record) return
    const player: Player = JSON.parse(record)
    if (String(player.user) === String(user)) return player.gameAvatar
  } catch (err) {
    logger.debug('[ZZZ-Plugin] 读取已登记的游戏头像失败', err)
  }
}

/** 只计算排名所需的技能，保留面板的增益、复合技能及自定义规则。 */
export function mainDamage(panel: ZZZAvatarInfo): MainDamage | undefined {
  try {
    const calc = avatar_calc(panel)
    const skill = calc?.find_main_skill()
    if (!calc || !skill) return
    const value = calc.calc_skill(skill)?.result?.expectDMG
    if (Number.isFinite(value) && value >= 0) return { name: skill.name, value }
  } catch (err) {
    logger.warn(`[ZZZ-Plugin] ${panel.name_mi18n}主技能伤害计算失败`, err)
  }
}

type RawPanel = ReturnType<typeof getPanelData>[number]

export async function refreshHighlights(previous: RawPanel[], updated: ZZZAvatarInfo[]) {
  const old = new Map(previous.map(p => [p.id, p]))
  const added: string[] = []
  let score, damage
  await damageReady
  for (const [i, panel] of updated.entries()) {
    const name = panel.name_mi18n || panel.full_name_mi18n
    const raw = old.get(panel.id)
    if (!raw) {
      added.push(name)
      continue
    }
    if (i % 8 === 7) await setImmediate()
    try {
      const before = formatPanelData(raw)
      const gain = Number((panel.equip_score - before.equip_score).toFixed(2))
      if (gain > (score?.gain ?? 0)) score = { name, gain }
      const a = mainDamage(before), b = mainDamage(panel)
      if (!a || !b || a.name !== b.name) continue
      const diff = Math.round(b.value) - Math.round(a.value)
      if (diff > (damage?.gain ?? 0)) damage = { name, gain: diff }
    } catch (err) {
      logger.warn('[ZZZ-Plugin] 跳过无法比较的旧面板', err)
    }
  }
  return { added, score, damage }
}

function rankMetrics(raw?: RawPanel) {
  if (!raw) return
  const panel = formatPanelData(raw)
  const score = panel.equip_score
  if (!Number.isFinite(score)) return
  const { weapon } = panel
  return {
    level: panel.level,
    rank: panel.rank,
    element: panel.sub_element_str || panel.element_str,
    paintingColor: panel.vertical_painting_color,
    weapon: weapon && { id: weapon.id, name: weapon.name, star: weapon.star, level: weapon.level },
    sets: panel.equip_sets,
    score,
    equipped: !!panel.equip?.length,
    grade: panel.equip?.some(disc => typeof disc.score === 'number') ? panel.equip_comment : undefined,
    damage: mainDamage(panel)
  }
}

// 不缓存群成员、资格、头像或排序。只复用同一 UID 下未变化的角色计算结果。
// 只缓存角色 ID，不保留整份面板。指标失效时再惰性读取一次本 UID 的文件。
const roleIds = new Map<string, { stamp: string, ids: number[] }>()
const metrics = new Map<string, { revision: string, expires: number, data: ReturnType<typeof rankMetrics> }>()
export function rankCacheSize() {
  const now = Date.now()
  return [...metrics.values()].filter(item => item.expires > now).length
}
export function clearRankCache() {
  metrics.clear()
  roleIds.clear()
}

function rankEntry(id: number, uid: string, player: Player, stamp = panelRevision(uid), load?: () => RawPanel | undefined) {
  const revision = stamp + ':' + damageRevision
  const key = uid + ':' + id
  const cached = metrics.get(key)
  const now = Date.now()
  let data
  if (stamp && cached?.revision === revision && cached.expires > now) {
    data = cached.data
  } else {
    data = rankMetrics(load ? load() : getPanelData(uid).find(item => item.id === id))
    if (stamp) {
      metrics.delete(key)
      if (metrics.size >= 5000) metrics.delete(metrics.keys().next().value!)
      metrics.set(key, { revision, expires: now + 300000, data })
    }
  }
  if (data) return { ...player, uid, initial: Array.from(player.nickname)[0], ...data }
}

type Entry = NonNullable<ReturnType<typeof rankEntry>>

/** 按全榜名次选取第一个有效立绘色，翻页时保持同一主题。 */
function rankTheme(rows: Entry[]) {
  for (const row of rows) {
    const theme = panelTheme(row.paintingColor)
    if (theme) return theme
  }
}

async function roster(e: EventType) {
  const players: { uid: string, player: Player }[] = []
  if (!e.group_id || e.isPrivate || !isRankEnabled()) return players
  const records: Record<string, string> = await redis.hGetAll(rosterKey(e.group_id))
  if (!Object.keys(records).length) return players
  const members = await currentMembers(e)
  const uids = Object.keys(records).filter(uid => /^\d+$/.test(uid))
  const hidden = new Set<string>()
  for (let i = 0; i < uids.length; i += 100) {
    const part = uids.slice(i, i + 100)
    const flags = await redis.mGet(part.map(uid => hiddenKey(e.group_id!, uid)))
    part.forEach((uid, index) => { if (flags[index]) hidden.add(uid) })
  }
  await damageReady
  for (const [uid, record] of Object.entries(records)) {
    if (!/^\d+$/.test(uid) || hidden.has(uid)) continue
    try {
      const player: Player = JSON.parse(record)
      if (!player.user || !player.nickname || (members && !members.has(String(player.user)))) continue
      player.user = members?.get(String(player.user)) ?? player.user
      players.push({ uid, player })
    } catch (err) {
      logger.warn('[ZZZ-Plugin] 跳过异常的角色排名数据', err)
    }
  }
  return players
}

// 个人汇总和单角色榜共用排序，同分时按 UID 确定顺序。
function order(a: Entry, b: Entry) {
  return (b.damage?.value ?? -1) - (a.damage?.value ?? -1) || b.score - a.score || a.uid.localeCompare(b.uid)
}

export async function myPanelRanks(e: EventType) {
  const players = await roster(e)
  const isMine = (player: Player) => String(player.user) === String(e.user_id)
  // 先读自己的面板确定查询范围，再按 UID 读一次文件，避免每个角色重新查群成员和读取整份面板。
  players.sort((a, b) => Number(isMine(b.player)) - Number(isMine(a.player)))
  const groups = new Map<number, Entry[]>()
  let work = 0
  for (const { uid, player } of players) {
    const mine = isMine(player)
    if (!mine && !groups.size) break
    let stamp
    let ids: number[]
    let panels: Map<number, RawPanel> | undefined
    const load = () => panels ??= new Map(getPanelData(uid).filter(p => p?.id).map(p => [p.id, p]))
    try {
      stamp = panelRevision(uid)
      const known = roleIds.get(uid)
      if (stamp && known?.stamp === stamp) ids = known.ids
      else {
        ids = [...load().keys()]
        if (stamp) {
          if (roleIds.size >= 1000) roleIds.delete(roleIds.keys().next().value!)
          roleIds.set(uid, { stamp, ids })
        }
      }
    } catch (err) {
      logger.warn('[ZZZ-Plugin] 跳过不可读的面板文件', err)
      continue
    }
    for (const id of ids) {
      if (!mine && !groups.has(id)) continue
      if (++work % 16 === 0) await setImmediate()
      try {
        const entry = rankEntry(id, uid, player, stamp, () => load().get(id))
        if (!entry) continue
        const rows = groups.get(id) ?? []
        rows.push(entry)
        groups.set(id, rows)
      } catch (err) {
        logger.warn('[ZZZ-Plugin] 跳过异常角色面板', err)
      }
    }
  }
  const result = [...groups].map(([id, rows]) => {
    rows.sort(order)
    const index = rows.findIndex(isMine)
    const entry = rows[index]
    const value = rows[0].damage ? entry.damage?.value.toFixed(0) ?? '—' : entry.score.toFixed(2)
    return {
      id, name: char.idToName(id, false) || String(id), position: index + 1, total: rows.length,
      metric: rows[0].damage ? '伤害' : '盘分', value, score: entry.score.toFixed(2)
    }
  }).sort((a, b) => a.position - b.position || b.total - a.total || a.id - b.id)
  return Promise.all(result.map(async row => ({ ...row, icon: await optionalImage(getSquareAvatar(row.id)) })))
}

export async function getPanelRank(e: EventType, id: number, page: number) {
  const config = settings.getConfig('rank')
  const players = await roster(e)
  const rows: Entry[] = []
  let readCount = 0
  for (const { uid, player } of players) {
    try {
      if (++readCount % 8 === 0) await setImmediate()
      const entry = rankEntry(id, uid, player)
      if (entry) rows.push(entry)
    } catch (err) {
      logger.warn('[ZZZ-Plugin] 跳过异常的角色排名数据', err)
    }
  }
  if (!rows.length) return
  rows.sort(order)
  const best = rows[0]
  const fullName = char.idToName(id)
  const top = best.damage?.value ?? best.score
  const size = panelRankPageSize(config)
  const pages = Math.ceil(rows.length / size)
  page = Math.max(1, Math.min(pages, page))
  const start = (page - 1) * size
  const isMe = (row: Entry) => String(row.user) === String(e.user_id)
  const mine = rows.findIndex(isMe) + 1
  const list = rows.slice(start, start + size).map((row, i) => {
    const value = best.damage ? row.damage?.value : row.score
    return {
      ...row,
      position: start + i + 1,
      isMe: isMe(row),
      percentage: top && value ? (value / top * 100).toFixed(2) : '0',
      value: best.damage ? value?.toLocaleString('en-US', { maximumFractionDigits: 0 }) ?? '—' : row.score.toFixed(2),
    }
  })
  const weaponIds = new Set(list.map(row => row.weapon?.id).filter(id => id !== undefined))
  // 只查当前页的群头像。同一群成员有多个 UID 时共用一次查询。
  const users = new Set(list.map(row => row.user))
  const [portrait, icons, avatars] = await Promise.all([
    optionalImage(getSquareAvatar(id)),
    Promise.all([...weaponIds].map(async id => [id, await optionalImage(getWeaponImage(id))] as const)),
    Promise.all([...users].map(async user => [user, await optionalImage(playerAvatar(e, user))] as const))
  ])
  const faces = new Map(avatars)
  return {
    total: rows.length, mine, page, pages,
    theme: rankTheme(rows),
    list: list.map(row => ({ ...row, avatar: faces.get(row.user) })),
    title: fullName && fullName.length <= 6 ? fullName : char.idToName(id, false) || fullName || String(id),
    portrait, element: best.element, icons: Object.fromEntries(icons),
    skill: best.damage?.name
  }
}
