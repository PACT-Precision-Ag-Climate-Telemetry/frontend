import { prisma } from './db.js'
import { classifySeason } from './awdCycles.js'
import { computeSeasonEr, DEFAULT_SEASON_DAYS } from './credit.js'
import { getThresholds } from './thresholds.js'

export function actualSeasonDaysSince(seedDate) {
  const ms = Date.now() - seedDate.getTime()
  return Math.max(1, Math.round(ms / 86400000))
}

// The best-case counterpart to computeSeasonProject: what this plot's season is worth if AWD runs
// for the whole of it. Same ER arithmetic, same baseline and same N2O deduction, with only the
// project water-management category swapped for the best achievable one — so the result is
// directly comparable to the live figure rather than being a differently-derived number that
// happens to sit next to it.
//
// Pure: takes no telemetry and touches no database, because it deliberately describes the season
// that could happen rather than the one that is happening. Returns 0 for a plot whose baseline is
// already multiple_drainage (no improvement left to project) and for any plot where the N2O
// deduction outweighs the CH4 saving — computeSeasonEr clamps at zero.
export function computeSeasonPotential(plot, season) {
  return computeSeasonEr({
    areaRai: plot.areaRai,
    baselineWaterMgmtKey: plot.baselineWaterMgmt,
    projectWaterMgmtKey: 'multiple_drainage',
    preSeasonWaterKey: plot.baselinePreSeasonWater,
    organicMaterialKey: plot.baselineOrganicMaterial,
    roaKgPerRai: plot.fertilizerAmountKgPerRai ?? 0,
    actualSeasonDays: DEFAULT_SEASON_DAYS,
    fertilizerNKgPerRai: season?.fertilizerNKgPerRai ?? 0,
  }).totalCreditTco2e
}

// Read-only: computes the season's category and ER from telemetry so far, without persisting
// anything. Used by the dashboard route to show a live-updating number before the season ends.
export async function computeSeasonProject(plot, season) {
  const device = plot.deviceId ? await prisma.device.findUnique({ where: { id: plot.deviceId } }) : null

  let category = 'continuous_flooding'
  let cycles = []
  if (device) {
    // Only the two columns classifySeason reads. The dashboard polls this every 5s and a full
    // season is ~5,800 rows at one reading per 30 min, where fetching all 12 columns cost 62ms
    // against 0.7ms of actual classification — almost all of it deserialising fields nobody looks
    // at. Narrowing the projection takes the query to 18ms without changing a single result.
    const telemetryRows = await prisma.telemetry.findMany({
      where: { deviceId: plot.deviceId, createdAt: { gte: season.seedDate } },
      orderBy: { createdAt: 'asc' },
      select: { waterLevel: true, createdAt: true },
    })
    const thresholds = await getThresholds()
    const result = classifySeason(telemetryRows, device.sensorOffsetCm, thresholds)
    category = result.category
    cycles = result.cycles
  }

  const er = computeSeasonEr({
    areaRai: plot.areaRai,
    baselineWaterMgmtKey: plot.baselineWaterMgmt,
    projectWaterMgmtKey: category,
    preSeasonWaterKey: plot.baselinePreSeasonWater,
    organicMaterialKey: plot.baselineOrganicMaterial,
    roaKgPerRai: plot.fertilizerAmountKgPerRai ?? 0,
    actualSeasonDays: actualSeasonDaysSince(season.seedDate),
    fertilizerNKgPerRai: season.fertilizerNKgPerRai ?? 0,
  })

  return { category, cycles, er }
}

// Computes the season's final ER once and freezes it. A no-op if already finalized, so recording
// the harvest milestone twice does not double-count AwdCycle rows or recompute the frozen value.
export async function finalizeSeason(plot, season) {
  if (season.finalizedAt) return season

  const { category, cycles, er } = await computeSeasonProject(plot, season)
  // Floor at 0 before persisting — same rationale as the dashboard route's clamp: a season that
  // finalizes with a negative raw ER (no offsetting AWD improvement yet) should freeze at 0, not
  // at a negative number that would then need clamping forever downstream wherever it's read.
  const clampedTotalCreditTco2e = Math.max(0, er.totalCreditTco2e)

  await prisma.$transaction([
    ...cycles.map((c, i) =>
      prisma.awdCycle.create({
        data: {
          plotId: plot.id,
          seasonId: season.id,
          cycleNumber: i + 1,
          phase: 'drying',
          startTime: c.startTime,
          endTime: c.endTime,
          minWaterLevelCm: c.minWaterLevelCm,
          maxWaterLevelCm: c.maxWaterLevelCm,
          waterManagementCategory: category,
          sfWApplied: er.details.projectSfw,
          status: 'completed',
        },
      }),
    ),
    prisma.season.update({
      where: { id: season.id },
      data: {
        finalCreditTco2e: clampedTotalCreditTco2e,
        finalizedAt: new Date(),
        status: 'completed',
      },
    }),
  ])

  return { ...season, finalCreditTco2e: clampedTotalCreditTco2e, finalizedAt: new Date(), status: 'completed' }
}
