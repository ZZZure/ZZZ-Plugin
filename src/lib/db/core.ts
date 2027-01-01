import type { ZZZ } from '#interface'
import { checkFolderExistAndCreate } from '../../utils/file.js'
import { dataPath } from '../path.js'
import path from 'path'
import fs from 'fs'

export function panelRevision(uid: string) {
  const info = fs.statSync(path.join(dataPath, 'panel', uid + '.json'), { bigint: true, throwIfNoEntry: false })
  return info && `${info.ino}:${info.mtimeNs}:${info.size}`
}

export const dbPath = {
  gacha: 'gacha',
  gachaHistory: 'gachaHistory',
  panel: 'panel',
  panelHistory: 'panelHistory',
  monthly: 'monthly',
  abyss: 'abyss',
  deadly: 'deadly',
  voidFrontBattle: 'voidFrontBattle',
  curtain: 'curtain',
  climbingTower: 'climbingTower',
  holoBoss: 'holoBoss',
}

// 两类抽卡档案都允许缺少部分池。损坏的存档不能当成首次导入，否则半年以前的逐抽明细无法恢复。
function validGachaFile(name: 'gacha' | 'gachaHistory', data: ZZZ.DBMap['gacha' | 'gachaHistory']) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false
  if (name === 'gacha') {
    return Object.values(data as ZZZ.DBMap['gacha']).every(pool =>
      Array.isArray(pool) && pool.every(item => item?.id && typeof item.time === 'string'))
  }
  return Object.values(data as ZZZ.DBMap['gachaHistory']).every(pool =>
    Number.isSafeInteger(pool?.count) && Number.isSafeInteger(pool?.pity) &&
    Array.isArray(pool?.hits) && pool.hits.every(hit => hit?.item?.item_id && typeof hit.item.time === 'string'))
}

/**
 * 读取数据库
 * @param dbName 数据库名称
 * @param dbFile 数据库文件名
 */
export function getDB<
  Key extends keyof ZZZ.DBMap
>(dbName: Key, dbFile: string): ZZZ.DBMap[Key] | null {
  const db = dbPath[dbName]
  const dbFolder = path.join(dataPath, db)
  try {
    const dbPath = path.join(dbFolder, `${dbFile}.json`)
    const data = JSON.parse(fs.readFileSync(dbPath, 'utf-8'))
    if (dbName === 'panel' && (!Array.isArray(data) || data.some(p => !p?.id))) throw new Error('面板文件格式错误')
    if ((dbName === 'gacha' || dbName === 'gachaHistory') && !validGachaFile(dbName, data)) {
      throw new Error('抽卡记录格式错误')
    }
    return data
  } catch (error: any) {
    if (dbName === 'panel' && error.code !== 'ENOENT') throw error
    if ((dbName === 'gacha' || dbName === 'gachaHistory') && error.code !== 'ENOENT') {
      throw new Error('本地抽卡记录不可读，已保留原文件，请联系机器人主人检查')
    }
    logger.debug(`读取数据库失败: ${error.message}`)
    return null
  }
}

/**
 * 写入数据库
 * @param dbName 数据库名称
 * @param dbFile 数据库文件名
 * @param data 数据
 */
export function setDB<
  Key extends keyof typeof dbPath
>(dbName: Key, dbFile: string, data: ZZZ.DBMap[Key]) {
  const db = dbPath[dbName]
  const dbFolder = path.join(dataPath, db)
  try {
    checkFolderExistAndCreate(dbFolder)
    const dbPath = path.join(dbFolder, `${dbFile}.json`)
    if (dbName === 'curtain' || dbName === 'gacha' || dbName === 'gachaHistory' || dbName === 'panel' || dbName === 'panelHistory') {
      // 先完整写入再替换，磁盘写入失败时保留上一次可读记录。
      const temp = dbPath + '.' + process.pid + '.tmp'
      try {
        fs.writeFileSync(temp, JSON.stringify(data, null, 2))
        fs.renameSync(temp, dbPath)
      } finally {
        if (fs.existsSync(temp)) fs.unlinkSync(temp)
      }
    } else {
      fs.writeFileSync(dbPath, JSON.stringify(data, null, 2))
    }
    return true
  } catch (error: any) {
    logger.debug(`写入数据库失败: ${error.message}`)
    return false
  }
}

/**
 * 删除数据库
 * @param dbName 数据库名称
 * @param dbFile 数据库文件名
 */
export function removeDB(dbName: keyof typeof dbPath, dbFile: string) {
  const db = dbPath[dbName]
  const dbFolder = path.join(dataPath, db)
  try {
    const dbPath = path.join(dbFolder, `${dbFile}.json`)
    if (fs.existsSync(dbPath)) {
      fs.unlinkSync(dbPath)
      return true
    }
  } catch (error: any) {
    logger.debug(`删除数据库失败: ${error.message}`)
  }
  return false
}

/**
 * 读取数据库下所有文件为 list
 * @param dbName 数据库名称
 */
export function getAllDB<
  Key extends keyof typeof dbPath
>(dbName: Key): ZZZ.DBMap[Key][] {
  const db = dbPath[dbName]
  const dbFolder = path.join(dataPath, db)
  try {
    const files = fs.readdirSync(dbFolder)
    return files
      .filter(file => file.endsWith('.json'))
      .map(file => JSON.parse(fs.readFileSync(path.join(dbFolder, file), 'utf-8')))
  } catch (error: any) {
    logger.debug(`读取数据库失败: ${error.message}`)
    return []
  }
}

/**
 * 删除数据库下所有文件
 * @param dbName 数据库名称
 */
export function removeAllDB(dbName: keyof typeof dbPath) {
  const db = dbPath[dbName]
  const dbFolder = path.join(dataPath, db)
  try {
    const files = fs.readdirSync(dbFolder)
    files
      .filter(file => file.endsWith('.json'))
      .forEach(file => fs.unlinkSync(path.join(dbFolder, file)))
    return true
  } catch (error: any) {
    logger.debug(`删除数据库失败: ${error.message}`)
    return false
  }
}
