// Dev-only helper: writes Telemetry rows for one device on a fast, repeating drain/reflood
// pattern so the dashboard (which polls every 5s) visibly moves through AWD phases and
// water-management categories without waiting for a real device or real IPCC-timescale seasons.
// There is no POST telemetry endpoint (devices push nothing in this mock), so this writes via
// Prisma directly, the same way src/seed.js does.
//
// The accumulated credit (totalCreditTco2e) does NOT grow just because the water-management
// category improves — computeSeasonEr (src/credit.js) scales baselineTco2e/projectTco2e by
// actualSeasonDays, which is real wall-clock days since Season.seedDate. So once the category
// hits its ceiling (multiple_drainage), the AWD pattern alone stops moving the number. To make
// the accumulated credit itself visibly climb, this script also walks the target season's
// seedDate further into the past each tick — simulating days of the season passing quickly.
import { prisma } from '../src/db.js'
import { computeSeasonProject } from '../src/seasonCredit.js'

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')),
)
const deviceId = args.device ?? 'device-demo-0002'
const intervalMs = Number(args.interval ?? 2000)
const daysPerTick = Number(args.daysPerTick ?? 1)

// One repeating block = 2 dry readings (opens a drainage cycle) + 2 flooded readings (closes
// it), expressed as target water_level_cm (sensor_offset_cm - waterLevel). See awdCycles.js:
// a cycle opens on 2 consecutive readings below awdTarget (-15) and closes on 2 consecutive
// readings >= soilSurface (0). First 2 ticks establish a flooded baseline so the debounce has
// a "prev" to compare against.
const LEVEL_PATTERN_CM = [5, 5, -16, -16, 5, 5, -16, -16, 5, 5, -16, -16, 5, 5]

async function main() {
  const device = await prisma.device.findUnique({ where: { id: deviceId } })
  if (!device) {
    console.error(`No device with id "${deviceId}" — seed the DB first (npm run seed) or pass --device=<id>`)
    process.exit(1)
  }
  const sensorOffsetCm = device.sensorOffsetCm ?? 15.0

  const plot = await prisma.plot.findFirst({ where: { deviceId } })
  const season = plot ? await prisma.season.findFirst({ where: { plotId: plot.id }, orderBy: { createdAt: 'desc' } }) : null
  if (!season) {
    console.warn(`No season found for ${deviceId}'s plot — telemetry will still be written, but the credit number has nothing to attach to.`)
  }

  console.log(`Simulating telemetry for ${deviceId} (sensorOffsetCm=${sensorOffsetCm}), every ${intervalMs}ms, ageing the season by ${daysPerTick}d/tick. Ctrl+C to stop.`)

  let i = 0

  setInterval(async () => {
    const levelCm = LEVEL_PATTERN_CM[i % LEVEL_PATTERN_CM.length]
    const waterLevel = sensorOffsetCm - levelCm // raw distance the sensor would report

    await prisma.telemetry.create({
      data: {
        deviceId,
        carbonDioxideLevel: 400 + Math.random() * 60,
        methaneLevel: 1.5 + Math.random() * 3,
        waterLevel,
        soilMoistureLevel: levelCm >= 0 ? 70 + Math.random() * 15 : 30 + Math.random() * 15,
        batteryLevel: 80,
        batteryVoltage: 3.9,
        createdAt: new Date(),
      },
    })

    const phase = levelCm <= -15 ? 'drying (AWD)' : levelCm >= 0 ? 'flooded' : 'draining'
    let creditLog = ''
    if (season && plot) {
      season.seedDate = new Date(season.seedDate.getTime() - daysPerTick * 86400000)
      await prisma.season.update({ where: { id: season.id }, data: { seedDate: season.seedDate } })
      const { category, er } = await computeSeasonProject(plot, season)
      creditLog = `  category=${category}  credit=${Math.max(0, er.totalCreditTco2e)}tCO2e`
    }
    console.log(`[tick ${i + 1}] water_level=${levelCm.toFixed(1)}cm  phase=${phase}${creditLog}`)
    i++
  }, intervalMs)
}

main()
