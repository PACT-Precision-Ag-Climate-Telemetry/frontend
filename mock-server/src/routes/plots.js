import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { computeCreditEstimate, DEFAULT_SEASON_DAYS, EC_B, SFW } from '../credit.js'
import { computeSeasonProject, computeSeasonPotential } from '../seasonCredit.js'
import { getThresholds } from '../thresholds.js'
import { computeAdvisory } from '../advisory.js'
import { computeClimateAnalysis } from '../climate.js'
import { computeForecast, undoablePumpId } from '../forecast.js'
import { validateBoundary, compareArea, pointInPolygon } from '../boundary.js'
import { buildSupplementaryGasCharts } from '../telemetryCharts.js'

const router = Router()

// Scoped by owner as well as id. The read routes in this file look plots up by id alone, which is
// a gap worth closing across all of them in one pass — but a route that WRITES to another farmer's
// evidence record should not be added to the pile while that is outstanding.
async function findOwnPlot(req) {
  const plot = await prisma.plot.findUnique({ where: { id: req.params.plotId } })
  if (!plot || plot.farmerUserId !== req.userId) return null
  return plot
}

// The sensor should sit in the field it reports on. Null rather than false when the device has no
// coordinates to check — "we looked and it is outside" and "there was nothing to look at" lead to
// different messages, and collapsing them would have the UI accuse a farmer of a bad drawing when
// the real problem is an unlocated device.
function sensorInsideBoundary(geoJson, device) {
  if (!device || device.latitude == null || device.longitude == null) return null
  return pointInPolygon([device.longitude, device.latitude], geoJson.coordinates[0])
}

// Everything the UI needs about a saved outline, or null when nothing has been drawn.
//
// maxDeviationPct is repeated here rather than read from awd.thresholdsCm: that object now carries
// this percentage too, but its name promises centimetres, and a caller reaching into it for a
// percentage would be relying on a lie the field name tells.
function boundaryPayload(plot, device, thresholds) {
  if (!plot.boundaryGeoJson || plot.boundaryAreaRai == null) return null

  const geoJson = JSON.parse(plot.boundaryGeoJson)
  const { deviationPct, exceeds } = compareArea(
    plot.areaRai, plot.boundaryAreaRai, thresholds.boundaryDeviationPct,
  )

  return {
    geoJson,
    areaRai: Number(plot.boundaryAreaRai.toFixed(2)),
    declaredAreaRai: plot.areaRai,
    deviationPct: deviationPct == null ? null : Number(deviationPct.toFixed(1)),
    exceedsThreshold: exceeds,
    maxDeviationPct: thresholds.boundaryDeviationPct,
    sensorInside: sensorInsideBoundary(geoJson, device),
    updatedAt: plot.boundaryUpdatedAt,
  }
}

router.post('/', requireSession, async (req, res) => {
  const b = req.body
  const plot = await prisma.plot.create({
    data: {
      farmerUserId: req.userId,
      plotName: b.plotName,
      areaRai: b.areaRai,
      riceVariety: b.riceVariety,
      plantingMethod: b.plantingMethod,
      waterSource: b.waterSource,
      strawManagement: b.strawManagement ?? null,
      fertilizerType: b.fertilizerType ?? null,
      fertilizerAmountKgPerRai: b.fertilizerAmountKgPerRai ?? null,
      baselineWaterMgmt: b.baselineWaterMgmt,
      baselinePreSeasonWater: b.baselinePreSeasonWater,
      baselineOrganicMaterial: b.baselineOrganicMaterial,
    },
  })
  res.status(201).json({
    data: {
      id: plot.id,
      farmerUserId: plot.farmerUserId,
      deviceId: plot.deviceId,
      plotName: plot.plotName,
      areaRai: plot.areaRai,
      riceVariety: plot.riceVariety,
      status: plot.status,
      createdAt: plot.createdAt,
    },
  })
})

router.get('/', requireSession, async (req, res) => {
  const plots = await prisma.plot.findMany({
    where: { farmerUserId: req.userId },
    include: { device: true },
  })
  const thresholds = await getThresholds()
  res.json({
    data: plots.map((p) => ({
      id: p.id, plotName: p.plotName, areaRai: p.areaRai, riceVariety: p.riceVariety,
      status: p.status, deviceId: p.deviceId,
      // แปลงของฉัน hosts the boundary editor, which needs somewhere to open the map and whatever
      // is already drawn on it. Both ride along here — this list is already loaded on that screen,
      // and the alternative is a second round trip per plot for two numbers and a polygon.
      device: p.device ? { latitude: p.device.latitude, longitude: p.device.longitude } : null,
      boundary: boundaryPayload(p, p.device, thresholds),
    })),
  })
})

