import type { EventType } from '#interface'
import { setGroupRankAllowed, removeGroupRank, ALL_RANK_TYPES } from '../../lib/rank.js'
import { resetPanelRank } from '../../lib/panelRank.js'
import { getRecallMsg } from '../../lib/common.js'

export const groupRankPattern = /(?:(开启|打开|on|启用|启动)|关闭|关掉|off|禁用|停止)群(?:内)?(?:活动|式舆防卫战|式舆|深渊|防卫战|防卫|危局强袭战|危局|强袭|强袭战|临界推演|临界|推演)排名$/

export async function switchGroupRank(e: EventType) {
  // @ts-expect-error
  e ||= this.e
  if (!e.isMaster) {
    return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() })
  }
  // 旧版“群深渊排名”等指令同样控制全部活动榜的群名单模式。
  const match = e.msg.match(groupRankPattern)
  if (!match) return false
  const isEnable = !!match[1]
  if (!setGroupRankAllowed(isEnable)) return e.reply('活动榜群范围保存失败，请检查配置目录权限')
  await e.reply(
    '所有活动榜的群范围已改为' + (isEnable ? '黑名单以外的群' : '仅白名单群') + '，角色榜和全局排名开关保持不变',
    false,
    { at: true, recallMsg: getRecallMsg() }
  )
}

export async function resetGroupRank(e: EventType) {
  // @ts-expect-error
  e ||= this.e
  if (!e.group_id) {
    return e.reply('请在群聊中使用该命令！')
  }

  if (!e.isMaster) return e.reply('仅限主人操作', false, { at: true, recallMsg: getRecallMsg() })
  const group = e.group_id
  const name = e.msg.match(/(?:重置|清空)(.+)排名$/)?.[1] ?? ''
  const season = name.match(/^爬塔[Ss]([1-4])$/)?.[1]
  const boards: Record<string, string[]> = {
    全部: ALL_RANK_TYPES, 活动: ALL_RANK_TYPES,
    角色: [], 面板: [], 危局: ['DEADLY'], 临界: ['VOID_FRONT_BATTLE'], 拟境: ['HOLO_BOSS'],
    启幕: ['CURTAIN'], 启幕编演: ['CURTAIN'], 编演: ['CURTAIN'],
    爬塔: ALL_RANK_TYPES.filter(type => type.startsWith('CLIMBING_TOWER_'))
  }
  const types = season ? ['CLIMBING_TOWER_S' + season] : boards[name] ?? ['ABYSS']
  for (const type of types) await removeGroupRank(type, group)
  if (['角色', '面板', '全部'].includes(name)) await resetPanelRank(group)
  return e.reply(`已清空本群${name}排名，保留个人隐藏设置和本地数据`, false, { at: true, recallMsg: getRecallMsg() })
}
