import path from 'node:path'
import { dataPath } from './path.js'
import { historyStore } from './db/history.js'
export { panelRevision } from './db/core.js'
import settings from './settings.js'
import { archivePanels, retention } from './panelHistory.js'
import type { ZZZ } from '#interface'
import {
  getDB,
  setDB,
  removeDB,
  removeAllDB
} from './db/core.js'

/**
 * 获取抽卡记录
 */
export function getGachaLog(uid: string) {
  return getDB('gacha', uid)
}

/**
 * 保存抽卡记录
 */
export function saveGachaLog(uid: string, data: ZZZ.DBMap['gacha']) {
  if (!setDB('gacha', uid, data)) throw new Error('逐抽记录保存失败，请检查数据目录')
}

export function getGachaHistory(uid: string) {
  return getDB('gachaHistory', uid) ?? {}
}

export function saveGachaHistory(uid: string, data: ZZZ.DBMap['gachaHistory']) {
  if (!setDB('gachaHistory', uid, data)) throw new Error('调频历史保存失败，请检查数据目录')
}

/**
 * 获取面板数据
 */
export function getPanelData(uid: string) {
  return getDB('panel', uid) || []
}

/**
 * 保存面板数据
 */
export function savePanelData(uid: string, data: ZZZ.DBMap['panel']) {
  if (!setDB('panel', uid, data)) throw new Error('面板保存失败，请检查数据目录权限及磁盘空间')
}

const userHistory = (uid: string) => historyStore(path.join(dataPath, 'panelHistory'), uid)
export function getPanelHistory(uid: string, id: number) {
  return userHistory(uid).get(id)
}

export function savePanelHistory(uid: string, id: number, value: ZZZ.DBMap['panelHistory'][number]) {
  try {
    userHistory(uid).update(id, () => value)
    return true
  } catch (err) {
    logger.warn('[ZZZ-Plugin] 历史面板写入失败', err)
    return false
  }
}

// 主面板写入成功后才归档。单个角色存储异常不应影响其他角色。
export function recordPanelHistory(uid: string, previous: ZZZ.DBMap['panel'], updated: ZZZ.DBMap['panel']) {
  if (!updated.length) return
  const old = new Map(previous.map(p => [p.id, p]))
  const now = Date.now()
  const limit = retention(settings.getConfig('panel').historyLimit)
  const store = userHistory(uid)
  for (const panel of updated) {
    const { id } = panel
    const before = old.get(id)
    try {
      store.update(id, current =>
        archivePanels(current ? { [id]: current } : {}, before ? [before] : [], [panel], now, limit)[id])
    } catch (err) {
      logger.warn(`[ZZZ-Plugin] 角色 ${id} 历史面板归档失败`, err)
    }
  }
}

/**
 * 保存深渊数据
 */
export function saveAbyssData(uid: string, data: ZZZ.DBMap['abyss']) {
  return setDB('abyss', uid, data)
}

/**
 * 获取深渊数据
 */
export function getAbyssData(uid: string) {
  return getDB('abyss', uid)
}

/**
 * 删除深渊数据
 */
export function removeAbyssData(uid: string) {
  return removeDB('abyss', uid)
}

/**
 * 批量获取深渊数据
 */
export function getAbyssDataInGroupRank(uids: string[]) {
  return uids.map(uid => getAbyssData(uid)).filter((item): item is ZZZ.DBMap['abyss'] => item !== null)
}

/**
 * 删除所有深渊数据
 */
export function removeAllAbyssData(): boolean {
  return removeAllDB('abyss')
}

/**
 * 保存危局数据
 */
export function saveDeadlyData(uid: string, data: ZZZ.DBMap['deadly']) {
  return setDB('deadly', uid, data)
}

/**
 * 获取危局数据
 */
export function getDeadlyData(uid: string) {
  return getDB('deadly', uid)
}

/**
 * 删除危局数据
 */
export function removeDeadlyData(uid: string) {
  return removeDB('deadly', uid)
}