router.get('/:plotId/credit-estimate', requireSession, async (req, res) => {
  const plot = await prisma.plot.findUnique({ where: { id: req.params.plotId } })
  if (!plot) return res.status(404).json({ message: 'ไม่พบข้อมูลแปลงนา' })
  const estimate = computeCreditEstimate({
    areaRai: plot.areaRai,
    waterMgmtKey: plot.baselineWaterMgmt,
    preSeasonWaterKey: plot.baselinePreSeasonWater,
    organicMaterialKey: plot.baselineOrganicMaterial,
    roaKgPerRai: plot.fertilizerAmountKgPerRai ?? 0,
  })
  res.json({ data: { plotId: plot.id, areaRai: plot.areaRai, ...estimate } })
})

router.post('/:plotId/confirm', requireSession, async (req, res) => {
  const { deviceId, seasonName, fertilizerNKgPerRai } = req.body
  const device = await prisma.device.findUnique({ where: { id: deviceId } })
  if (!device) return res.status(404).json({ message: 'ไม่พบอุปกรณ์' })

  const conflicting = await prisma.plot.findUnique({ where: { deviceId } })
  if (conflicting && conflicting.id !== req.params.plotId) {
    return res.status(400).json({ message: 'อุปกรณ์นี้ถูกผูกกับแปลงอื่นแล้ว' })
  }

  // fertilizerNKgPerRai is raw, user-controlled input from the request body. Unvalidated, a
  // negative value inflates the computed credit (N2O deduction goes negative, so it *adds* to
  // ER instead of subtracting), and a non-numeric value would 500 downstream in the credit
  // formula instead of failing cleanly. 200 kg/rai is a generous upper bound for realistic
  // Thai rice fertilizer application rates — anything above that is bad input, not a real farm.
  const fertN = Number(fertilizerNKgPerRai)
  const safeFertilizerNKgPerRai = Number.isFinite(fertN) && fertN >= 0 && fertN <= 200 ? fertN : null

  // Self-claim + plot bind + season create run inside a single transaction, guarded by the
  // DB-level unique constraints (UserDevice(userId, deviceId), Plot.deviceId), not just the
  // app-level `conflicting` check above (which is a plain check-then-act and can race). If two
  // requests race past that check for the same currently-unclaimed device, the loser's
  // plot.update throws P2002 (Plot.deviceId unique constraint) and the whole transaction —
  // including its UserDevice self-claim — rolls back, so no orphaned/incorrect claim survives
  // for the loser. See task-19 cross-task fix (concurrency hardening round).
  let season
  try {
    season = await prisma.$transaction(async (tx) => {
      // Self-claim: if this device has never been linked to this user via UserDevice, create the
      // link now. Otherwise a freshly-registered user could never pass GET /v1/user/devices'
      // ownership check on subsequent calls, and no other route ever creates this link for new
      // users (seed.js only links the pre-seeded demo user/device pair).
      const existingLink = await tx.userDevice.findFirst({ where: { userId: req.userId, deviceId } })
      if (!existingLink) {
        await tx.userDevice.create({ data: { userId: req.userId, deviceId } })
      }

      await tx.plot.update({
        where: { id: req.params.plotId },
        data: { deviceId, status: 'active' },
      })

      // A confirm retry (e.g. the frontend re-submits after confirmPlot() succeeds but the
      // follow-up getCreditEstimate() call fails, returning the user to the form) must not
      // create a second Season row for this plot. Season now owns seedDate/
      // fertilizerNKgPerRai/the frozen credit, and the dashboard picks the most recent season
      // by createdAt — a duplicate would silently reset the whole credit calculation and
      // orphan the first season's telemetry window. Reuse the existing non-finalized season
      // instead (updating it with this request's latest input) rather than creating a new one.
      const existingSeason = await tx.season.findFirst({
        where: { plotId: req.params.plotId, finalizedAt: null },
        orderBy: { createdAt: 'desc' },
      })
      if (existingSeason) {
        return tx.season.update({
          where: { id: existingSeason.id },
          data: { seasonName, fertilizerNKgPerRai: safeFertilizerNKgPerRai },
        })
      }

      return tx.season.create({
        data: { plotId: req.params.plotId, seasonName, fertilizerNKgPerRai: safeFertilizerNKgPerRai },
      })
    })
  } catch (e) {
    if (e.code === 'P2002') {
      return res.status(400).json({ message: 'อุปกรณ์นี้เพิ่งถูกผูกกับผู้ใช้อื่นไปแล้ว' })
    }
    throw e
  }

  res.json({
    message: 'ยืนยันแปลงนาสำเร็จ',
    data: { plotId: req.params.plotId, seasonId: season.id, deviceId },
  })
})

