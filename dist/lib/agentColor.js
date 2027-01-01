import { getMapData } from '../utils/file.js';
export function paintingSkin(panel) {
    return Number(panel?.skin_id || panel?.role_vertical_painting_url?.match(/role_vertical_painting_\d+_(\d+)\./)?.[1] || 0);
}
export function agentColor(id, panel) {
    const colors = getMapData('PanelColors')[id];
    const raw = panel?.vertical_painting_color;
    const live = typeof raw === 'string' && /^#[\da-f]{6}$/i.test(raw.trim()) ? raw.trim() : undefined;
    return colors?.[paintingSkin(panel)] ?? live ?? colors?.[0];
}
//# sourceMappingURL=agentColor.js.map