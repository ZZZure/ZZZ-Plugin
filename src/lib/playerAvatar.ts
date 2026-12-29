import type { EventType } from '#interface'

/** 适配器、游戏资料及图片资源均允许失败，不能让其中一项拖住面板更新或整页排名。 */
export async function optionalImage(request: Promise<string | null | undefined>) {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 4000) })
  try {
    const url = await Promise.race([request, timeout])
    return typeof url === 'string' && url.trim() || null
  } catch (err) {
    logger.debug('[ZZZ-Plugin] 获取图片失败', err)
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** getUID 可能将 e.user_id 改成被 @ 的人，不能把发送者头像用在其他成员身上。 */
export async function playerAvatar(e: EventType, id = e.user_id) {
  if (e.group?.pickMember) {
    const member = await e.group.pickMember(id)
    return member?.getAvatarUrl?.()
  }
  if (String(id) !== String(e.sender?.user_id ?? e.user_id)) return null
  if (e.member?.getAvatarUrl) return e.member.getAvatarUrl()
  if (e.group_id) return null
  if (e.friend?.getAvatarUrl) return e.friend.getAvatarUrl()
  return e.bot && 'avatar' in e.bot && typeof e.bot.avatar === 'string' ? e.bot.avatar : null
}