/**
 * 批量获取危局数据
 */
export function getDeadlyDataInGroupRank(uids: string[]) {
  return uids.map(uid => getDeadlyData(uid)).filter((item): item is ZZZ.DBMap['deadly'] => item !== null)
}

/**
 * 删除所有危局数据
 */
export function removeAllDeadlyData(): boolean {
  return removeAllDB('deadly')
}

/**
 * 保存临界推演数据
 */
export function saveVoidFrontBattleData(uid: string, data: ZZZ.DBMap['voidFrontBattle']) {
  return setDB('voidFrontBattle', uid, data)
}

/**
 * 获取临界推演数据
 */
export function getVoidFrontBattleData(uid: string) {
  return getDB('voidFrontBattle', uid);
}

/**
 * 删除临界推演数据
 */
export function removeVoidFrontBattleData(uid: string) {
  return removeDB('voidFrontBattle', uid);
}

/**
 * 批量获取临界推演数据
 */
export function getVoidFrontBattleDataInGroupRank(uids: string[]) {
  return uids.map(uid => getVoidFrontBattleData(uid)).filter((item): item is ZZZ.DBMap['voidFrontBattle'] => item !== null);
}

/**
 * 删除所有临界推演数据
 */
export function removeAllVoidFrontBattleData() {
  return removeAllDB('voidFrontBattle');
}

/**
 * 获取菲林月历数据
 */
export function getMonthlyData(uid: string) {
  return getDB('monthly', uid) || []
}

/**
 * 保存菲林月历数据
 */
export function saveMonthlyData(uid: string, data: ZZZ.DBMap['monthly']) {
  setDB('monthly', uid, data)
}

/**
 * 保存爬塔数据
 */
export function saveClimbingTowerData(uid: string, data: ZZZ.DBMap['climbingTower']) {
  return setDB('climbingTower', uid, data)
}

/**
 * 获取爬塔数据
 */
export function getClimbingTowerData(uid: string) {
  return getDB('climbingTower', uid);
}

/**
 * 删除爬塔数据
 */
export function removeClimbingTowerData(uid: string) {
  return removeDB('climbingTower', uid);
}

/**
 * 批量获取爬塔数据
 */
export function getClimbingTowerDataInGroupRank(uids: string[]) {
  return uids.map(uid => getClimbingTowerData(uid)).filter((item): item is ZZZ.DBMap['climbingTower'] => item !== null);
}

/**
 * 删除所有爬塔数据
 */
export function removeAllClimbingTowerData() {
  return removeAllDB('climbingTower');
}

/**
 * 保存拟境湮灭战数据
 */
export function saveHoloBossData(uid: string, data: ZZZ.DBMap['holoBoss']) {
  return setDB('holoBoss', uid, data)
}

/**
 * 获取拟境湮灭战数据
 */
export function getHoloBossData(uid: string) {
  return getDB('holoBoss', uid)
}

/**
 * 删除拟境湮灭战数据
 */
export function removeHoloBossData(uid: string) {
  return removeDB('holoBoss', uid)
}

/**
 * 批量获取拟境湮灭战数据
 */
export function getHoloBossDataInGroupRank(uids: string[]) {
  return uids.map(uid => getHoloBossData(uid)).filter((item): item is ZZZ.DBMap['holoBoss'] => item !== null)
}

/**
 * 删除所有拟境湮灭战数据
 */
export function removeAllHoloBossData(): boolean {
  return removeAllDB('holoBoss')
}

/**
 * 保存启幕编演数据
 */
export function saveCurtainData(uid: string, data: ZZZ.DBMap['curtain']) {
  return setDB('curtain', uid, data)
}

/**
 * 批量获取启幕编演数据
 */
export function getCurtainDataInGroupRank(uids: string[]) {
  return uids.map(uid => getDB('curtain', uid)).filter((row): row is ZZZ.DBMap['curtain'] => row !== null)
}
