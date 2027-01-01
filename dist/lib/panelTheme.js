const INK_THRESHOLD = Math.sqrt(0.05 * 1.05) - 0.05;
const MIN_ACCENT_LUMINANCE = 0.48;
function luminance(rgb) {
    const [r, g, b] = rgb.map(value => {
        const c = value / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function hex(rgb) {
    return '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
}
export function panelTheme(color) {
    if (typeof color !== 'string')
        return;
    const base = color.trim();
    if (!/^#[0-9a-f]{6}$/i.test(base))
        return;
    const rgb = [1, 3, 5].map(i => parseInt(base.slice(i, i + 2), 16));
    const peak = Math.max(...rgb);
    let accent = rgb.map(c => peak ? c * 255 / peak : 255);
    while (luminance(accent) < MIN_ACCENT_LUMINANCE) {
        accent = accent.map(c => c + (255 - c) * 0.1);
    }
    return {
        base,
        ink: luminance(rgb) > INK_THRESHOLD ? '#000000' : '#ffffff',
        accent: hex(accent),
        light: hex(accent.map(c => c + (255 - c) * 0.5)),
        shade: hex(rgb.map(c => c * 0.68))
    };
}
//# sourceMappingURL=panelTheme.js.map