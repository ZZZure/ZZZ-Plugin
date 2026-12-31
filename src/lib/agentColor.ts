import { getMapData } from '../utils/file.js'

type Painting = { skin_id?: number; role_vertical_painting_url?: string; vertical_painting_color?: string | null }

export function paintingSkin(panel?: Painting) {
  return Number(panel?.skin_id || panel?.role_vertical_painting_url?.match(/role_vertical_painting_\d+_(\d+)\./)?.[1] || 0)
}

// 0 表示原皮。未知皮肤优先取该面板的新配色，其次回退原皮。
export function agentColor(id: number | string, panel?: Painting) {
  const colors = getMapData('PanelColors')[id]
  const raw = panel?.vertical_painting_color
  const live = typeof raw === 'string' && /^#[\da-f]{6}$/i.test(raw.trim()) ? raw.trim() : undefined
  return colors?.[paintingSkin(panel)] ?? live ?? colors?.[0]
}
