import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'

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
  const devices = await prisma.device.findMany()
  res.json({
    data: devices.map((d) => ({
      id: d.id, modelName: d.modelName, version: d.version, latitude: d.latitude,
      longitude: d.longitude, mcc: d.mcc, mnc: d.mnc, createdAt: d.createdAt, updatedAt: d.updatedAt,
    })),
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

export default router
