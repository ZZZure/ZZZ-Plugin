import type { EventType } from '#interface'
import { setGroupRankAllowed, removeGroupRank, ALL_RANK_TYPES } from '../../lib/rank.js'
import { resetPanelRank } from '../../lib/panelRank.js'
import { getRecallMsg } from '../../lib/common.js'

export async function switchGroupRank(e: EventType) {
  // @ts-expect-error
  e ||= this.e
  if (!e.isMaster) {
    return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() })
  }
  // 使用正则判断是否包含"开启"
  const enableRegex = /开启|打开|on|启用|启动/i
  const disableRegex = /关闭|关掉|off|禁用|停止/i
  let isEnable: boolean | undefined

  if (enableRegex.test(e.msg)) {
    isEnable = true
  } else if (disableRegex.test(e.msg)) {
    isEnable = false
  } else {
    // 如果都不匹配，默认使用开启/关闭的逻辑（根据是否有"开启"）
    // 或者返回错误提示
    return e.reply('请输入"开启"或"关闭"来设置群内深渊排名功能', false, { at: true, recallMsg: getRecallMsg() })
  }
  setGroupRankAllowed(isEnable)
  const enableString = isEnable ? '开启' : '关闭'
  await e.reply(
    `绝区零群内深渊排名功能已设置为: ${enableString}`,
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