router.get('/:plotId/dashboard', requireSession, async (req, res) => {
  const plot = await prisma.plot.findUnique({ where: { id: req.params.plotId } })
  if (!plot) return res.status(404).json({ message: 'ไม่พบข้อมูลแปลงนา' })

  const season = await prisma.season.findFirst({
    where: { plotId: plot.id },
    orderBy: { createdAt: 'desc' },
  })

  let totalCreditTco2e = 0
  if (season) {
    if (season.finalCreditTco2e != null) {
      totalCreditTco2e = season.finalCreditTco2e
    } else {
      const { er } = await computeSeasonProject(plot, season)
      totalCreditTco2e = er.totalCreditTco2e
    }
  }
  // Floor at 0 for farmer display only — computeSeasonEr stays a pure, unclamped diagnostic
  // formula. Before a season's first AWD drainage cycle closes, the N2O penalty is subtracted
  // with no offsetting Project improvement yet, so the raw ER is routinely negative; showing
  // that to a farmer as "-0.1 tCO2e" is misleading. Clamping here also means the live number
  // can only grow from 0 as AWD categories improve during the season, never regress.
  totalCreditTco2e = Math.max(0, totalCreditTco2e)

  // What a full season of AWD is worth on this plot. The live figure above starts every season at
  // 0 and stays there until the first drainage cycle closes, so for the first weeks the largest
  // thing on the farmer's screen reads "this earns nothing" with no way to tell whether that is
  // normal. It is a target, not an entitlement, and the UI has to label it as one.
  const potentialCreditTco2e = computeSeasonPotential(plot, season)

  let latest = null
  if (plot.deviceId) {
    latest = await prisma.telemetry.findFirst({
      where: { deviceId: plot.deviceId },
      orderBy: { createdAt: 'desc' },
    })
  }
  const device = plot.deviceId ? await prisma.device.findUnique({ where: { id: plot.deviceId } }) : null
  const thresholds = await getThresholds()

  const waterLevelCm = latest && device ? device.sensorOffsetCm - latest.waterLevel : 0
  const phase = waterLevelCm <= thresholds.awdTarget ? 'drying' : 'wetting'
  const statusColor = waterLevelCm <= thresholds.awdTarget ? 'green'
    : waterLevelCm <= thresholds.soilSurface ? 'yellow' : 'orange'
  // Two words, not five. This renders as a pill directly above a scale that names เกณฑ์ AWD and
  // beside a "อีก N ซม." readout, so "รอถึงเกณฑ์ AWD" was restating what the farmer was already
  // looking at. "โซน AWD" is also the name the scale's rightmost band uses, so the pill and the
  // band now agree word for word.
  const statusLabel = phase === 'drying' ? 'โซน AWD' : 'กำลังแห้ง'
  const advisory = await computeAdvisory({ plot, device, thresholds })

  // "7 วัน" means one point per calendar day, not the 7 most recent raw readings — with
  // frequent telemetry (e.g. the dev simulator, or a real device reporting every few minutes)
  // the last 7 rows can all land on the same day, making every chart label identical. Pull a
  // wider window and keep only the latest reading per distinct day, then take the most recent 7.
  const recentRows = await prisma.telemetry.findMany({
    where: plot.deviceId ? { deviceId: plot.deviceId } : { id: '__none__' },
    orderBy: { createdAt: 'desc' },
    take: 500,
  })
  const latestPerDay = new Map()
  for (const r of recentRows) {
    const dayKey = r.createdAt.toISOString().slice(0, 10)
    if (!latestPerDay.has(dayKey)) latestPerDay.set(dayKey, r) // rows are desc, so first-seen = latest that day
  }
  const chartRows = Array.from(latestPerDay.values()).slice(0, 7)
  const waterLevelCmFor = (r) => (device ? Number((device.sensorOffsetCm - r.waterLevel).toFixed(1)) : 0)

  const toChart = (rows, pick) =>
    [...rows].reverse().map((r) => ({ label: r.createdAt.toISOString().slice(5, 10), value: pick(r) }))
  const supplementaryGasCharts = buildSupplementaryGasCharts(chartRows)

  const chartDays = [...chartRows].reverse().map((r) => ({
    label: r.createdAt.toISOString().slice(5, 10),
    // Full ISO date as well as the MM-DD label: afterLastPump compares against a pump timestamp,
    // and MM-DD alone would mis-order across a year boundary.
    date: r.createdAt.toISOString().slice(0, 10),
    waterLevelCm: waterLevelCmFor(r),
    soilMoisturePct: r.soilMoistureLevel ?? null,
  }))

  const lastPump = await prisma.pumpEvent.findFirst({
    where: { plotId: plot.id },
    orderBy: { occurredAt: 'desc' },
  })

  const climate = await computeClimateAnalysis({ device, chartDays })
  const forecast = await computeForecast({
    device, chartDays, thresholds,
    latestTelemetryAt: latest?.createdAt,
    lastPumpAt: lastPump?.occurredAt,
  })

  res.json({
    data: {
      plotId: plot.id,
      plotName: plot.plotName,
      areaRai: plot.areaRai,
      riceVariety: plot.riceVariety,
      seasonId: season?.id ?? null,
      seasonName: season?.seasonName ?? null,
      totalCreditTco2e,
      potentialCreditTco2e,
      potentialSeasonDays: DEFAULT_SEASON_DAYS,
      creditCalculationBasis: 'awd_water_category',
      creditIsInternalApproximation: true,
      // The two facts a farmer must not lose: this is an estimate, and it is not the number that
      // goes to TGO. "ภายในจากข้อมูล AWD ที่ตรวจพบจริง" was provenance the card cannot act on —
      // it belongs in the methodology documents, which is where it already is.
      creditDisclaimer: 'ค่าประมาณ · ยังไม่ใช่ตัวเลขที่ยื่น TGO',
      awd: {
        currentPhase: phase,
        waterLevelCm: Number(waterLevelCm.toFixed(1)),
        sensorOffsetCm: device?.sensorOffsetCm ?? 15.0,
        waterLevelDataQuality: latest ? 'confirmed' : 'unconfirmed',
        distanceToAwdThresholdCm: Number((waterLevelCm - thresholds.awdTarget).toFixed(1)),
        statusLabel,
        statusColor,
        thresholdsCm: thresholds,
      },
      advisory,
      climate,
      forecast,
      // Null until the farmer draws one. Kept beside areaRai above rather than folded into it —
      // the credit figures on this same payload are computed from areaRai and nothing else.
      boundary: boundaryPayload(plot, device, thresholds),
      pump: {
        lastPumpAt: lastPump?.occurredAt ?? null,
        // Compared on the device's own calendar day, matching how chartDays buckets readings.
        loggedToday: lastPump ? lastPump.occurredAt.toISOString().slice(0, 10) === new Date().toISOString().slice(0, 10) : false,
        // The id the UI offers to undo, present only while undoing would still change something.
        // Outside the chart window the event no longer trims any day the fit uses, so there is
        // nothing left to take back and offering it would imply otherwise. Deliberately not a
        // countdown: an undo that expires while the farmer walks back from the field is an undo
        // for the wrong person.
        undoablePumpId: undoablePumpId(lastPump),
      },
      gas: {
        co2Ppm: latest?.carbonDioxideLevel ?? null,
        ch4Ppm: latest?.methaneLevel ?? null,
        isSupplementaryOnly: true,
        disclaimer: 'ข้อมูลตรวจวัดเสริมเพื่อติดตามผล ไม่ใช่ค่าที่ใช้คำนวณคาร์บอนเครดิตอย่างเป็นทางการ',
      },
      soil: { moisturePct: latest?.soilMoistureLevel ?? null, status: 'normal' },
      chartWater7d: toChart(chartRows, waterLevelCmFor),
      ...supplementaryGasCharts,
      alerts: [],
      lastUpdated: latest?.createdAt ?? new Date().toISOString(),
    },
  })
})

