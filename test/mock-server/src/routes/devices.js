import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'

const router = Router()

function toDeviceJson(d) {
  return {
    id: d.id,
    modelName: d.modelName,
    version: d.version,
    latitude: d.latitude,
    longitude: d.longitude,
    mcc: d.mcc,
    mnc: d.mnc,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  }
}

router.get('/', requireSession, async (req, res) => {
  const links = await prisma.userDevice.findMany({
    where: { userId: req.userId },
    include: { device: true },
  })
  res.json({ data: links.map((l) => toDeviceJson(l.device)) })
})

router.get('/:deviceId/telemetry/latest', requireSession, async (req, res) => {
  const t = await prisma.telemetry.findFirst({
    where: { deviceId: req.params.deviceId },
    orderBy: { createdAt: 'desc' },
  })
  if (!t) return res.status(404).json({ message: 'ไม่มีข้อมูล telemetry' })
  res.json({ data: t })
})

router.get('/:deviceId/telemetry', requireSession, async (req, res) => {
  const limit = Number(req.query.limit) || 100
  const list = await prisma.telemetry.findMany({
    where: { deviceId: req.params.deviceId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
  res.json({ data: list })
})

export default router
