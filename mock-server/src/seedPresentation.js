import { prisma } from './db.js'
import { pathToFileURL } from 'node:url'

export const PRESENTATION_EMAIL = 'fem@example.com'
const deviceId = 'presentation-fem-device-0001'
const userDeviceId = 'presentation-fem-user-device-0001'
const pendingPlotId = 'presentation-fem-plot-pending'
const activePlotId = 'presentation-fem-plot-active'
const seasonIds = ['presentation-fem-season-2026', 'presentation-fem-season-legacy']

const plotDetails = {
  plotName: 'แปลงนาของ fem@example.com',
  areaRai: 10,
  riceVariety: 'กข43',
  plantingMethod: 'transplant',
  waterSource: 'irr',
  strawManagement: 'plow_under',
  fertilizerType: 'organic',
  fertilizerAmountKgPerRai: 5,
  baselineWaterMgmt: 'continuous_flooding',
  baselinePreSeasonWater: 'no_flood_lt_180d_or_short',
  baselineOrganicMaterial: 'plow_under_lt_30d',
}

const telemetry = [
  [1785366000000, 17, 415.3719732284495, 2.133314933455317, 43.82893432598399],
  [1785452400000, 18.5, 419.2256131038869, 3.74165296736285, 31.10820471998811],
  [1785538800000, 20, 438.1698731933471, 1.724731792401724, 32.616308238224],
  [1785625200000, 21.5, 437.4358531887763, 3.875274708988267, 33.12646933125561],
  [1785711600000, 23, 400.1263427562933, 2.105296978433099, 37.03621261214639],
  [1785798000000, 24.5, 413.8619382844876, 4.035285689976906, 31.64958357362369],
  [1785849610402, 26, 408.3223073926569, 2.219295147945671, 35.19801785005372],
  [1790353373510, 10, 418.2199131723856, 5.444070553592995, 73.3517024266786],
  [1790353375522, 10, 417.3324270420303, 5.161181265056164, 81.72435523512513],
  [1790353377536, 31, 455.8157845131212, 2.016909919465982, 34.84824876765939],
  [1790353379536, 31, 457.7820403880674, 2.016577365781795, 32.76426168417832],
  [1790353381549, 10, 412.7565561735883, 5.46236921296042, 70.8788414166788],
  [1790353383578, 10, 417.4547456414006, 5.462727873315346, 83.75294819955894],
  [1790353385579, 31, 459.6375995333894, 1.991451412788113, 33.75991243430212],
  [1790353387583, 31, 451.4488745344325, 2.263855295426809, 43.52922887402924],
  [1790353389583, 10, 416.0893156818892, 5.411245642916795, 74.12703244171465],
  [1790353391590, 10, 427.274833042634, 5.454007431075506, 82.29456241022416],
]

export async function seedPresentationForUser(user) {
  if (user.email.toLowerCase() !== PRESENTATION_EMAIL) return false
  if (user.role === 'admin') {
    throw new Error(`Refusing to attach farmer presentation data to admin account ${user.email}.`)
  }

  const existingPlots = await prisma.plot.findMany({
    where: { OR: [{ id: { in: [pendingPlotId, activePlotId] } }, { deviceId }] },
    select: { id: true, farmerUserId: true, deviceId: true },
  })
  if (existingPlots.some((plot) => plot.farmerUserId !== user.id)) {
    throw new Error('Presentation plot IDs or device are already associated with another user; no data was changed.')
  }
  if (existingPlots.some((plot) => plot.id === activePlotId)) {
    console.log(`Presentation data already exists for ${user.email}.`)
    return false
  }
  if (existingPlots.length > 0) {
    throw new Error('A partial presentation import already exists; no data was changed.')
  }

  const existingUserDevice = await prisma.userDevice.findUnique({
    where: { id: userDeviceId },
    select: { userId: true, deviceId: true },
  })
  if (existingUserDevice && (existingUserDevice.userId !== user.id || existingUserDevice.deviceId !== deviceId)) {
    throw new Error('Presentation device-link ID is already in use; no data was changed.')
  }

  const existingDeviceLinks = await prisma.userDevice.findMany({
    where: { deviceId },
    select: { userId: true },
  })
  if (existingDeviceLinks.some((link) => link.userId !== user.id)) {
    throw new Error('Presentation device is already claimed by another user; no data was changed.')
  }
  const existingDevice = await prisma.device.findUnique({ where: { id: deviceId }, select: { id: true } })
  if (existingDevice && !existingPlots.some((plot) => plot.id === activePlotId)) {
    throw new Error('Presentation device ID is already in use; no data was changed.')
  }

  const operations = [
    prisma.device.create({
      data: {
        id: deviceId,
        modelName: 'ESP32-S3-SIM7670G-4G',
        version: '1.0.0',
        latitude: 13.7381,
        longitude: 100.5231,
        mcc: 520,
        mnc: 3,
        sensorOffsetCm: 15,
      },
    }),
    prisma.userDevice.create({
      data: { id: userDeviceId, userId: user.id, deviceId },
    }),
    prisma.plot.create({
      data: {
        id: pendingPlotId,
        farmerUserId: user.id,
        ...plotDetails,
        status: 'pending',
        deviceId: null,
      },
    }),
    prisma.plot.create({
      data: {
        id: activePlotId,
        farmerUserId: user.id,
        ...plotDetails,
        status: 'active',
        deviceId,
      },
    }),
    prisma.season.create({
      data: {
        id: seasonIds[0],
        plotId: activePlotId,
        seasonName: 'นาปี 2569 - fem@example.com',
        seedDate: new Date(1784984153933),
        status: 'active',
        currentAwdPhase: 'wetting',
        currentWaterLevelCm: 0,
        createdAt: new Date(1784984153933),
      },
    }),
    prisma.season.create({
      data: {
        id: seasonIds[1],
        plotId: activePlotId,
        seasonName: 'นาปี 2569 - fem@example.com',
        seedDate: new Date(1721048153955),
        status: 'active',
        currentAwdPhase: 'wetting',
        currentWaterLevelCm: 0,
        createdAt: new Date(1784984153955),
      },
    }),
    ...telemetry.map(([timestamp, waterLevel, carbonDioxideLevel, methaneLevel, soilMoistureLevel], index) => {
      const id = `presentation-fem-telemetry-${String(index + 1).padStart(2, '0')}`
      const data = {
        deviceId,
        waterLevel,
        carbonDioxideLevel,
        methaneLevel,
        soilMoistureLevel,
        batteryLevel: 80,
        batteryVoltage: 3.9,
        status: '[1]',
        createdAt: new Date(timestamp),
      }
      return prisma.telemetry.create({
        data: { id, ...data },
      })
    }),
  ]

  await prisma.$transaction(operations)
  console.log(`Imported presentation data for ${user.email}: 2 plots, 2 seasons, ${telemetry.length} telemetry readings.`)
  return true
}

async function main() {
  const email = process.argv[2]?.trim() || PRESENTATION_EMAIL
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    throw new Error(`No user found for ${email}. Register this email first, then rerun the import.`)
  }
  await seedPresentationForUser(user)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((error) => {
      console.error(error.message)
      process.exitCode = 1
    })
    .finally(() => prisma.$disconnect())
}