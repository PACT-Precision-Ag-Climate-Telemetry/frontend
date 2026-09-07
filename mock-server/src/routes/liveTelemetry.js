import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { fetchLatestTelemetry, LiveTelemetryError } from '../liveTelemetryClient.js'

export function createLiveTelemetryRouter({
  prismaClient = prisma,
  fetchLatest = fetchLatestTelemetry,
  sessionMiddleware = requireSession,
} = {}) {
  const router = Router()

  router.get('/:plotId/live-telemetry', sessionMiddleware, async (req, res, next) => {
    try {
      const plot = await prismaClient.plot.findFirst({
        where: { id: req.params.plotId, farmerUserId: req.userId },
        select: { deviceId: true },
      })
      if (!plot?.deviceId) {
        return res.status(404).json({ message: 'ไม่พบข้อมูล telemetry ของแปลงนี้' })
      }

      const data = await fetchLatest({ deviceId: plot.deviceId })
      return res.json({ data })
    } catch (error) {
      if (error instanceof LiveTelemetryError) {
        return res.status(error.status).json({ message: error.message })
      }
      return next(error)
    }
  })

  return router
}

export default createLiveTelemetryRouter()
