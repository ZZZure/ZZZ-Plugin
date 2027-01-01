import type { EventType, ZZZ } from '#interface'
import settings from './settings.js'

export const DEFAULT_RANK_ALLOWED = 1

/** 总开关不改写各群的角色榜开关和活动榜黑白名单。 */
export function isRankEnabled(config = settings.getConfig('rank')) {
  return config.enable ?? true
}

export function setGroupRankAllowed(allowed: boolean | number) {
  return settings.setSingleConfig('rank', 'allow_group', !!allowed)
}

export function isGroupRankAllowed(this: { e: EventType }): boolean {
  const config = settings.getConfig('rank')
  const group = this.e?.group_id
  if (!group || this.e.isPrivate || !isRankEnabled(config)) return false
  const allowGroup = config.allow_group ?? true
  const list = allowGroup ? config.black_list : config.white_list
  const listed = list?.some(id => String(id) === String(group)) ?? false
  return allowGroup ? !listed : listed
}

/** 本群本人查询才可保存当期战绩。代查、私聊和写入失败都不能改变参榜资格或 UID 归属。 */
export async function registerActivityRank(
  app: { e: EventType, queryUserId: EventType['user_id'] }, uid: string,
  type: string | string[], save: () => boolean
): Promise<boolean | null> {
  const { group_id: group, user_id: sender, playerCard } = app.e
  if (!group || !sender || !uid || String(sender) !== String(app.queryUserId) ||
      String(playerCard?.player?.game_uid) !== String(uid) || !isGroupRankAllowed.call(app)) return null
  if (!save()) return null
  await setUidAndQQ(group, uid, sender)
  const types = Array.isArray(type) ? type : [type]
  const states = await Promise.all(types.map(async rank => {
    await addUserToGroupRank(rank, uid, group)
    return isUserRankAllowed(rank, uid, group)
  }))
  return states.every(Boolean)
}

export async function setUserRankAllowed(rank_type: string, uid: string, group_id: string | number, allowed: number) {
  const key = `ZZZ:RANK:${rank_type}:${group_id}:${uid}`
  // 显示设置独立于报名记录。清榜后仅查询本人战绩才能重新参榜。
  const pref = `ZZZ:RANK:HIDDEN:${rank_type}:${group_id}:${uid}`
  if (allowed) await redis.del(pref)
  else await redis.set(pref, '1')
  await redis.set(key, Number(allowed), { XX: true })
}

export async function addUserToGroupRank(rank_type: string, uid: string, group_id: string | number) {
  await redis.set(`ZZZ:RANK:${rank_type}:${group_id}:${uid}`, DEFAULT_RANK_ALLOWED, { NX: true })
}

export async function isUserRankAllowed(rank_type: string, uid: string, group_id: string | number): Promise<number> {
  const rankPermissionStr = await redis.get(`ZZZ:RANK:${rank_type}:${group_id}:${uid}`)
  if (rankPermissionStr == '0') {
    return 0
  }
  return (await redis.get(`ZZZ:RANK:HIDDEN:${rank_type}:${group_id}:${uid}`)) ? 0 : DEFAULT_RANK_ALLOWED
}

// node-redis 4 逐键返回，5 按批返回。SCAN 可能在翻页时返回重复项。
async function scanKeys(pattern: string) {
  const keys = new Set<string>()
  for await (const batch of redis.scanIterator({ MATCH: pattern, COUNT: 256 })) {
    for (const key of Array.isArray(batch) ? batch : [batch]) keys.add(String(key))
  }
  return [...keys]
}

async function* batches(keys: string[]) {
  for (let i = 0; i < keys.length; i += 200) {
    const part = keys.slice(i, i + 200)
    yield { keys: part, values: await redis.mGet(part) }
  }
}

export async function getUsersInGroupRank(rank_type: string, group_id: string | number): Promise<string[]> {
  const users = await scanKeys(`ZZZ:RANK:${rank_type}:${group_id}:*`)
  return users
    .map((user: string) => user.split(':')[4])
    .filter((uid: string) => /^(?:10|13|15|17)?\d{8}$/.test(uid))
}

export async function currentMembers(e: EventType) {
  try {
    const members = await e.group?.getMemberMap?.()
    // 保留适配器的原始 ID 类型，兼容数字 QQ 号和字符串 OpenID。
    if (members?.size) return new Map(Array.from(members.keys(), id => [String(id), id]))
  } catch (err) {
    // 部分适配器不提供成员列表。仍只查本群登记，不能据此清空排名。
    logger.debug('[ZZZ-Plugin] 无法获取群成员列表', err)
  }
}

