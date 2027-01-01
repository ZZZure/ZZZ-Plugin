const terms = {
    1000057: '愿火',
    1000058: '链齿',
    1000059: '旗令',
    1000060: '愿核',
    1000061: '烬痕',
    1000062: '烬灭',
    1000063: '极昼',
    1000064: '众愿一心',
    1000065: '整备',
    3000015: '锐暴伤害',
    3000038: '残痕',
    3000039: '毁伤'
};
export function skillText(text, level) {
    return text
        .replace(/\{LAYOUT_CONSOLECONTROLLER#[^}]*\}\{LAYOUT_FALLBACK#([^}]*)\}/g, '$1')
        .replace(/\{CAL:([^,]+),(\d+),(\d+)\}/g, (original, expression, scale, precision) => {
        const formula = expression.replace(/AvatarSkillLevel\(\d+\)/g, String(level));
        if (!/^-?[\d.]+(?:[+*][\d.]+)*$/.test(formula))
            return original;
        const value = formula.split('+').reduce((sum, term) => sum + term.split('*').reduce((n, factor) => n * Number(factor), 1), 0);
        const result = value * Number(scale);
        return Number.isFinite(result) && Number(precision) <= 10
            ? String(Number(result.toFixed(Number(precision)))) : original;
    });
}
export function parseRichText(text = '', level = 0) {
    return skillText(text, level)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/&lt;Term:(\d+)&gt;(.*?)&lt;\/Term&gt;/g, (_, id, label) => label || `<strong style="--tone:#FFFFFF">[${terms[id] ?? '术语 ' + id}]</strong>`)
        .replace(/&lt;IconMap:Icon_(\w+)&gt;/g, (_, key) => {
        const icon = key.replace(/^SpecialReady_\w+$/, 'SpecialReady').replace(/^Ult_\w+$/, 'UltimateReady');
        return `<span class="skill-icon ${icon}"></span>`;
    })
        .replace(/&lt;color=#([0-9a-f]{6})&gt;(.+?)&lt;\/color&gt;/gi, '<strong style="--tone:#$1">$2</strong>')
        .replace(/([+-]?\d+(?:\.\d+)?(?:%|秒|层|点|次|段|枚|级|米)|\+\d+)/g, '<b>$1</b>')
        .split(/\r?\n/)
        .filter(line => line.trim())
        .map(line => '<div class="line">' + line + '</div>')
        .join('');
}
//# sourceMappingURL=richText.js.map