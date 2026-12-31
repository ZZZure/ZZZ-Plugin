import assert from 'node:assert/strict'
import { test } from 'node:test'
import benScore from '../dist/model/damage/character/本/score.js'
import aliceScore from '../dist/model/damage/character/爱丽丝/score.js'
import { getCritValue } from '../dist/model/score/critValue.js'

function panel(rate, damage, proficiency = 200) {
  return {
    initial_properties: {
      CRITRate: rate / 100,
      CRITDMG: damage / 100,
      AnomalyProficiency: proficiency
    }
  }
}

for (const [name, score, rule] of [
  ['本', benScore, '你没戴安全帽！'],
  ['爱丽丝', aliceScore, '直伤流']
]) {
  test(`${name} switches rules right at 200% crit value`, () => {
    assert.equal(score(panel(33.4, 133.1)), undefined)
    assert.equal(score(panel(33.4, 133.2))?.[0], rule)
    assert.equal(score(panel(64.6, 70.8))?.[0], rule)
    assert.equal(score(panel(33.4, 133.3))?.[0], rule)
  })
}

test('Alice still needs less than 300 anomaly proficiency', () => {
  assert.equal(aliceScore(panel(33.4, 133.2, 300)), undefined)
})

test('preset thresholds keep the precision of the displayed percentages', () => {
  assert.equal(getCritValue(5.2 / 100, 89.6 / 100), 1)
  assert.equal(getCritValue(20.2 / 100, 109.6 / 100), 1.5)
  assert.equal(getCritValue(70.6 / 100, 78.8 / 100), 2.2)
  assert.equal(getCritValue(33.4 / 100, 133.19 / 100), 1.9999)
})
