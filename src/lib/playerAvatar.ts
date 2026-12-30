import type { EventType } from '#interface'

function imageUrl(value: unknown) {
  return typeof value === 'string' && value.trim() || null
}

/** 适配器、游戏资料及图片资源均允许失败，不能让其中一项拖住面板更新或整页排名。 */
export async function optionalImage(request: Promise<string | null | undefined>) {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 4000) })
  try {
    const url = await Promise.race([request, timeout])
    return imageUrl(url)
  } catch (err) {
    logger.debug('[ZZZ-Plugin] 获取图片失败', err)
    return null
  } finally {
    clearTimeout(timer)
  }
}

type AvatarSource = {
  user_id?: string | number
  getAvatarUrl?: () => unknown
  avatar?: unknown
}

/** 部分频道适配器仅提供 avatar，或无法调用头像方法。 */
async function readAvatar(id: number, source?: AvatarSource | null) {
  if (!source || (source.user_id != null && String(source.user_id) !== String(id))) return null
  if (typeof source.getAvatarUrl === 'function') {
    try {
      const url = imageUrl(await source.getAvatarUrl())
      if (url) return url
    } catch (err) {
      logger.debug('[ZZZ-Plugin] 获取成员头像失败', err)
    }
  }
  return imageUrl(source.avatar)
}

export async function playerAvatar(e: EventType, id = e.user_id) {
  // getUID 会把 user_id 改为被 @ 的人，缺少 sender 时不能据此认定目标是发送者。
  const sender = e.sender?.user_id
  const isSender = sender != null
    ? String(id) === String(sender)
    : String(id) === String(e.user_id) && String(id) !== String(e.at)

  const member = await e.group?.pickMember?.(id)
  // 有些适配器只能返回当前发言者，不能把同一个无标识的成员对象用于其他人。
  if (!isSender && member && member.user_id == null && member === e.member) return null
  const avatar = await readAvatar(id, member)
  if (avatar || !isSender) return avatar

  const own = member === e.member ? null : await readAvatar(id, e.member)
  if (own || e.group_id || e.group || e.isGroup || e.isGuild) return own
  return await readAvatar(id, e.friend) || (e.bot && 'avatar' in e.bot ? imageUrl(e.bot.avatar) : null)
}
