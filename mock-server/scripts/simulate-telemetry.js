// Dev-only helper: writes Telemetry rows for one device. Two modes.
//
// LIVE MODE (default) — a fast, repeating drain/reflood pattern so the dashboard (which polls
// every 5s) visibly moves through AWD phases and water-management categories without waiting for
// a real device or real IPCC-timescale seasons.
//
// BACKFILL MODE (--days=N) — one reading per calendar day for the last N days, forming a steady
// drying run. Live mode cannot produce this: it stamps every row `new Date()`, and the dashboard
// keeps only the newest reading per calendar day, so any number of live ticks collapses to a
// single day's worth of history no matter how long it runs. Anything that needs several distinct
// days — a water-level trend, a slope fitted across days — is unreachable without backfilling.
//
// There is no POST telemetry endpoint (devices push nothing in this mock), so both modes write
// via Prisma directly, the same way src/seed.js does.
//
// The accumulated credit (totalCreditTco2e) does NOT grow just because the water-management
// category improves — computeSeasonEr (src/credit.js) scales baselineTco2e/projectTco2e by
// actualSeasonDays, which is real wall-clock days since Season.seedDate. So once the category
// hits its ceiling (multiple_drainage), the AWD pattern alone stops moving the number. To make
// the accumulated credit itself visibly climb, live mode also walks the target season's seedDate
// further into the past each tick — simulating days of the season passing quickly.
import { prisma } from '../src/db.js'
import { computeSeasonProject } from '../src/seasonCredit.js'

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')),
)
// Reject anything not on this list instead of ignoring it. An unrecognised flag used to fall
// through to the default silently — `--deviceId=` (rather than `--device=`) wrote a whole
// backfill onto the wrong device and reported success, which is the same failure mode as the
// `--reset` bug below: the option looked accepted and did nothing it was asked to do.
const KNOWN_ARGS = [
  'device', 'interval', 'daysPerTick', 'pattern', 'days', 'startCm', 'ratePerDay', 'reset', 'seasonDays',
]
const unknown = Object.keys(args).filter((a) => !KNOWN_ARGS.includes(a))
if (unknown.length > 0) {
  console.error(`ไม่รู้จักตัวเลือก: ${unknown.map((a) => `--${a}`).join(', ')}`)
  console.error(`ตัวเลือกที่ใช้ได้: ${KNOWN_ARGS.map((a) => `--${a}`).join(', ')}`)
  process.exit(1)
}

const deviceId = args.device ?? 'device-demo-0002'
const intervalMs = Number(args.interval ?? 2000)
const daysPerTick = Number(args.daysPerTick ?? 1)

// Backfill options. Either `days` (a straight ramp) or `pattern` (explicit level per day,
// oldest first) selects the mode; a ramp cannot express a shape with completed AWD cycles in it,
// which is what the credit figure needs, so `pattern` exists for demo data that has to satisfy
// the cycle classifier and the forecast at the same time.
const backfillPattern =
  args.pattern == null ? null : String(args.pattern).split(',').map((s) => Number(s.trim()))
const backfillDays = args.days == null ? null : Number(args.days)
const startCm = Number(args.startCm ?? -1)
const ratePerDay = Number(args.ratePerDay ?? 2)
// `--reset` carries no `=value`, so the parser above stores it as `{ reset: undefined }`. Test
// for the KEY, not the value: `args.reset != null` is false for a flag that was actually passed,
// which silently turned the whole option into a no-op.
const reset = 'reset' in args && args.reset !== 'false'
// Live mode walks seedDate a day further into the past on every tick, so a device that has been
// simulated for a while ends up with a season thousands of days long. The credit figure scales
// with that, so it inflates past anything a real rice season could produce. --seasonDays pins it
// back to a believable length, which keeps the whole demo setup to one repeatable command.
const seasonDays = args.seasonDays == null ? null : Number(args.seasonDays)

// One repeating block = 2 dry readings (opens a drainage cycle) + 2 flooded readings (closes
// it), expressed as target water_level_cm (sensor_offset_cm - waterLevel). See awdCycles.js:
// a cycle opens on 2 consecutive readings below awdTarget (-15) and closes on 2 consecutive
// readings >= soilSurface (0). First 2 ticks establish a flooded baseline so the debounce has
// a "prev" to compare against.
const LEVEL_PATTERN_CM = [5, 5, -16, -16, 5, 5, -16, -16, 5, 5, -16, -16, 5, 5]

// CH4 used to be `1.5 + Math.random() * 3` — a number with no relationship to the water level in
// the same row. On a dashboard for a product whose entire premise is that draining a paddy cuts
// methane, that produced charts showing methane at its highest on the day the field was driest,
// which is the opposite of what AWD does.
//
// So the gas readings follow the water now. This is illustrative, not calibrated: a real MHZ9041A
// reads ambient concentration and is far noisier than this, and standing rule 1 is untouched —
// ppm still reaches no credit calculation anywhere. It only stops the demo data from arguing
// against the thing it is demonstrating.
//
// wetness runs 0 at a well-drained -18cm to 1 at the surface and above. Methane rises with it
// (flooded soil is anaerobic); CO2 moves the other way, since drained soil respires aerobically —
// the trade AWD actually makes, and worth seeing rather than hiding.
const wetnessOf = (levelCm) => Math.max(0, Math.min(1, (levelCm + 18) / 24))

