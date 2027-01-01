// 文件名用 P 表示加号。同一级别的配色和皇冠版本不影响排序。
const levels = ['C', 'B', 'A', 'S', 'SP', 'SS', 'SSP', 'SSS', 'SSSP']

export function battleRating(raw?: string, mode: 'abyss' | 'void' = 'abyss') {
  const value = String(raw ?? '').trim() || '—'
  const code = value.toUpperCase().replace(/_?PLUS|[+＋]/, 'P').replace(/_?CROWN$/, '2')
  const level = code === 'SP2' || code === 'SSSP2' ? code.slice(0, -1) : code
  const order = levels.indexOf(level)
  // C 有排序权重，资源包仅提供 B 及以上的图标。
  let icon = order >= 0 && level !== 'C' ? code : undefined
  let backup: string | undefined
  if (level === 'SP') {
    // 式舆优先使用蓝色 S+，临界优先使用金色 S+。
    icon = mode === 'abyss' ? 'SP' : 'SP2'
    backup = icon === 'SP' ? 'SP2' : 'SP'
  } else if (code === 'SSSP2') {
    backup = 'SSSP'
  }
  return {
    text: order < 0 ? value : level.replace('P', '+'),
    icon, backup, order
  }
}

export function atLeastRating(raw: string | undefined, target: 'S' | 'SP') {
  return battleRating(raw).order >= levels.indexOf(target)
}

export function isFullScore(score: number | string | undefined, max: number | undefined, ...knownLimits: number[]) {
  const limit = Number(max)
  return limit > 0 ? Number(score) === limit : knownLimits.includes(Number(score))
}
