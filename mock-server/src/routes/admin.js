import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { getThresholds, updateThresholds } from '../thresholds.js'

const router = Router()

async function requireAdmin(req, res, next) {
  const user = await prisma.user.findUnique({ where: { id: req.userId } })
  if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin access required' })
  next()
}

router.get('/users', requireSession, requireAdmin, async (req, res) => {
  const users = await prisma.user.findMany({ where: { role: { not: 'admin' } } })
  res.json({
    data: users.map((u) => ({
      id: u.id, name: u.name, email: u.email, role: u.role, banned: u.banned, createdAt: u.createdAt,
    })),
  })
})

router.get('/devices', requireSession, requireAdmin, async (req, res) => {
  const devices = await prisma.device.findMany({
    include: {
      userDevices: { include: { user: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      plot: true,
    },
  })
  res.json({
    data: devices.map((d) => {
      const owner = d.userDevices[0]?.user
      return {
        id: d.id, modelName: d.modelName, version: d.version, latitude: d.latitude,
        longitude: d.longitude, mcc: d.mcc, mnc: d.mnc, createdAt: d.createdAt, updatedAt: d.updatedAt,
        ownerName: owner?.name ?? null, ownerEmail: owner?.email ?? null,
        plotId: d.plot?.id ?? null, plotName: d.plot?.plotName ?? null,
      }
    }),
  })
})

router.get('/telemetry', requireSession, requireAdmin, async (req, res) => {
  const skip = Number(req.query.skip) || 0
  const limit = Math.min(Number(req.query.limit) || 50, 500)
  const where = req.query.deviceId ? { deviceId: req.query.deviceId } : {}
  const list = await prisma.telemetry.findMany({
    where, orderBy: { createdAt: 'desc' }, skip, take: limit,
  })
  res.json({ data: list })
})

router.get('/thresholds', requireSession, requireAdmin, async (req, res) => {
  res.json({ data: await getThresholds() })
})

router.put('/thresholds', requireSession, requireAdmin, async (req, res) => {
  const { floodMax, soilSurface, awdTarget, criticalDry, prepareBufferCm, rainEffectivenessK } = req.body
  const patch = {}
  if (floodMax != null) patch.floodMax = Number(floodMax)
  if (soilSurface != null) patch.soilSurface = Number(soilSurface)
  if (awdTarget != null) patch.awdTarget = Number(awdTarget)
  if (criticalDry != null) patch.criticalDry = Number(criticalDry)
  if (prepareBufferCm != null) patch.prepareBufferCm = Number(prepareBufferCm)
  if (rainEffectivenessK != null) patch.rainEffectivenessK = Number(rainEffectivenessK)

  try {
    const data = await updateThresholds(patch)
    res.json({ message: 'บันทึกเกณฑ์สำเร็จ', data })
  } catch (e) {
    res.status(400).json({ message: e.message })
  }
})

export default router