// The farmer declares an irrigation event. Deliberately takes no water-level or volume argument:
// all the forecast needs is WHEN the field stopped drying on its own, and asking a farmer standing
// in a paddy for a number they would have to estimate buys nothing and invites a wrong one.
router.post('/:plotId/pump-events', requireSession, async (req, res) => {
  const plot = await prisma.plot.findUnique({ where: { id: req.params.plotId } })
  if (!plot) return res.status(404).json({ message: 'ไม่พบข้อมูลแปลงนา' })

  // `occurredAt` is optional and exists so the farmer can confirm a rise the system already
  // detected, which happened on an earlier date. Bounded on both sides: a future date would sit
  // ahead of every reading and silently blank the forecast, and anything older than the chart
  // window cannot affect the fit, so accepting it would only record an unverifiable claim.
  let occurredAt
  if (req.body?.occurredAt != null) {
    occurredAt = new Date(req.body.occurredAt)
    const daysAgo = (Date.now() - occurredAt.getTime()) / 86400000
    if (Number.isNaN(occurredAt.getTime()) || daysAgo < 0 || daysAgo > 30) {
      return res.status(400).json({ message: 'วันที่สูบน้ำไม่ถูกต้อง ต้องเป็นวันที่ภายใน 30 วันที่ผ่านมา' })
    }
  }

  const event = await prisma.pumpEvent.create({
    data: { plotId: plot.id, ...(occurredAt ? { occurredAt } : {}) },
  })
  res.status(201).json({ data: { id: event.id, occurredAt: event.occurredAt } })
})

