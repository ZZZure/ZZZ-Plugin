const day = 86400;
const week = 7 * day;
const pad = (n) => String(n).padStart(2, '0');
function beijing(seconds) {
    const d = new Date((seconds + 8 * 3600) * 1000);
    const date = pad(d.getUTCMonth() + 1) + '/' + pad(d.getUTCDate());
    const time = pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
    return { date, time, weekday: '星期' + '日一二三四五六'[d.getUTCDay()] };
}
function countdown(seconds) {
    if (seconds >= day)
        return Math.floor(seconds / day) + '天' + Math.floor(seconds % day / 3600) + '小时';
    if (seconds >= 3600)
        return Math.floor(seconds / 3600) + '小时' + Math.floor(seconds % 3600 / 60) + '分';
    return Math.ceil(seconds / 60) + '分钟';
}
function layout(left, right, iconWidth) {
    const track = 748;
    const available = (right - left) * track / 100;
    if (available >= iconWidth + 220)
        return 'inline';
    if (available < iconWidth + 10 || Math.max(left, 100 - right) * track / 100 < 230)
        return 'stacked';
    return left > 100 - right ? 'before' : 'after';
}
export function calendarPage(data, now = Number(data.cur_time)) {
    const info = data.version_info;
    const start = Number(info?.start_time);
    const end = Number(info?.end_time);
    const span = end - start;
    if (!info?.version || !(start > 0 && span > 0 && span <= 366 * day) || !Number.isFinite(now) || now <= 0 ||
        !Array.isArray(data.card_pool_list) || !Array.isArray(data.activity_list)) {
        throw new Error('活动日历数据格式异常');
    }
    const percent = (value) => Math.max(0, Math.min(100, (value - start) * 100 / span));
    const weeks = Array.from({ length: Math.ceil(span / week) }, (_, i) => {
        const from = start + i * week;
        const to = Math.min(end, from + week);
        return { date: beijing(from).date, width: percent(to) - percent(from), current: from <= now && now < to };
    });
    function events(list, pool) {
        return list.flatMap(item => {
            const from = Number(item?.start_time);
            const to = Number(item?.end_time);
            if (typeof item?.name !== 'string' || !item.name.trim() || !(from > 0 && to > from) ||
                !Number.isFinite(to) || to < start || from >= end)
                return [];
            const begin = beijing(from);
            const finish = beijing(to);
            const state = now < from ? 'future' : now > to ? 'ended' : 'active';
            const remaining = state === 'future' ? countdown(from - now) + '后开启'
                : state === 'active' ? '剩余 ' + countdown(to - now + 1) : '已结束';
            const icons = pool ? [item.card_avatar] : (Array.isArray(item.reward_icons) ? item.reward_icons : []);
            const images = icons.filter((url) => typeof url === 'string' && !!url);
            const left = percent(from);
            const right = percent(to);
            return [{
                    pool, state: state, remaining, images, rarity: pool ? item.card_rarity : undefined,
                    title: pool ? item.name.replace(/\s*-\s*限时频段$/, '').replaceAll('/', ' / ') : item.name,
                    dates: `${begin.date} ${begin.time} – ${finish.date} ${finish.time}`,
                    left, width: right - left, continued: to > end,
                    layout: layout(left, right, pool ? 128 : images.length * 52),
                    order: Number(item.order) || 0, from, to
                }];
        });
    }
    const priority = { active: 0, future: 1, ended: 2 };
    const rows = [...events(data.card_pool_list, true), ...events(data.activity_list, false)].sort((a, b) => priority[a.state] - priority[b.state] ||
        (a.state === 'active' ? a.to - b.to : a.state === 'future' ? a.from - b.from : b.to - a.to) ||
        b.order - a.order || a.from - b.from);
    const ongoing = rows.filter(row => row.state === 'active');
    const urgent = ongoing.filter(row => row.to - now < 3 * day);
    const ending = (urgent.length ? urgent : ongoing).slice(0, 3).map(row => ({
        title: row.title, remaining: row.remaining, finish: beijing(row.to)
    }));
    const active = ongoing.length;
    const future = rows.filter(row => row.state === 'future').length;
    return {
        version: info.version, start: beijing(start).date, end: beijing(end).date,
        today: beijing(now), marker: now >= start && now < end ? percent(now) : null,
        weeks, rows, ending, urgentCount: urgent.length, active, future, ended: rows.length - active - future
    };
}
//# sourceMappingURL=calendar.js.map