function telemetryFor(deviceId, levelCm, sensorOffsetCm, createdAt) {
  const wetness = wetnessOf(levelCm)
  return {
    deviceId,
    carbonDioxideLevel: 410 + 45 * (1 - wetness) + Math.random() * 20,
    methaneLevel: 1.8 + 3.7 * wetness + (Math.random() - 0.5) * 0.5,
    waterLevel: sensorOffsetCm - levelCm, // raw distance the sensor would report
    soilMoistureLevel: levelCm >= 0 ? 70 + Math.random() * 15 : 30 + Math.random() * 15,
    batteryLevel: 80,
    batteryVoltage: 3.9,
    createdAt,
  }
}

function backfillLevels() {
  if (backfillPattern) {
    if (backfillPattern.length < 1 || backfillPattern.some((n) => !Number.isFinite(n))) {
      console.error(`--pattern must be a comma-separated list of numbers, got "${args.pattern}"`)
      process.exit(1)
    }
    return backfillPattern
  }
  if (!Number.isFinite(backfillDays) || backfillDays < 1) {
    console.error(`--days must be a positive number, got "${args.days}"`)
    process.exit(1)
  }
  return Array.from({ length: backfillDays }, (_, i) => Number((startCm - ratePerDay * i).toFixed(1)))
}

async function backfill(device, sensorOffsetCm, plot, season) {
  const levels = backfillLevels()

  if (seasonDays != null) {
    if (!Number.isFinite(seasonDays) || seasonDays < 1) {
      console.error(`--seasonDays must be a positive number, got "${args.seasonDays}"`)
      process.exit(1)
    }
    if (!season) {
      console.warn(`--seasonDays ignored: ${deviceId}'s plot has no season.`)
    } else {
      const was = Math.round((Date.now() - season.seedDate.getTime()) / 86400000)
      const seedDate = new Date(Date.now() - seasonDays * 86400000)
      await prisma.season.update({ where: { id: season.id }, data: { seedDate } })
      console.log(`Season "${season.seasonName}": seedDate moved from ${was}d ago to ${seasonDays}d ago.`)
    }
  }

  if (reset) {
    const doomed = await prisma.telemetry.count({ where: { deviceId } })
    await prisma.telemetry.deleteMany({ where: { deviceId } })
    console.log(`--reset: deleted ${doomed} existing telemetry row(s) for ${deviceId}.`)
  }

  // Rows land at 23:00 UTC of each past day so they win the dashboard's newest-per-day pick
  // against anything already stored earlier that day; today's row is stamped now for the same
  // reason. Without --reset, an existing row later in a given day would otherwise shadow ours.
  const now = new Date()
  const written = []
  for (let back = levels.length - 1; back >= 0; back--) {
    const levelCm = levels[levels.length - 1 - back]
    let at
    if (back === 0) {
      at = now
    } else {
      at = new Date(now)
      at.setUTCDate(at.getUTCDate() - back)
      at.setUTCHours(23, 0, 0, 0)
    }
    await prisma.telemetry.create({ data: telemetryFor(deviceId, levelCm, sensorOffsetCm, at) })
    written.push({ date: at.toISOString().slice(0, 10), levelCm })
  }

  console.log(`Backfilled ${written.length} day(s) for ${deviceId} (sensorOffsetCm=${sensorOffsetCm}):`)
  for (const w of written) console.log(`  ${w.date}  water_level=${w.levelCm.toFixed(1)}cm`)

  // The dashboard fits its slope over the run of days on ONE side of the soil surface, so a run
  // that crosses 0 is split and only the newest part counts. Say which side these landed on.
  const below = written.filter((w) => w.levelCm < 0).length
  const above = written.length - below
  console.log(
    `\n${below} day(s) below the soil surface, ${above} above.` +
      (below > 0 && above > 0
        ? ' This run crosses the surface, so only the newest stretch counts as one phase — pass a --startCm/--ratePerDay pair that stays on one side if you want all of them.'
        : ' All on one side, so the whole run counts as a single phase.'),
  )
}

async function live(plot, season, sensorOffsetCm) {
  console.log(`Simulating telemetry for ${deviceId} (sensorOffsetCm=${sensorOffsetCm}), every ${intervalMs}ms, ageing the season by ${daysPerTick}d/tick. Ctrl+C to stop.`)
  console.log('Note: every row is stamped with the current time, so this only ever fills today. For several days of history, use --days=N.')

  let i = 0

  setInterval(async () => {
    const levelCm = LEVEL_PATTERN_CM[i % LEVEL_PATTERN_CM.length]

    await prisma.telemetry.create({ data: telemetryFor(deviceId, levelCm, sensorOffsetCm, new Date()) })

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

  if (backfillDays != null || backfillPattern != null) {
    await backfill(device, sensorOffsetCm, plot, season)
    await prisma.$disconnect()
    return
  }

  await live(plot, season, sensorOffsetCm)
}

main()
