import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { computeSfo, computeCreditEstimate, computeN2oTco2e, computeSeasonEr, SFW, SFP, CF, EC_B, GWP_CH4, UD } from './credit.js'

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
    assert.equal(result.carbonCreditsPerSeason, 3.86) // 5.098 x CF 0.89 x (1 - UD)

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

describe('computeN2oTco2e', () => {
  test('returns 0 when fertilizerNKgPerRai is 0 or undefined', () => {
    assert.equal(computeN2oTco2e(0, 5), 0)
    assert.equal(computeN2oTco2e(undefined, 5), 0)
  })

  test('computes the expected value for a known input', () => {
    assert.equal(Number(computeN2oTco2e(37.5, 5).toFixed(2)), 0.11)
  })
})

describe('computeSeasonEr', () => {
  test('pins the full end-to-end value for a known input', () => {
    const result = computeSeasonEr({
      areaRai: 5,
      baselineWaterMgmtKey: 'continuous_flooding',
      projectWaterMgmtKey: 'multiple_drainage',
      preSeasonWaterKey: 'flood_gt_30d',
      organicMaterialKey: 'farm_manure',
      roaKgPerRai: 300,
      actualSeasonDays: 100,
      fertilizerNKgPerRai: 37.5,
    })
    assert.equal(result.details.baselineSfw, 1.00)
    assert.equal(result.details.projectSfw, 0.55)
    assert.equal(result.details.sfp, 2.41)
    assert.equal(result.details.sfo, 1.22)
    assert.equal(result.baselineTco2e, 6.88) // 7.725 physical x CF 0.89
    assert.equal(result.projectTco2e, 4.25)
    assert.equal(result.n2oTco2e, 0.11)
    assert.equal(result.totalCreditTco2e, 2.14) // was 2.86 before CF was applied
  })

  test('falls back to SFW.continuous_flooding for unrecognized category keys, giving zero credit when baseline equals project', () => {
    const result = computeSeasonEr({
      areaRai: 5,
      baselineWaterMgmtKey: 'not_a_real_key',
      projectWaterMgmtKey: 'not_a_real_key',
      preSeasonWaterKey: 'flood_gt_30d',
      organicMaterialKey: 'none',
      actualSeasonDays: 100,
    })
    assert.equal(result.details.baselineSfw, SFW.continuous_flooding)
    assert.equal(result.details.projectSfw, SFW.continuous_flooding)
    // Not an arithmetic coincidence any more. With CF the baseline sits 11% BELOW an unimproved
    // project, so the raw difference is negative and the clamp is what produces the zero.
    assert.ok(result.baselineTco2e < result.projectTco2e)
    assert.equal(result.totalCreditTco2e, 0)
  })
})

describe('CF (Conservativeness Factor)', () => {
  const BASE = {
    areaRai: 5,
    preSeasonWaterKey: 'no_flood_lt_180d_or_short',
    organicMaterialKey: 'none',
    actualSeasonDays: 100,
  }

  test('is the value the methodology fixes, not a tunable', () => {
    // T-VER-P-METH-13-08 p.25, from UNFCCC/FCCC/SBSTA/2015/L.13 Table 1.
    assert.equal(CF, 0.89)
  })

  // The asymmetry IS the mechanism. p.13 applies CF to baseline soil CH4; p.20's project-side
  // equation has no equivalent term. A future edit that "tidies" this by applying it to both
  // would cancel it out and silently restore the over-crediting it exists to prevent.
  test('scales the baseline and leaves the project alone', () => {
    const r = computeSeasonEr({ ...BASE, baselineWaterMgmtKey: 'continuous_flooding', projectWaterMgmtKey: 'multiple_drainage' })
    const physicalBaseline = (EC_B * SFW.continuous_flooding * 5 * 100 * GWP_CH4) / 1000
    const physicalProject = (EC_B * SFW.multiple_drainage * 5 * 100 * GWP_CH4) / 1000
    assert.equal(r.baselineTco2e, Number((physicalBaseline * CF).toFixed(2)))
    assert.equal(r.projectTco2e, Number(physicalProject.toFixed(2)))
  })

  test('a project must beat business-as-usual by more than 11% to earn anything', () => {
    // single_drainage 0.71 -> 0.71 x 0.89 = 0.632, still above multiple_drainage's 0.55, so this
    // one earns; an unimproved project cannot, which is the point of the factor.
    const improved = computeSeasonEr({ ...BASE, baselineWaterMgmtKey: 'single_drainage', projectWaterMgmtKey: 'multiple_drainage' })
    const unimproved = computeSeasonEr({ ...BASE, baselineWaterMgmtKey: 'single_drainage', projectWaterMgmtKey: 'single_drainage' })
    assert.ok(improved.totalCreditTco2e > 0)
    assert.equal(unimproved.totalCreditTco2e, 0)
  })

  test('the rough estimate discounts the credit but not the emission figures', () => {
    // CF is a crediting adjustment; folding it into a number labelled "estimated emissions" would
    // understate the physical estimate by 11%.
    const r = computeCreditEstimate({ areaRai: 5, waterMgmtKey: 'continuous_flooding', preSeasonWaterKey: 'no_flood_lt_180d_or_short', organicMaterialKey: 'none' })
    assert.equal(r.carbonCreditsPerSeason, Number((r.estimatedTco2ePerSeason * CF * (1 - UD)).toFixed(2)))
  })
})
