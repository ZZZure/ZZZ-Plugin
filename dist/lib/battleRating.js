const levels = ['C', 'B', 'A', 'S', 'SP', 'SS', 'SSP', 'SSS', 'SSSP'];
export function battleRating(raw, mode = 'abyss') {
    const value = String(raw ?? '').trim() || '—';
    const code = value.toUpperCase().replace(/_?PLUS|[+＋]/, 'P').replace(/_?CROWN$/, '2');
    const level = code === 'SP2' || code === 'SSSP2' ? code.slice(0, -1) : code;
    const order = levels.indexOf(level);
    let icon = order >= 0 && level !== 'C' ? code : undefined;
    let backup;
    if (level === 'SP') {
        icon = mode === 'abyss' ? 'SP' : 'SP2';
        backup = icon === 'SP' ? 'SP2' : 'SP';
    }
    else if (code === 'SSSP2') {
        backup = 'SSSP';
    }
    return {
        text: order < 0 ? value : level.replace('P', '+'),
        icon, backup, order
    };
}
export function atLeastRating(raw, target) {
    return battleRating(raw).order >= levels.indexOf(target);
}
export function isFullScore(score, max, ...knownLimits) {
    const limit = Number(max);
    return limit > 0 ? Number(score) === limit : knownLimits.includes(Number(score));
}
//# sourceMappingURL=battleRating.js.map