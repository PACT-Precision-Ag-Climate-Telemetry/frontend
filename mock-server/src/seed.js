import { prisma } from './db.js'

async function main() {
  // NOTE(deviation from task-2-brief.md Step 4): the brief's create block omits `id`, but the
  // Better-Auth-generated User model has `id String @id` with no default (Better Auth normally
  // assigns ids itself via its own API, not via direct prisma.user.create()). Supplying an
  // explicit demo id here, consistent with the device-demo-0001 / userdevice-demo-0001 pattern.
  const user = await prisma.user.upsert({
    where: { email: 'somchai@example.com' },
    update: {},
    create: {
      id: 'user-demo-0001',
      email: 'somchai@example.com',
      name: 'สมชาย ใจดี',
      emailVerified: true,
    },
  })

  // Coordinates sit in real paddy in Sam Chuk, Suphanburi — the province every dropdown in
  // ScreenS1 and every rice variety in sheetData.js already assumes. They used to point at
  // Bangkok, so the dashboard's satellite map opened on expressways and rooftops: fine while the
  // map only placed a pin, wrong now that a farmer is asked to trace a field boundary on it.
  const device = await prisma.device.upsert({
    where: { id: 'device-demo-0001' },
    update: {},
    create: {
      id: 'device-demo-0001',
      modelName: 'ESP32-S3-SIM7670G-4G',
      version: '1.0.0',
      latitude: 14.7318,
      longitude: 100.0712,
      mcc: 520,
      mnc: 3,
      sensorOffsetCm: 15.0,
    },
  })

  await prisma.userDevice.upsert({
    where: { id: 'userdevice-demo-0001' },
    update: {},
    create: { id: 'userdevice-demo-0001', userId: user.id, deviceId: device.id },
  })

  // Second device, intentionally left with NO UserDevice link — a genuinely "unclaimed" device
  // for a fresh registrant to self-claim via POST /:plotId/confirm (see the devices.js visibility
  // fix + confirm auto-claim fix from task-19's cross-task follow-up). device-demo-0001's link to
  // user-demo-0001 above is left untouched since seeded telemetry/dashboard-testing data depends
  // on that pairing.
  const device2 = await prisma.device.upsert({
    where: { id: 'device-demo-0002' },
    update: {},
    create: {
      id: 'device-demo-0002',
      modelName: 'ESP32-S3-SIM7670G-4G',
      version: '1.0.0',
      latitude: 14.7310,
      longitude: 100.0740,
      mcc: 520,
      mnc: 3,
      sensorOffsetCm: 15.0,
    },
  })

  const now = Date.now()
  for (let i = 0; i < 20; i++) {
    await prisma.telemetry.create({
      data: {
        deviceId: device.id,
        carbonDioxideLevel: 400 + Math.random() * 30,
        methaneLevel: 1.5 + Math.random() * 2,
        waterLevel: 5 + Math.random() * 25, // raw distance, cm
        soilMoistureLevel: 55 + Math.random() * 20,
        batteryLevel: 80 - i * 0.5,
        batteryVoltage: 3.9,
        createdAt: new Date(now - (20 - i) * 3600_000),
      },
    })
  }

  await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: { id: 'admin-demo-0001', email: 'admin@example.com', name: 'แอดมิน ระบบ', emailVerified: true, role: 'admin' },
  })

  console.log('Seeded:', { userId: user.id, deviceId: device.id, unclaimedDeviceId: device2.id })
}

main().finally(() => prisma.$disconnect())
