import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { computeCreditEstimate } from '../credit.js'

const router = Router()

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
  const plots = await prisma.plot.findMany({ where: { farmerUserId: req.userId } })
  res.json({
    data: plots.map((p) => ({
      id: p.id, plotName: p.plotName, areaRai: p.areaRai, riceVariety: p.riceVariety,
      status: p.status, deviceId: p.deviceId,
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
  const { deviceId, seasonName } = req.body
  const device = await prisma.device.findUnique({ where: { id: deviceId } })
  if (!device) return res.status(404).json({ message: 'ไม่พบอุปกรณ์' })

  const conflicting = await prisma.plot.findUnique({ where: { deviceId } })
  if (conflicting && conflicting.id !== req.params.plotId) {
    return res.status(400).json({ message: 'อุปกรณ์นี้ถูกผูกกับแปลงอื่นแล้ว' })
  }

  await prisma.plot.update({
    where: { id: req.params.plotId },
    data: { deviceId, status: 'active' },
  })
  const season = await prisma.season.create({
    data: { plotId: req.params.plotId, seasonName },
  })
  res.json({
    message: 'ยืนยันแปลงนาสำเร็จ',
    data: { plotId: req.params.plotId, seasonId: season.id, deviceId },
  })
})

export default router
