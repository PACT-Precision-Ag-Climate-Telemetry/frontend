import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { fetchLatestTelemetry, LiveTelemetryError } from '../liveTelemetryClient.js'

async function readLocalMockTelemetry(prismaClient, deviceId) {
  const latest = await prismaClient.telemetry.findFirst({
    where: { deviceId },
    orderBy: { createdAt: 'desc' },
  })
  const device = await prismaClient.device.findUnique({ where: { id: deviceId } })
  if (!latest || !device) throw new LiveTelemetryError('Live telemetry reading is unavailable', 502)

  return {
    deviceId,
    reading: {
      createdAt: latest.createdAt,
      waterDepth: latest.waterLevel * 10,
      waterOffset: (device.sensorOffsetCm ?? 15.0) * 10,
      temperature: null,
      humidity: null,
      pressure: null,
      methane: latest.methaneLevel,
      methaneRaw: latest.methaneRaw,
      carbonDioxide: latest.carbonDioxideLevel,
      soilMoisture: latest.soilMoistureLevel,
      soilMoistureRaw: latest.soilMoistureRaw,
      batteryPercentage: latest.batteryLevel,
      batteryVoltage: latest.batteryVoltage,
      status: latest.status,
      error: null,
    },
  }
}

export function createLiveTelemetryRouter({
  prismaClient = prisma,
  fetchLatest = fetchLatestTelemetry,
  sessionMiddleware = requireSession,
} = {}) {
  const router = Router()

  router.get('/:plotId/live-telemetry', sessionMiddleware, async (req, res, next) => {
    let deviceId = null
    try {
      const plot = await prismaClient.plot.findFirst({
        where: { id: req.params.plotId, farmerUserId: req.userId },
        select: { deviceId: true },
      })
      if (!plot?.deviceId) {
        return res.status(404).json({ message: 'ไม่พบข้อมูล telemetry ของแปลงนี้' })
      }

      deviceId = plot.deviceId
      const data = await fetchLatest({ deviceId })
      return res.json({ data })
    } catch (error) {
      if (error instanceof LiveTelemetryError && error.status === 503) {
        try {
          const data = await readLocalMockTelemetry(prismaClient, deviceId)
          return res.json({ data })
        } catch {
          // Fall through to the original sanitized upstream error.
        }
      }
      if (error instanceof LiveTelemetryError) {
        return res.status(error.status).json({ message: error.message })
      }
      return next(error)
    }
  })

  return router
}

export default createLiveTelemetryRouter()
