import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { computeSfo, computeCreditEstimate, SFW, SFP } from './credit.js'

describe('computeSfo', () => {
  test('returns 1 when organicMaterialKey is unrecognized', () => {
    assert.equal(computeSfo('not_a_real_key', 300), 1)
  })

  test("returns 1 when organicMaterialKey is 'none' (cfoa=0 short-circuit)", () => {
    assert.equal(computeSfo('none', 300), 1)
  })

  test('returns > 1 for farm_manure/green_manure/compost with roaKgPerRai > 0', () => {
    for (const key of ['farm_manure', 'green_manure', 'compost']) {
      const result = computeSfo(key, 300)
      assert.ok(result > 1, `expected computeSfo('${key}', 300) > 1, got ${result}`)
    }
  })

  test('returns exactly 1 when roaKgPerRai is 0 regardless of material', () => {
    for (const key of ['farm_manure', 'green_manure', 'compost', 'plow_under_lt_30d', 'plow_under_gt_30d']) {
      assert.equal(computeSfo(key, 0), 1, `expected computeSfo('${key}', 0) === 1`)
    }
  })
})

describe('computeCreditEstimate', () => {
  test('pins the full end-to-end value for a known input', () => {
    const result = computeCreditEstimate({
      areaRai: 5,
      waterMgmtKey: 'multiple_drainage',
      preSeasonWaterKey: 'flood_gt_30d',
      organicMaterialKey: 'farm_manure',
      roaKgPerRai: 300,
    })

    assert.equal(result.details.sfw, 0.55)
    assert.equal(result.details.sfp, 2.41)
    assert.equal(result.details.sfo, 1.22)
    assert.equal(result.estimatedTco2ePerSeason, 5.1)
    assert.equal(result.estimatedTco2ePerYear, 10.2)
    assert.equal(result.carbonCreditsPerSeason, 4.33)

    assert.equal(result.isRoughEstimate, true)
    assert.equal(typeof result.disclaimer, 'string')
    assert.ok(result.disclaimer.length > 0)
  })

  test('falls back to SFW.continuous_flooding for an unrecognized waterMgmtKey', () => {
    const result = computeCreditEstimate({
      areaRai: 5,
      waterMgmtKey: 'not_a_real_key',
      preSeasonWaterKey: 'flood_gt_30d',
      organicMaterialKey: 'none',
      roaKgPerRai: 0,
    })
    assert.equal(result.details.sfw, SFW.continuous_flooding)
  })

  test('falls back to SFP.no_flood_lt_180d_or_short for an unrecognized preSeasonWaterKey', () => {
    const result = computeCreditEstimate({
      areaRai: 5,
      waterMgmtKey: 'multiple_drainage',
      preSeasonWaterKey: 'not_a_real_key',
      organicMaterialKey: 'none',
      roaKgPerRai: 0,
    })
    assert.equal(result.details.sfp, SFP.no_flood_lt_180d_or_short)
  })
})
