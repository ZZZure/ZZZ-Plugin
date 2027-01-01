import path from 'node:path';
import { dataPath } from './path.js';
import { historyStore } from './db/history.js';
export { panelRevision } from './db/core.js';
import settings from './settings.js';
import { archivePanels, retention } from './panelHistory.js';
import { getDB, setDB, removeDB, removeAllDB } from './db/core.js';
export function getGachaLog(uid) {
    return getDB('gacha', uid);
}
export function saveGachaLog(uid, data) {
    if (!setDB('gacha', uid, data))
        throw new Error('逐抽记录保存失败，请检查数据目录');
}
export function getGachaHistory(uid) {
    return getDB('gachaHistory', uid) ?? {};
}
export function saveGachaHistory(uid, data) {
    if (!setDB('gachaHistory', uid, data))
        throw new Error('调频历史保存失败，请检查数据目录');
}
export function getPanelData(uid) {
    return getDB('panel', uid) || [];
}
export function savePanelData(uid, data) {
    if (!setDB('panel', uid, data))
        throw new Error('面板保存失败，请检查数据目录权限及磁盘空间');
}
const userHistory = (uid) => historyStore(path.join(dataPath, 'panelHistory'), uid);
export function getPanelHistory(uid, id) {
    return userHistory(uid).get(id);
}
export function savePanelHistory(uid, id, value) {
    try {
        userHistory(uid).update(id, () => value);
        return true;
    }
    catch (err) {
        logger.warn('[ZZZ-Plugin] 历史面板写入失败', err);
        return false;
    }
}
export function recordPanelHistory(uid, previous, updated) {
    if (!updated.length)
        return;
    const old = new Map(previous.map(p => [p.id, p]));
    const now = Date.now();
    const limit = retention(settings.getConfig('panel').historyLimit);
    const store = userHistory(uid);
    for (const panel of updated) {
        const { id } = panel;
        const before = old.get(id);
        try {
            store.update(id, current => archivePanels(current ? { [id]: current } : {}, before ? [before] : [], [panel], now, limit)[id]);
        }
        catch (err) {
            logger.warn(`[ZZZ-Plugin] 角色 ${id} 历史面板归档失败`, err);
        }
    }
}
export function saveAbyssData(uid, data) {
    return setDB('abyss', uid, data);
}
export function getAbyssData(uid) {
    return getDB('abyss', uid);
}
export function removeAbyssData(uid) {
    return removeDB('abyss', uid);
}
export function getAbyssDataInGroupRank(uids) {
    return uids.map(uid => getAbyssData(uid)).filter((item) => item !== null);
}
export function removeAllAbyssData() {
    return removeAllDB('abyss');
}
export function saveDeadlyData(uid, data) {
    return setDB('deadly', uid, data);
}
export function getDeadlyData(uid) {
    return getDB('deadly', uid);
}
export function removeDeadlyData(uid) {
    return removeDB('deadly', uid);
}
export function getDeadlyDataInGroupRank(uids) {
    return uids.map(uid => getDeadlyData(uid)).filter((item) => item !== null);
}
export function removeAllDeadlyData() {
    return removeAllDB('deadly');
}
export function saveVoidFrontBattleData(uid, data) {
    return setDB('voidFrontBattle', uid, data);
}
export function getVoidFrontBattleData(uid) {
    return getDB('voidFrontBattle', uid);
}
export function removeVoidFrontBattleData(uid) {
    return removeDB('voidFrontBattle', uid);
}
export function getVoidFrontBattleDataInGroupRank(uids) {
    return uids.map(uid => getVoidFrontBattleData(uid)).filter((item) => item !== null);
}
export function removeAllVoidFrontBattleData() {
    return removeAllDB('voidFrontBattle');
}
export function getMonthlyData(uid) {
    return getDB('monthly', uid) || [];
}
export function saveMonthlyData(uid, data) {
    setDB('monthly', uid, data);
}
export function saveClimbingTowerData(uid, data) {
    return setDB('climbingTower', uid, data);
}
export function getClimbingTowerData(uid) {
    return getDB('climbingTower', uid);
}
export function removeClimbingTowerData(uid) {
    return removeDB('climbingTower', uid);
}
export function getClimbingTowerDataInGroupRank(uids) {
    return uids.map(uid => getClimbingTowerData(uid)).filter((item) => item !== null);
}
export function removeAllClimbingTowerData() {
    return removeAllDB('climbingTower');
}
export function saveHoloBossData(uid, data) {
    return setDB('holoBoss', uid, data);
}
export function getHoloBossData(uid) {
    return getDB('holoBoss', uid);
}
export function removeHoloBossData(uid) {
    return removeDB('holoBoss', uid);
}
export function getHoloBossDataInGroupRank(uids) {
    return uids.map(uid => getHoloBossData(uid)).filter((item) => item !== null);
}
export function removeAllHoloBossData() {
    return removeAllDB('holoBoss');
}
export function saveCurtainData(uid, data) {
    return setDB('curtain', uid, data);
}
export function getCurtainDataInGroupRank(uids) {
    return uids.map(uid => getDB('curtain', uid)).filter((row) => row !== null);
}
//# sourceMappingURL=db.js.map