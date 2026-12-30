import type { EventType } from '#interface'
import { getVersionPage } from '../../lib/version.js'
import { commitPageSuffix, getCommitPage, loadCommitAvatars } from '../../lib/commitPage.js'
import { ZZZPlugin } from '../../lib/plugin.js'
import { ZZZUpdate } from '../../lib/update.js'
import { pluginName } from '../../lib/path.js'
import { getRecallMsg } from '../../lib/common.js'
import settings from '../../lib/settings.js'

export { versionPattern } from '../../lib/version.js'
export { commitPageSuffix }

export async function getChangeLog(this: ZZZPlugin) {
  const page = getVersionPage(this.parseMsgPrefix())
  if (typeof page === 'string') return this.reply(page)
  return this.render('help/version.html', page, { scale: ZZZPlugin.widePageScale, waitUntil: 'load' })
}

async function showCommits(plugin: ZZZPlugin, e: EventType, check: boolean) {
  if (!ZZZUpdate) return false
  const updatePlugin = new ZZZUpdate()
  updatePlugin.e = e
  updatePlugin.reply = e.reply
  if (!updatePlugin.getPlugin(pluginName)) return false
  try {
    const logs = await updatePlugin.getZZZAllLog()
    const number = Number(e.msg.match(commitPageSuffix)?.[1] || 1)
    const page = getCommitPage(logs, check, number, updatePlugin.remoteCached)
    if (typeof page === 'string') return e.reply(page)
    await loadCommitAvatars(page)
    await plugin.render('help/commit.html', page, {
      e, scale: ZZZPlugin.widePageScale, waitUntil: 'load'
    })
  } catch (error) {
    logger.error(`[${pluginName}]获取更新日志失败`, error)
    await e.reply(`[${pluginName}]暂时无法获取更新日志，请稍后重试。`, false, {
      at: true, recallMsg: getRecallMsg()
    })
  }
  return true
}

export function getCommitLog(this: ZZZPlugin, e: EventType = this.e) {
  return showCommits(this, e, false)
}

export function hasUpdate(this: ZZZPlugin, e: EventType = this.e) {
  return showCommits(this, e, true)
}

/** 开启/关闭自动更新推送 */
export async function enableAutoUpdatePush(e: EventType) {
  // @ts-expect-error
  e ||= this.e
  if (!e.isMaster) {
    return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() })
  }
  let enable = true
  if (e.msg.includes('关闭')) {
    enable = false
  }
  settings.setSingleConfig('config', 'update', { autoCheck: enable })
  await e.reply(
    `[${pluginName}]自动更新推送${enable ? '已开启' : '已关闭'}`,
    false,
    { at: true, recallMsg: getRecallMsg() }
  )
}

/** 设置自动更新时间 */
export async function setCheckUpdateCron(e: EventType) {
  // @ts-expect-error
  e ||= this.e
  if (!e.isMaster) {
    return e.reply('仅限主人设置', false, { at: true, recallMsg: getRecallMsg() })
  }
  const cron = e.msg.split('时间')[1]
  if (!cron) {
    return e.reply(
      `[${pluginName}]设置自动更新频率失败，无cron表达式`,
      false,
      {
        at: true,
        recallMsg: getRecallMsg()
      }
    )
  }
  settings.setSingleConfig('config', 'update', { cron })
  await e.reply(`[${pluginName}]自动更新频率已设置为${cron}`, false, {
    at: true,
    recallMsg: getRecallMsg()
  })
}
