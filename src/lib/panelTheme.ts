// 在该相对亮度下，黑字和白字与底色的对比度相同。
const INK_THRESHOLD = Math.sqrt(0.05 * 1.05) - 0.05
const MIN_ACCENT_LUMINANCE = 0.48

// sRGB 相对亮度
function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map(value => {
    const c = value / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function hex(rgb: number[]) {
  return '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('')
}

/** 米游社立绘色仅用于面板和伤害详情。旧面板和展柜缺色时沿用样式表默认值。 */
export function panelTheme(color?: string | null) {
  if (typeof color !== 'string') return
  const base = color.trim()
  if (!/^#[0-9a-f]{6}$/i.test(base)) return

  const rgb = [1, 3, 5].map(i => parseInt(base.slice(i, i + 2), 16))
  // 保留分区条的原色。深底上的分数和标签单独提亮，避免深蓝、深红等颜色看不清。
  const peak = Math.max(...rgb)
  let accent = rgb.map(c => peak ? c * 255 / peak : 255)
  while (luminance(accent) < MIN_ACCENT_LUMINANCE) {
    accent = accent.map(c => c + (255 - c) * 0.1)
  }

  return {
    base,
    ink: luminance(rgb) > INK_THRESHOLD ? '#000000' : '#ffffff',
    accent: hex(accent),
    light: hex(accent.map(c => c + (255 - c) * 0.5)),
    shade: hex(rgb.map(c => c * 0.68))
  }
}
