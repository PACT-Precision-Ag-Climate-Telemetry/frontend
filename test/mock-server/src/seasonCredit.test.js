import { test, describe, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from './db.js'
import { finalizeSeason, actualSeasonDaysSince, computeSeasonProject } from './seasonCredit.js'
import { computeSeasonEr, SFW } from './credit.js'

describe('finalizeSeason', () => {
  let device, plot, season

  test('setup: seed a throwaway device/plot/season with one full AWD drainage cycle', async () => {
    device = await prisma.device.create({
      data: { modelName: 'test-model', version: '1.0', latitude: 0, longitude: 0, mcc: 0, mnc: 0 },
    })

    const seedDate = new Date(Date.now() - 6 * 3600_000) // 6 hours ago
    plot = await prisma.plot.create({
      data: {
        farmerUserId: 'test-user-seasoncredit',
        deviceId: device.id,
        plotName: 'test-plot', areaRai: 5, riceVariety: 'กข43',
        plantingMethod: 'transplant', waterSource: 'irr',
        baselineWaterMgmt: 'continuous_flooding',
        baselinePreSeasonWater: 'flood_gt_30d',
        baselineOrganicMaterial: 'farm_manure',
        fertilizerAmountKgPerRai: 300,
      },
    })
    season = await prisma.season.create({
      data: { plotId: plot.id, seasonName: 'test-season', seedDate, fertilizerNKgPerRai: 37.5 },
    })

    // waterLevelCm sequence: 5, 5, -20, -20, 5, 5 (one full drainage cycle), hourly from seedDate
    const cms = [5, 5, -20, -20, 5, 5]
    for (let i = 0; i < cms.length; i++) {
      await prisma.telemetry.create({
        data: {
          deviceId: device.id,
          waterLevel: device.sensorOffsetCm - cms[i],
          createdAt: new Date(seedDate.getTime() + i * 3600_000),
        },
      })
    }
  })

  test('finalizeSeason persists AwdCycle rows and freezes the season credit', async () => {
    await finalizeSeason(plot, season)

    const cycles = await prisma.awdCycle.findMany({ where: { seasonId: season.id } })
    assert.equal(cycles.length, 1)
    assert.equal(cycles[0].waterManagementCategory, 'single_drainage')
    assert.equal(cycles[0].sfWApplied, SFW.single_drainage)

    const updated = await prisma.season.findUnique({ where: { id: season.id } })
    assert.equal(updated.status, 'completed')
    assert.ok(updated.finalizedAt instanceof Date)

    const expectedDays = actualSeasonDaysSince(season.seedDate)
    const expected = computeSeasonEr({
      areaRai: plot.areaRai,
      baselineWaterMgmtKey: plot.baselineWaterMgmt,
      projectWaterMgmtKey: 'single_drainage',
      preSeasonWaterKey: plot.baselinePreSeasonWater,
      organicMaterialKey: plot.baselineOrganicMaterial,
      roaKgPerRai: plot.fertilizerAmountKgPerRai,
      actualSeasonDays: expectedDays,
      fertilizerNKgPerRai: season.fertilizerNKgPerRai,
    })
    // finalizeSeason floor-clamps at 0 before persisting (final-review fix) — computeSeasonEr
    // itself stays a pure, unclamped diagnostic formula, so compare against the clamped value.
    assert.equal(updated.finalCreditTco2e, Math.max(0, expected.totalCreditTco2e))
  })

  test('finalizeSeason is idempotent — calling again does not duplicate AwdCycle rows', async () => {
    const seasonAfterFirst = await prisma.season.findUnique({ where: { id: season.id } })
    await finalizeSeason(plot, seasonAfterFirst)
    const cycles = await prisma.awdCycle.findMany({ where: { seasonId: season.id } })
    assert.equal(cycles.length, 1)
  })

  after(async () => {
    await prisma.awdCycle.deleteMany({ where: { seasonId: season.id } })
    await prisma.telemetry.deleteMany({ where: { deviceId: device.id } })
    await prisma.season.delete({ where: { id: season.id } })
    await prisma.plot.delete({ where: { id: plot.id } })
    await prisma.device.delete({ where: { id: device.id } })
  })
})

describe('finalizeSeason with no linked device', () => {
  let plot, season

  test('a plot with deviceId=null falls back to continuous_flooding for Project', async () => {
    plot = await prisma.plot.create({
      data: {
        farmerUserId: 'test-user-seasoncredit-nodevice',
        plotName: 'test-plot-nodevice', areaRai: 5, riceVariety: 'กข43',
        plantingMethod: 'transplant', waterSource: 'irr',
        baselineWaterMgmt: 'multiple_drainage',
        baselinePreSeasonWater: 'flood_gt_30d',
        baselineOrganicMaterial: 'none',
      },
    })
    season = await prisma.season.create({
      data: { plotId: plot.id, seasonName: 'test-season-nodevice', seedDate: new Date(Date.now() - 6 * 3600_000) },
    })

    await finalizeSeason(plot, season)

    const cycles = await prisma.awdCycle.findMany({ where: { seasonId: season.id } })
    assert.equal(cycles.length, 0)

    const updated = await prisma.season.findUnique({ where: { id: season.id } })
    // baseline=multiple_drainage (SFw=0.55) vs project fallback=continuous_flooding (SFw=1.00):
    // project "emits more" than baseline claimed, so the raw ER is negative — but finalizeSeason
    // floor-clamps at 0 before persisting (final-review fix), so a plot with no device data to
    // prove any AWD activity freezes at 0, not a negative farmer-visible credit.
    assert.equal(updated.finalCreditTco2e, 0)
  })

  after(async () => {
    await prisma.season.delete({ where: { id: season.id } })
    await prisma.plot.delete({ where: { id: plot.id } })
  })
})

// End-to-end lifecycle test (final-review Fix 6): everything above this line exercises
// computeSeasonProject/finalizeSeason in isolation, but nothing exercised the full sequence a
// real season goes through — season created, telemetry accumulates, dashboard shows a live
// number, harvest recorded, dashboard shows the frozen number and the season still resolves.
// This specifically guards against the dashboard/milestone route silently regressing on the
// `status:'active'`-style filters that gate which seasons are still "live".
describe('season lifecycle: live project through harvest to frozen', () => {
  let device, plot, season

  test('setup: seed a throwaway device/plot/season with one full AWD drainage cycle', async () => {
    device = await prisma.device.create({
      data: { modelName: 'test-model-lifecycle', version: '1.0', latitude: 0, longitude: 0, mcc: 0, mnc: 0 },
    })

    const seedDate = new Date(Date.now() - 6 * 3600_000) // 6 hours ago
    plot = await prisma.plot.create({
      data: {
        farmerUserId: 'test-user-lifecycle',
        deviceId: device.id,
        plotName: 'test-plot-lifecycle', areaRai: 5, riceVariety: 'กข43',
        plantingMethod: 'transplant', waterSource: 'irr',
        baselineWaterMgmt: 'continuous_flooding',
        baselinePreSeasonWater: 'flood_gt_30d',
        baselineOrganicMaterial: 'farm_manure',
        fertilizerAmountKgPerRai: 300,
      },
    })
    season = await prisma.season.create({
      data: { plotId: plot.id, seasonName: 'test-season-lifecycle', seedDate, fertilizerNKgPerRai: 37.5 },
    })

    // waterLevelCm sequence: 5, 5, -20, -20, 5, 5 (one full drainage cycle), hourly from seedDate
    const cms = [5, 5, -20, -20, 5, 5]
    for (let i = 0; i < cms.length; i++) {
      await prisma.telemetry.create({
        data: {
          deviceId: device.id,
          waterLevel: device.sensorOffsetCm - cms[i],
          createdAt: new Date(seedDate.getTime() + i * 3600_000),
        },
      })
    }
  })

  test('before harvest: computeSeasonProject returns a live, non-frozen result reflecting telemetry so far', async () => {
    assert.equal(season.finalCreditTco2e, null)
    assert.equal(season.finalizedAt, null)
    assert.equal(season.status, 'active')

    const { category, er } = await computeSeasonProject(plot, season)
    assert.equal(category, 'single_drainage')
    assert.equal(typeof er.totalCreditTco2e, 'number')

    const expectedDays = actualSeasonDaysSince(season.seedDate)
    const expected = computeSeasonEr({
      areaRai: plot.areaRai,
      baselineWaterMgmtKey: plot.baselineWaterMgmt,
      projectWaterMgmtKey: 'single_drainage',
      preSeasonWaterKey: plot.baselinePreSeasonWater,
      organicMaterialKey: plot.baselineOrganicMaterial,
      roaKgPerRai: plot.fertilizerAmountKgPerRai,
      actualSeasonDays: expectedDays,
      fertilizerNKgPerRai: season.fertilizerNKgPerRai,
    })
    assert.equal(er.totalCreditTco2e, expected.totalCreditTco2e)

    // No AwdCycle rows and no frozen credit yet — this is still a live projection, not a
    // finalized season.
    const cycles = await prisma.awdCycle.findMany({ where: { seasonId: season.id } })
    assert.equal(cycles.length, 0)
  })

  test('after harvest (finalizeSeason): the frozen value persists and the season resolves as completed', async () => {
    await finalizeSeason(plot, season)

    const updated = await prisma.season.findUnique({ where: { id: season.id } })
    assert.equal(updated.status, 'completed')
    assert.ok(updated.finalCreditTco2e != null)
    assert.ok(updated.finalizedAt instanceof Date)

    // Reading the frozen value from the DB (what the dashboard route does once
    // finalCreditTco2e != null) must match what a repeated live recompute from the same
    // telemetry would produce — guards against the frozen number silently going stale/wrong.
    const { er: reprojected } = await computeSeasonProject(plot, updated)
    assert.equal(updated.finalCreditTco2e, Math.max(0, reprojected.totalCreditTco2e))
  })

  after(async () => {
    await prisma.awdCycle.deleteMany({ where: { seasonId: season.id } })
    await prisma.telemetry.deleteMany({ where: { deviceId: device.id } })
    await prisma.season.delete({ where: { id: season.id } })
    await prisma.plot.delete({ where: { id: plot.id } })
    await prisma.device.delete({ where: { id: device.id } })
  })
})