export async function activityContext(e: EventType, group: string | number) {
  const [keys, members, owners] = await Promise.all([
    scanKeys(`ZZZ:RANK:*:${group}:*`), currentMembers(e), redis.hGetAll(`ZZZ:RANK:OWNER:${group}`)
  ])
  const uid2qqs: Record<string, string[]> = {}
  const registered = new Map<string, string[]>()
  for (const key of keys) {
    const [, , type, gid, uid, qq] = key.split(':')
    if (gid !== String(group) || !/^(?:10|13|15|17)?\d{8}$/.test(uid)) continue
    if (type === 'UID2QQS' && qq) (uid2qqs[uid] ??= []).push(qq)
    else if (ALL_RANK_TYPES.includes(type) && !qq) {
      const users = registered.get(type) ?? []
      users.push(uid)
      registered.set(type, users)
    }
  }
  for (const [uid, owner] of Object.entries(owners)) uid2qqs[uid] = [String(owner)]
  return { uid2qqs, members, registered, visible: new Map<string, Promise<string[]>>() }
}

async function visibleUsers(type: string, group: string | number, uids: string[]) {
  const keys = uids.flatMap(uid => [`ZZZ:RANK:${type}:${group}:${uid}`, `ZZZ:RANK:HIDDEN:${type}:${group}:${uid}`])
  const visible: string[] = []
  for await (const part of batches(keys)) {
    for (let i = 0; i < part.keys.length; i += 2) {
      if (String(part.values[i]) === '1' && !part.values[i + 1]) visible.push(part.keys[i].split(':')[4])
    }
  }
  return visible
}
export type ActivityContext = Awaited<ReturnType<typeof activityContext>>

export async function activityRecords<T extends { player: ZZZ.playerCard }>(
  e: EventType, type: string, group: string | number, read: (uids: string[]) => T[],
  context?: ActivityContext
) {
  const { registered, visible, uid2qqs, members } = context ?? await activityContext(e, group)
  if (!visible.has(type)) visible.set(type, visibleUsers(type, group, registered.get(type) ?? []))
  const owners = new Map<string, EventType['user_id']>()
  for (const uid of await visible.get(type)!) {
    const users = (uid2qqs[uid] || []).filter(qq => !members || members.has(qq))
    // 旧数据可能有多个关联，选择固定归属，不能因查榜人不同而改变。
    const user = users.sort()[0]
    if (user) {
      const id = members?.get(user) ?? (user === String(e.user_id) ? e.user_id : user)
      owners.set(uid, id as EventType['user_id'])
    } else if (members && uid2qqs[uid]) {
      // 只有拿到群成员列表时，才能确认已离群并清理记录。
      delete uid2qqs[uid]
      await removeUidAllRecord(group, uid)
    }
  }
  const records = read([...owners.keys()]).filter(row => owners.has(String(row.player?.player?.game_uid)))
  return { records, owners }
}

export async function removeGroupRank(rank_type: string, group_id: string | number) {
  const users = await getUsersInGroupRank(rank_type, group_id)
  const keys = users.map(uid => `ZZZ:RANK:${rank_type}:${group_id}:${uid}`)
  for await (const part of batches(keys)) {
    // 兼容旧版直接存放在报名键里的隐藏状态。
    await Promise.all(part.keys.map((key, i) => String(part.values[i]) === '0'
      ? redis.set(key.replace('ZZZ:RANK:', 'ZZZ:RANK:HIDDEN:'), '1') : undefined))
    await redis.del(part.keys)
  }
}

export async function removeUserRankRecord(rank_type: string, group_id: string | number, uid: string) {
  await redis.del(`ZZZ:RANK:${rank_type}:${group_id}:${uid}`)
}

export async function setUidAndQQ(group_id: string | number, uid: string, qq: string | number) {
  await redis.hSet(`ZZZ:RANK:OWNER:${group_id}`, uid, String(qq))
}

export async function removeUidFromUid2QQ(group_id: string | number, uid: string) {
  await redis.hDel(`ZZZ:RANK:OWNER:${group_id}`, uid)
  const keys = await scanKeys(`ZZZ:RANK:UID2QQS:${group_id}:${uid}:*`)
  if (keys.length > 0) {
    await redis.del(keys)
  }
}

export const ALL_RANK_TYPES = [
  'ABYSS',
  'DEADLY',
  'HOLO_BOSS',
  'VOID_FRONT_BATTLE',
  'CURTAIN',
  'CLIMBING_TOWER_S1',
  'CLIMBING_TOWER_S2',
  'CLIMBING_TOWER_S3',
  'CLIMBING_TOWER_S4',
]

export async function removeUidAllRecord(group_id: string | number, uid: string) {
  await redis.del(ALL_RANK_TYPES.map(type => `ZZZ:RANK:${type}:${group_id}:${uid}`))
  await removeUidFromUid2QQ(group_id, uid)
}

export async function removeUid2QQsMapping(group_id: string | number) {
  await redis.del(`ZZZ:RANK:OWNER:${group_id}`)
  const keys = await scanKeys(`ZZZ:RANK:UID2QQS:${group_id}:*`)
  if (keys.length > 0) {
    await redis.del(keys)
  }
}
