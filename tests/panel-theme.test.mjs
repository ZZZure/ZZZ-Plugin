import assert from 'node:assert/strict'
import { test } from 'node:test'
import { panelTheme } from '../dist/lib/panelTheme.js'

function contrast(foreground, background) {
  const luminance = color => color.slice(1).match(/../g).reduce((sum, hex, i) => {
    const channel = parseInt(hex, 16) / 255
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    return sum + [0.2126, 0.7152, 0.0722][i] * linear
  }, 0)
  const a = luminance(foreground)
  const b = luminance(background)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

test('missing or malformed painting colors leave the default panel palette intact', () => {
  for (const value of [undefined, null, '', '  ', 0, {}, '#abc', '05777A', '#12345678', '#12gg34', '#123456; color:red']) {
    assert.equal(panelTheme(value), undefined)
  }
})

test('the heading keeps the agent color and picks readable text on dark and light backgrounds', () => {
  for (const [base, ink] of [
    ['#05777A', '#ffffff'], ['#C77DFB', '#000000'], ['#daef94', '#000000'],
    ['#000000', '#ffffff'], ['#ffffff', '#000000']
  ]) {
    const theme = panelTheme(' ' + base + ' ')
    assert.equal(theme.base, base)
    assert.equal(theme.ink, ink)
    assert.ok(contrast(theme.ink, base) >= 4.5)
    for (const color of Object.values(theme)) assert.match(color, /^#[\da-f]{6}$/i)
  }
})

test('scores and damage values stay readable on dark backgrounds without erasing the agent color', () => {
  for (const base of ['#0000ff', '#000000', '#ff0000', '#05777A', '#ffffff']) {
    const { accent, light } = panelTheme(base)
    assert.ok(contrast(accent, '#353740') >= 4.5)
    assert.ok(contrast(light, '#26272b') >= 4.5)
  }
  assert.notEqual(panelTheme('#0000ff').accent, panelTheme('#ff0000').accent)
  assert.equal(panelTheme('#00ff00').accent, '#00ff00')
})
