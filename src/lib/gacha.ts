import type MysZZZApi from './mysapi.js'
import type { Config, ZZZ } from '#interface'
import {
  gacha_type_meta_data,
  gacha_type_meta_data_ck,
  item_type_ck,
  rarity_ck,
  type GachaType,
} from './gacha/const.js'
import { getZZZGachaLogByAuthkey } from './gacha/core.js'
import { getGachaLog, saveGachaLog, getGachaHistory, saveGachaHistory } from './db.js'
import { historyClient, poolNames } from './gacha/history.js'
import { syncGacha } from './gacha/sync.js'
import { SingleGachaLog } from '../model/gacha.js'
import { sleep } from '../utils/time.js'

/** 群聊中的抽卡链接导入权限，不影响私聊和绑定账号更新。 */
export function gachaLinkAllowed(config: Config.gacha, group: number) {
  return config.allow_group ? !config.black_list?.includes(group) : !!config.white_list?.includes(group)
}

/**
 * 更新抽卡数据
 * @param authKey 米游社认证密钥
 * @param uid ZZZUID
 * @returns 更新后的抽卡数据
 */
export const updateGachaLog = async (authKey: string, uid: string, region?: string, game_biz?: string) => {
  // 获取之前的抽卡数据
  const previousLog = getGachaLog(uid) || {} as ZZZ.DBMap['gacha']
  // 新的抽卡数据
  const newCount: { [x in GachaType]?: number } = {}
  // 遍历所有池子
  for (const name of Object.keys(gacha_type_meta_data) as GachaType[]) {
    if (!previousLog[name]) {
      // 如果没有数据，初始化为空数组
      previousLog[name] = []
    }
    // 初始化新数据计数(当前池子)
    newCount[name] = 0
    // 转换为 SingleGachaLog 对象
    previousLog[name] = previousLog[name].map(i => new SingleGachaLog(i))
    // 获取上一次保存的数据
    const lastSaved = previousLog[name]?.[0] as SingleGachaLog | undefined
    // 初始化页数和最后一个数据的 id
    let page = 1
    let endId = '0'
    // 新数据
    const newData = []
    // 遍历当前池子的所有类型
    for (const type of gacha_type_meta_data[name]) {
      // 循环获取数据
      queryLabel: while (true) {
        // 获取抽卡记录
        const log = await getZZZGachaLogByAuthkey(
          authKey,
          type,
          type[0],
          page,
          endId,
          region,
          game_biz
        )
        if (log.list.length === 0) break
        // 遍历数据 (从最新的开始)
        for (const item of log.list) {
          if (String(item.uid) !== String(uid)) throw new Error('抽卡记录与链接中的角色不一致，已取消更新')
          if (lastSaved && lastSaved.equals(item)) {
            // 如果数据相同，说明已经获取完毕
            break queryLabel
          }
          // 添加到新数据中
          newData.push(item)
          // 当前池子新数据计数加一
          newCount[name]++
        }
        // 更新页数和最后一个数据的 id
        const nextId = log.list.at(-1)?.id
        if (!nextId || String(nextId) === String(endId)) throw new Error('抽卡记录分页异常，已取消更新')
        endId = nextId
        page++
        // 防止请求过快
        await sleep(1000)
      }
    }
    // 合并新数据和之前的数据
    previousLog[name] = [...newData, ...previousLog[name]]
  }
  // 保存数据到文件
  saveGachaLog(uid, previousLog)
  // 返回数据
  return {
    data: previousLog,
    count: newCount,
  }
}

/**
 * 更新抽卡数据
 * @param api 米游社api
 * @param uid ZZZUID
 * @param deviceFp 米游社指纹
 * @returns 更新后的抽卡数据
 */
export const updateGachaLog_ck = async (api: MysZZZApi, uid: string, deviceFp: string, names = poolNames) => {
  // 获取之前的抽卡数据
  const previousLog = getGachaLog(uid) || {} as ZZZ.DBMap['gacha']
  // 新的抽卡数据
  const newCount: { [x in GachaType]?: number } = {}
  // 遍历所有池子
  for (const name of names) {
    if (!previousLog[name]) {
      // 如果没有数据，初始化为空数组
      previousLog[name] = []
    }
    // 初始化新数据计数(当前池子)
    newCount[name] = 0
    // 转换为 SingleGachaLog 对象
    previousLog[name] = previousLog[name].map(i => new SingleGachaLog(i))
    // 获取上一次保存的数据
    const lastSaved = previousLog[name]?.[0] as SingleGachaLog | undefined
    // 初始化最后一个数据的 id
    let endId = '0'
    // 新数据
    const newData = []
    // 遍历当前池子的所有类型
    for (const type of gacha_type_meta_data_ck[name]) {
      // 循环获取数据
      queryLabel: while (true) {
        // 获取抽卡记录
        const log = await api.getFinalData('zzzGacha_Record', {
          deviceFp,
          type,
          endId,
        })
        if (!Array.isArray(log?.gacha_item_list)) throw new Error('抽卡记录接口返回的数据格式异常，请稍后重试')
        if (log.gacha_item_list.length === 0) break
        // 遍历数据 (从最新的开始)
        for (let item of log.gacha_item_list) {
          const date = item.date!
          item = {
            uid: uid,
            gacha_id: '0',
            gacha_type: '2',
            item_id: item.item_id,
            count: '1',
            time: `${date.year}-${date.month.toString().padStart(2, '0')}-${date.day.toString().padStart(2, '0')} ${date.hour.toString().padStart(2, '0')}:${date.minute.toString().padStart(2, '0')}:${date.second.toString().padStart(2, '0')}`,
            name: item.item_name!,
            lang: 'zh-cn',
            item_type: item_type_ck[item.item_type as keyof typeof item_type_ck],
            rank_type: rarity_ck[item.rarity!],
            id: item.id,
            square_icon: '',
          }
          if (lastSaved && lastSaved.equals(item)) {
            // 如果数据相同，说明已经获取完毕
            break queryLabel
          }
          // 添加到新数据中
          newData.push(item)
          // 当前池子新数据计数加一
          newCount[name]++
        }
        // 更新最后一个数据的 id
        const nextId = log.gacha_item_list.at(-1)?.id
        if (!nextId || String(nextId) === String(endId)) throw new Error('抽卡记录分页异常，已取消更新')
        endId = nextId
        // 防止请求过快
        await sleep(1000)
      }
    }
    // 合并新数据和之前的数据
    previousLog[name] = [...newData, ...previousLog[name]]
  }
  if (names.some(name => newCount[name])) saveGachaLog(uid, previousLog)
  return { data: previousLog, count: newCount }
}

export function refreshGacha(api: MysZZZApi, uid: string, deviceFp: string, supplement: boolean) {
  return syncGacha({
    read: api.server === 'prod_gf_cn' ? historyClient(uid, api.cookie) : undefined,
    previous: getGachaHistory(uid),
    save: pools => saveGachaHistory(uid, pools),
    supplement,
    async details(names) {
      const { data, count } = await updateGachaLog_ck(api, uid, deviceFp, names)
      return Object.fromEntries(names.map(name => [name, { added: count[name] ?? 0, total: data[name].length }]))
    }
  })
}
