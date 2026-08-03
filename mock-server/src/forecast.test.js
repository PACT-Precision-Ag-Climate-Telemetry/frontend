import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { linearFit, projectWaterLevel, currentPhaseDays } from './forecast.js'

const THRESHOLDS = { awdTarget: -15, soilSurface: 0, floodMax: 5 }

// The dataset used throughout the TOR presentation deck. Keeping the tests on exactly these
// numbers is deliberate: `npm test` then doubles as live acceptance evidence.
const DECK_LEVELS = [2.0, -0.8, -3.7, -6.5, -9.4]
const daysOf = (levels) => levels.map((v, i) => ({ label: `08-0${i + 1}`, waterLevelCm: v }))

describe('linearFit', () => {
  test('recovers the deck slope of -2.85 cm/day', () => {
    const { slope, rSquared } = linearFit(DECK_LEVELS)
    assert.ok(Math.abs(slope - -2.85) < 1e-9, `slope was ${slope}`)
    assert.ok(rSquared > 0.99, `rSquared was ${rSquared}`)
  })

  test('a flat series has no usable trend', () => {
    const { slope, rSquared } = linearFit([-5, -5, -5, -5])
    assert.equal(slope, 0)
    assert.equal(rSquared, 0)
  })
})

describe('projectWaterLevel', () => {
  test('reproduces the deck projection exactly', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf(DECK_LEVELS),
      forecastRainMm: [0, 35, 2],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, true)
    assert.equal(r.phase, 'drying')
    assert.equal(r.drainRateCmPerDay, -2.85)
    assert.equal(r.daysToAwdNoRain, 2.0)
    assert.equal(r.daysToAwdWithRain, null)
    assert.deepEqual(r.projected.map((p) => p.levelCm), [-12.25, -12.3, -14.99])
    assert.deepEqual(r.projected.map((p) => p.rainCm), [0, 2.8, 0.16])
    assert.equal(r.isSupplementaryOnly, true)
  })

  test('still reports the no-rain figure when weather is unavailable', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf(DECK_LEVELS),
      forecastRainMm: null,
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, true)
    assert.equal(r.daysToAwdNoRain, 2.0)
    assert.deepEqual(r.projected, [])
    assert.equal(r.daysToAwdWithRain, null)
    assert.equal(r.daysToFloodWithRain, null)
  })

  test('refuses to forecast on fewer than 3 days in the phase', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([-2.0, -5.0]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, false)
    assert.equal(r.reasonText, 'มีข้อมูลในช่วงปัจจุบันน้อยกว่า 3 วัน')
  })

  test('refuses to forecast when the level is not moving linearly', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([-2, -12, -3, -14, -4]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, false)
    assert.equal(r.reasonText, 'ระดับน้ำไม่ได้เปลี่ยนแปลงเป็นแนวโน้มชัดเจนพอ')
  })

  test('a rising phase projects upward and reports no AWD figure', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([0.5, 1.6, 2.7, 3.8]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.phase, 'flooding')
    assert.equal(r.daysToAwdNoRain, null)
    // Guards the sign of the stepping formula: with `- Math.abs(b)` these would fall instead,
    // and every other assertion in this test would still pass.
    const levels = r.projected.map((p) => p.levelCm)
    assert.ok(levels[0] > 3.8, `first projected level was ${levels[0]}`)
    assert.ok(levels[1] > levels[0] && levels[2] > levels[1], `levels were ${levels}`)
    assert.equal(r.daysToFloodWithRain, 2)
  })

  test('changing k changes the projection', () => {
    const args = { phaseDays: daysOf(DECK_LEVELS), forecastRainMm: [0, 35, 2], thresholds: THRESHOLDS }
    const low = projectWaterLevel({ ...args, k: 0.5 })
    const high = projectWaterLevel({ ...args, k: 0.8 })
    assert.equal(low.rainEffectivenessK, 0.5)
    assert.equal(high.rainEffectivenessK, 0.8)
    assert.ok(
      low.projected[1].levelCm < high.projected[1].levelCm,
      `k=0.5 gave ${low.projected[1].levelCm}, k=0.8 gave ${high.projected[1].levelCm}`,
    )
  })
})

describe('currentPhaseDays', () => {
  const day = (v) => ({ label: 'x', waterLevelCm: v })

  test('keeps only the run below the surface after a reflood', () => {
    const all = [day(-18), day(-20), day(3), day(1), day(-2), day(-6), day(-9)]
    const phase = currentPhaseDays(all, 0)
    assert.deepEqual(phase.map((d) => d.waterLevelCm), [-2, -6, -9])
  })

  test('keeps only the run above the surface while flooding', () => {
    const all = [day(-9), day(-4), day(1), day(3)]
    const phase = currentPhaseDays(all, 0)
    assert.deepEqual(phase.map((d) => d.waterLevelCm), [1, 3])
  })

  test('returns an empty array for no data', () => {
    assert.deepEqual(currentPhaseDays([], 0), [])
  })
})
