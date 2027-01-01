import type { EventType } from '#interface'
import settings from '../../lib/settings.js'
import { clearRankCache } from '../../lib/panelRank.js'
import { clearCalendarCache } from '../../lib/officialCalendar.js'
import { clearImageCache } from '../../lib/publicImages.js'
import { clearHelpCache } from '../../lib/help.js'

const caches = { 排名: clearRankCache, 图片: clearImageCache, 日历: clearCalendarCache, 帮助: clearHelpCache }

// 仅恢复列出的设置，保留准入权限、设备、群名单、自定义资源和用户数据。
function defaults() {
  const { render } = settings.getdefSet('config')
  const { panel_page_size, max_display } = settings.getdefSet('rank')
  const { interval, sync_details } = settings.getdefSet('gacha')
  const { interval: panelInterval, roleInterval, historyLimit, buttons } = settings.getdefSet('panel')
  return {
    渲染: () => settings.setSingleConfig('config', 'render', render),
    排名: () => settings.setConfig('rank', { ...settings.getConfig('rank'), panel_page_size, max_display }),
    抽卡: () => settings.setConfig('gacha', { ...settings.getConfig('gacha'), interval, sync_details }),
    面板: () => settings.setConfig('panel', {
      ...settings.getConfig('panel'), interval: panelInterval, roleInterval, historyLimit, buttons
    })
  }
}

export async function maintenance(this: { e: EventType }, e = this.e) {
  if (!e.isMaster) return e.reply('仅限机器人主人操作')
  const cache = /清(?:除|理)(排名|图片|日历|帮助|插件)缓存$/.exec(e.msg)?.[1] as keyof typeof caches | '插件'
  if (cache) {
    if (cache === '插件') await Promise.all(Object.values(caches).map(clear => clear()))
    else await caches[cache]()
    return e.reply(`已清理${cache}缓存，保留本地资源和用户数据`)
  }
  const match = /(确认)?恢复(渲染|排名|抽卡|面板)默认设置$/.exec(e.msg)
  if (!match) return false
  const name = match[2] as keyof ReturnType<typeof defaults>
  const scope = {
    渲染: '精度和 JPEG 质量',
    排名: '角色与活动榜每页条数',
    抽卡: '刷新间隔与明细补充',
    面板: '面板和角色刷新间隔、历史保留上限与按钮设置'
  }
  if (!match[1]) return e.reply(`将恢复${scope[name]}，不更改群权限或记录。请发送 %确认恢复${name}默认设置`)
  const ok = defaults()[name]()
  return e.reply(ok ? `已恢复${name}默认设置` : '恢复失败，请检查配置目录权限')
}
