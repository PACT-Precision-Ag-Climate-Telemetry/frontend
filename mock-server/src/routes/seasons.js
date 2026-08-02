import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { finalizeSeason } from '../seasonCredit.js'

const router = Router()

router.get('/:seasonId/milestones', requireSession, async (req, res) => {
  const list = await prisma.milestone.findMany({
    where: { seasonId: req.params.seasonId },
    orderBy: { recordedDate: 'desc' },
  })
  res.json({ data: list })
})

router.post('/:seasonId/milestones/record', requireSession, async (req, res) => {
  const season = await prisma.season.findUnique({ where: { id: req.params.seasonId } })
  if (!season) return res.status(404).json({ message: 'ไม่พบข้อมูลฤดูกาล' })

  const plot = await prisma.plot.findUnique({ where: { id: season.plotId } })
  // Guard BEFORE any milestone creation or finalization: without this, any authenticated user
  // could record a `harvest` milestone against any other farmer's season ID, which permanently
  // freezes that farmer's credit and marks their season completed with no way to undo it. 404
  // (not 403) matches this project's existing pattern of not revealing other users' resources —
  // same message text as the season-not-found case above.
  if (!plot || plot.farmerUserId !== req.userId) return res.status(404).json({ message: 'ไม่พบข้อมูลฤดูกาล' })

  const latest = plot?.deviceId
    ? await prisma.telemetry.findFirst({ where: { deviceId: plot.deviceId }, orderBy: { createdAt: 'desc' } })
    : null
  const device = plot?.deviceId
    ? await prisma.device.findUnique({ where: { id: plot.deviceId } })
    : null
  const waterLevelCm = latest && device ? device.sensorOffsetCm - latest.waterLevel : null

  const milestone = await prisma.milestone.create({
    data: {
      seasonId: req.params.seasonId,
      milestoneType: req.body.milestoneType,
      recordedDate: req.body.recordedDate ? new Date(req.body.recordedDate) : new Date(),
      co2Ppm: latest?.carbonDioxideLevel ?? null,
      ch4Ppm: latest?.methaneLevel ?? null,
      soilMoisturePct: latest?.soilMoistureLevel ?? null,
      waterLevelCm,
    },
  })

  if (req.body.milestoneType === 'harvest' && plot) {
    await finalizeSeason(plot, season)
  }

  res.status(201).json({ data: milestone })
})

export default router