// Undo. A mis-tap on the log button is not a cosmetic mistake: computeForecast drops every chart
// day before the pump, so a phantom event leaves fewer than MIN_PHASE_DAYS and the forecast goes
// dark for three days with no way back. The button existed for months with no delete beside it.
//
// Scoped by plotId as well as id so an event id from another plot cannot be deleted through this
// plot's URL, and returns 404 rather than 204 when the pair does not match — a silent success on
// a non-existent event would let the UI report an undo that never happened.
router.delete('/:plotId/pump-events/:eventId', requireSession, async (req, res) => {
  const { count } = await prisma.pumpEvent.deleteMany({
    where: { id: req.params.eventId, plotId: req.params.plotId },
  })
  if (count === 0) return res.status(404).json({ message: 'ไม่พบรายการสูบน้ำนี้' })
  res.status(204).end()
})

// The farmer's own outline of the field. Two things this deliberately does NOT do: it does not
// touch plot.areaRai, and it does not accept an area from the client. The area is recomputed here
// from the submitted geometry every time, because it is the figure a verifier will read as
// evidence — a client-supplied number would be a claim wearing a measurement's clothes.
router.put('/:plotId/boundary', requireSession, async (req, res) => {
  const plot = await findOwnPlot(req)
  if (!plot) return res.status(404).json({ message: 'ไม่พบข้อมูลแปลงนา' })

  const result = validateBoundary(req.body?.geoJson)
  if (!result.ok) return res.status(400).json({ message: result.error })

  const updated = await prisma.plot.update({
    where: { id: plot.id },
    data: {
      boundaryGeoJson: JSON.stringify(req.body.geoJson),
      boundaryAreaRai: result.areaRai,
      boundaryUpdatedAt: new Date(),
    },
  })

  const device = plot.deviceId ? await prisma.device.findUnique({ where: { id: plot.deviceId } }) : null
  const thresholds = await getThresholds()
  res.json({ data: boundaryPayload(updated, device, thresholds) })
})

// Clearing is not the same as redrawing — redrawing is another PUT. This exists so a farmer who
// realises the outline is wrong can take it back rather than leave a shape they don't stand behind
// sitting in the record as evidence.
router.delete('/:plotId/boundary', requireSession, async (req, res) => {
  const plot = await findOwnPlot(req)
  if (!plot) return res.status(404).json({ message: 'ไม่พบข้อมูลแปลงนา' })

  await prisma.plot.update({
    where: { id: plot.id },
    data: { boundaryGeoJson: null, boundaryAreaRai: null, boundaryUpdatedAt: null },
  })
  res.status(204).end()
})

router.get('/:plotId/awd-cycles', requireSession, async (req, res) => {
  const cycles = await prisma.awdCycle.findMany({ where: { plotId: req.params.plotId } })
  res.json({
    data: cycles.map((c) => ({
      id: c.id, cycleNumber: c.cycleNumber, phase: c.phase, startTime: c.startTime,
      endTime: c.endTime, waterManagementCategory: c.waterManagementCategory,
      sfWApplied: c.sfWApplied, status: c.status, dataQualityCoveragePct: null,
    })),
  })
})

export default router
