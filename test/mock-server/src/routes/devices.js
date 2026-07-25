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
  // Return devices linked to this user, plus devices with no UserDevice link to anyone yet
  // (unclaimed) — so a freshly-registered user has something to pick from and self-claim via
  // POST /:plotId/confirm. See task-19 cross-task fix (Task 2/Task 3 gap found during Task 19).
  const myLinks = await prisma.userDevice.findMany({
    where: { userId: req.userId },
    include: { device: true },
  })
  const myDeviceIds = new Set(myLinks.map((l) => l.deviceId))
  const allDevices = await prisma.device.findMany({ include: { userDevices: true } })
  const visible = allDevices.filter((d) => myDeviceIds.has(d.id) || d.userDevices.length === 0)
  res.json({ data: visible.map(toDeviceJson) })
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
