const refreshing = new Set();
const maxInterval = 1000;
export function gachaInterval(value) {
    return Number.isFinite(value) ? Math.min(maxInterval, Math.max(0, Math.floor(value))) : 60;
}
export async function withGachaCooldown(uid, interval, refresh) {
    const id = String(uid);
    if (refreshing.has(id))
        throw new Error('该账号的抽卡记录正在更新，请稍后查看');
    refreshing.add(id);
    try {
        const key = `ZZZ:GACHA:${id}:LASTTIME`;
        const seconds = gachaInterval(interval);
        if (seconds > 0) {
            const last = Number(await redis.get(key));
            const remaining = seconds - Math.floor((Date.now() - last) / 1000);
            if (last > 0 && remaining > 0)
                throw new Error(`抽卡记录刚刚更新过，请在 ${remaining} 秒后重试`);
        }
        const result = await refresh();
        if (seconds > 0)
            await redis.set(key, String(Date.now()), { EX: maxInterval });
        return result;
    }
    finally {
        refreshing.delete(id);
    }
}
//# sourceMappingURL=cooldown.js.map