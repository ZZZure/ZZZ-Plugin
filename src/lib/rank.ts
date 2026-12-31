import type { EventType, ZZZ } from '#interface'
import settings from './settings.js'

export const DEFAULT_RANK_ALLOWED = 1

/** 总开关不改写各群的角色榜开关和活动榜黑白名单。 */
export function isRankEnabled(config = settings.getConfig('rank')) {
  return config.enable ?? true
}

export function setGroupRankAllowed(allowed: boolean | number) {
  settings.setSingleConfig('rank', 'allow_group', !!allowed)
}

export function isGroupRankAllowed(this: { e: EventType }): boolean {
  const config = settings.getConfig('rank')
  if (!isRankEnabled(config)) return false
  const allowGroup = config.allow_group ?? true
  if (this.e?.isPrivate) return allowGroup
  const group = this.e?.group_id
  if (!group) return false
  return allowGroup ? !config.black_list?.includes(group) : (config.white_list ?? []).includes(group)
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

export async function getUsersInGroupRank(rank_type: string, group_id: string | number): Promise<string[]> {
  const users = await redis.keys(`ZZZ:RANK:${rank_type}:${group_id}:*`)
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
  const [uid2qqs, members, owners] = await Promise.all([
    getUid2QQsMapping(group), currentMembers(e), redis.hGetAll(`ZZZ:RANK:OWNER:${group}`)
  ])
  for (const [uid, owner] of Object.entries(owners)) uid2qqs[uid] = [String(owner)]
  return { uid2qqs, members }
}
export type ActivityContext = Awaited<ReturnType<typeof activityContext>>

export async function activityRecords<T extends { player: ZZZ.playerCard }>(
  e: EventType, type: string, group: string | number, read: (uids: string[]) => T[],
  context?: ActivityContext
) {
  const [registered, { uid2qqs, members }] = await Promise.all([
    getUsersInGroupRank(type, group), context ?? activityContext(e, group)
  ])
  const owners = new Map<string, EventType['user_id']>()
  for (const uid of registered) {
    const users = (uid2qqs[uid] || []).filter(qq => !members || members.has(qq))
    // 旧数据可能有多个关联，选择固定归属，不能因查榜人不同而改变。
    const user = users.sort()[0]
    if (user) {
      if (!await isUserRankAllowed(type, uid, group)) continue
      const id = members?.get(user) ?? (user === String(e.user_id) ? e.user_id : user)
      owners.set(uid, id as EventType['user_id'])
    } else if (members) {
      // 只有拿到群成员列表时，才能确认已离群并清理记录。
      await removeUidAllRecord(group, uid)
    }
  }
  const records = read([...owners.keys()]).filter(row => owners.has(String(row.player?.player?.game_uid)))
  return { records, owners }
}

export async function removeGroupRank(rank_type: string, group_id: string | number) {
  const users = await getUsersInGroupRank(rank_type, group_id)
  for (const uid of users) {
    const key = `ZZZ:RANK:${rank_type}:${group_id}:${uid}`
    // 兼容旧版直接存放在报名键里的隐藏状态。
    if (await redis.get(key) == '0') await redis.set(`ZZZ:RANK:HIDDEN:${rank_type}:${group_id}:${uid}`, '1')
    await redis.del(key)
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
  const keys = await redis.keys(`ZZZ:RANK:UID2QQS:${group_id}:${uid}:*`)
  if (keys.length > 0) {
    await redis.del(keys)
  }
}

export const ALL_RANK_TYPES = [
  'ABYSS',
  'DEADLY',
  'HOLO_BOSS',
  'VOID_FRONT_BATTLE',
  'CLIMBING_TOWER_S1',
  'CLIMBING_TOWER_S2',
  'CLIMBING_TOWER_S3',
  'CLIMBING_TOWER_S4',
]

export async function removeUidAllRecord(group_id: string | number, uid: string) {
  for (const rank_type of ALL_RANK_TYPES) {
    await removeUserRankRecord(rank_type, group_id, uid)
  }
  await removeUidFromUid2QQ(group_id, uid)
}

export async function getUid2QQsMapping(group_id: string | number): Promise<Record<string, string[]>> {
  const keys = await redis.keys(`ZZZ:RANK:UID2QQS:${group_id}:*`)
  const uid2qqs: Record<string, string[]> = {}
  for (const key of keys) {
    const keys_part = key.split(':')
    if (keys_part.length !== 6) {
      await redis.del(key)
      continue
    }
    const uid = keys_part[4]
    const qq = keys_part[5]
    if (uid in uid2qqs) {
      uid2qqs[uid].push(qq)
    } else {
      uid2qqs[uid] = [qq]
    }
  }
  return uid2qqs
}

export async function removeUid2QQsMapping(group_id: string | number) {
  await redis.del(`ZZZ:RANK:OWNER:${group_id}`)
  const keys = await redis.keys(`ZZZ:RANK:UID2QQS:${group_id}:*`)
  if (keys.length > 0) {
    await redis.del(keys)
  }
}
