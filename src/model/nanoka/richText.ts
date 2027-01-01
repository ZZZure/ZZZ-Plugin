// Nanoka 在部分技能和影画中只给出术语 ID，角色数据里没有单独的术语表。
const terms: Record<string, string> = {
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
}

// Nanoka 在说明和属性值中共用等级占位符，例如 {CAL:0.08+AvatarSkillLevel(1)*0.01,100,2}。
export function skillText(text: string, level: number) {
  return text
    .replace(/\{LAYOUT_CONSOLECONTROLLER#[^}]*\}\{LAYOUT_FALLBACK#([^}]*)\}/g, '$1')
    .replace(/\{CAL:([^,]+),(\d+),(\d+)\}/g, (original, expression: string, scale, precision) => {
      const formula = expression.replace(/AvatarSkillLevel\(\d+\)/g, String(level))
      if (!/^-?[\d.]+(?:[+*][\d.]+)*$/.test(formula)) return original
      const value = formula.split('+').reduce((sum, term) =>
        sum + term.split('*').reduce((n, factor) => n * Number(factor), 1), 0)
      const result = value * Number(scale)
      return Number.isFinite(result) && Number(precision) <= 10
        ? String(Number(result.toFixed(Number(precision)))) : original
    })
}

/** 只将游戏的术语、按键和颜色标记转换为 HTML，说明中的其他字符按正文显示。 */
export function parseRichText(text = '', level = 0) {
  return skillText(text, level)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/&lt;Term:(\d+)&gt;(.*?)&lt;\/Term&gt;/g, (_, id: string, label: string) =>
      label || `<strong style="--tone:#FFFFFF">[${terms[id] ?? '术语 ' + id}]</strong>`)
    .replace(/&lt;IconMap:Icon_(\w+)&gt;/g, (_, key: string) => {
      const icon = key.replace(/^SpecialReady_\w+$/, 'SpecialReady').replace(/^Ult_\w+$/, 'UltimateReady')
      return `<span class="skill-icon ${icon}"></span>`
    })
    .replace(/&lt;color=#([0-9a-f]{6})&gt;(.+?)&lt;\/color&gt;/gi, '<strong style="--tone:#$1">$2</strong>')
    .replace(/([+-]?\d+(?:\.\d+)?(?:%|秒|层|点|次|段|枚|级|米)|\+\d+)/g, '<b>$1</b>')
    .split(/\r?\n/)
    .filter(line => line.trim())
    .map(line => '<div class="line">' + line + '</div>')
    .join('')
}
