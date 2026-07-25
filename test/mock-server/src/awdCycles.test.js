import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { classifySeason, THRESHOLDS_CM } from './awdCycles.js'

const SENSOR_OFFSET_CM = 15

function mkRows(cms) {
  return cms.map((cm, i) => ({ waterLevel: SENSOR_OFFSET_CM - cm, createdAt: new Date(i * 3600_000) }))
}

describe('classifySeason', () => {
  test('empty telemetry -> continuous_flooding, 0 closed cycles', () => {
    const result = classifySeason([], SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'continuous_flooding')
    assert.equal(result.closedCount, 0)
  })

  test('single reading -> continuous_flooding (not enough data to detect a cycle)', () => {
    const result = classifySeason(mkRows([5]), SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'continuous_flooding')
    assert.equal(result.closedCount, 0)
  })

  test('one full drain-and-reflood cycle -> single_drainage', () => {
    const result = classifySeason(mkRows([5, 5, -20, -20, 5, 5]), SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'single_drainage')
    assert.equal(result.closedCount, 1)
    assert.equal(result.cycles[0].minWaterLevelCm, -20)
  })

  test('two full drain-and-reflood cycles -> multiple_drainage', () => {
    const result = classifySeason(
      mkRows([5, 5, -20, -20, 5, 5, -20, -20, 5, 5]),
      SENSOR_OFFSET_CM,
      THRESHOLDS_CM,
    )
    assert.equal(result.category, 'multiple_drainage')
    assert.equal(result.closedCount, 2)
  })

  test('a cycle that opens but never closes by the end of the data is not counted', () => {
    const result = classifySeason(mkRows([5, 5, -20, -20]), SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'continuous_flooding')
    assert.equal(result.closedCount, 0)
  })

  test('a single low reading (not 2 consecutive) does not open a cycle — debounces sensor noise', () => {
    const result = classifySeason(mkRows([5, -20, 5, 5]), SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'continuous_flooding')
    assert.equal(result.closedCount, 0)
  })
})
