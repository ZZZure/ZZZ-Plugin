/**
 * 按万分位计算双暴总和，避免 33.4% × 2 + 133.2% 略小于 200%。
 * @param {number} rate
 * @param {number} damage
 */
export function getCritValue(rate, damage) {
  return Math.round((rate * 2 + damage) * 10000) / 10000
}
