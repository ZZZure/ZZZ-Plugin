const clock = (seconds) => String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
export function holoBossStats(data) {
    let stars = 0, seconds = 0, cleanCount = 0;
    const rooms = (data.list ?? []).filter(Boolean).map(row => {
        const time = row.challenge_time;
        const duration = (time?.hour ?? 0) * 3600 + (time?.minute ?? 0) * 60 + (time?.second ?? 0);
        const clean = !!row.boss?.medal?.is_no_injured;
        stars += row.star ?? 0;
        seconds += duration;
        if (clean)
            cleanCount++;
        return { row, clean, elapsed: time ? clock(duration) : '—' };
    });
    return { rooms, stars, seconds, cleanCount, totalTime: clock(seconds) };
}
export function compareHoloBoss(a, b) {
    return b.stars - a.stars || a.seconds - b.seconds || b.cleanCount - a.cleanCount;
}
//# sourceMappingURL=holoBoss.js.map