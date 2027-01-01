import { buildGachaReport } from './report.js';
export function monthlyGacha(records, history = {}, date = '') {
    const report = buildGachaReport('全部抽卡记录', records, Date.now(), history);
    if (typeof report === 'string')
        return report;
    const months = new Map();
    function monthOf(time) {
        if (!time?.startsWith(date))
            return;
        const month = time.slice(0, 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
            return;
        const row = months.get(month) ?? { month, pulls: 0, gold: 0, up: 0 };
        months.set(month, row);
        return row;
    }
    const labels = ['1–30', '31–50', '51–70', '71–80', '81+'];
    let up = 0, wins = 0, trials = 0;
    for (const pool of report.pools) {
        for (const hit of pool.hits) {
            const row = monthOf(hit.item.time);
            if (row) {
                row.pulls++;
                row.gold++;
                if (hit.up)
                    row.up++;
            }
        }
        for (const item of records?.[pool.name] ?? []) {
            if (item.rank_type === '4')
                continue;
            const row = monthOf(item.time);
            if (row)
                row.pulls++;
        }
    }
    if (date && !months.size)
        return date + ' 暂无可按日期统计的抽卡记录';
    const rows = [...months.values()].sort((a, b) => b.month.localeCompare(a.month));
    const known = rows.reduce((total, row) => total + row.pulls, 0);
    const max = Math.max(1, ...rows.map(row => row.pulls));
    const limited = report.pools.filter(pool => pool.limited).map(pool => {
        let successes = 0, losses = 0, guaranteed = 0, unknown = 0, samples = 0;
        const hits = pool.hits;
        const first = pool.hits.at(-1);
        const skipFirst = !!first && !history[pool.name] && first.item.time.startsWith(date);
        const counts = labels.map(() => 0);
        for (const [i, hit] of hits.entries()) {
            if (!hit.item.time.startsWith(date))
                continue;
            if (hit.up) {
                up++;
                if (skipFirst && hit === first)
                    unknown++;
                else if (hits[i + 1] && !hits[i + 1].up)
                    guaranteed++;
                else
                    successes++;
            }
            else
                losses++;
            if (skipFirst && hit === first)
                continue;
            samples++;
            const n = hit.count;
            counts[n <= 30 ? 0 : n <= 50 ? 1 : n <= 70 ? 2 : n <= 80 ? 3 : 4]++;
        }
        wins += successes;
        trials += successes + losses;
        return {
            name: pool.name, tone: pool.tone, wins: successes, losses, guaranteed, unknown, samples, skipFirst,
            rate: successes + losses ? Number((100 * successes / (successes + losses)).toFixed(1)) + '%' : '—',
            bins: counts.map(count => ({ count, percent: samples ? Math.round(100 * count / samples) : 0 }))
        };
    });
    return {
        date, count: date ? known : report.count, gold: rows.reduce((n, row) => n + row.gold, 0), up, labels, limited,
        lowerBound: !!date && !report.complete,
        rate: trials ? (100 * wins / trials).toFixed(1) + '%' : '—',
        skipped: limited.filter(pool => pool.skipFirst).length, unassigned: date ? 0 : Math.max(0, report.count - known),
        months: rows.map(row => ({ ...row, width: row.pulls * 100 / max }))
    };
}
//# sourceMappingURL=monthly.js.map