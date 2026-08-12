import { getDailyWeather } from './weatherClient.js'
import { STALE_HOURS } from './advisory.js'

const HORIZON_DAYS = 3
const MIN_PHASE_DAYS = 3
const MIN_R_SQUARED = 0.7
const MM_PER_CM = 10

// Trimmed to the only clause that has to survive: Standing Rule 1 requires anything that is not
// the water-management category to stay visibly separated from the credit figure. "เป็นข้อมูล
// ประกอบการตัดสินใจ" was preamble — a farmer reading a forecast already knows it is a forecast.
const DISCLAIMER = 'ไม่ใช้คำนวณเครดิต'

const round1 = (n) => Number(n.toFixed(1))
const round2 = (n) => Number(n.toFixed(2))
const round3 = (n) => Number(n.toFixed(3))

// Least-squares fit of level against day index. Returns the slope in cm/day and the R² that
// the caller uses to decide whether extrapolating that slope is defensible at all.
export function linearFit(levels) {
  const n = levels.length
  if (n < 2) return { slope: 0, rSquared: 0 }

  const tMean = (n - 1) / 2
  const yMean = levels.reduce((sum, y) => sum + y, 0) / n

  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (i - tMean) * (levels[i] - yMean)
    den += (i - tMean) ** 2
  }
  if (den === 0) return { slope: 0, rSquared: 0 }
  const slope = num / den

  let ssRes = 0
  let ssTot = 0
  for (let i = 0; i < n; i++) {
    const fitted = yMean + slope * (i - tMean)
    ssRes += (levels[i] - fitted) ** 2
    ssTot += (levels[i] - yMean) ** 2
  }
  // A perfectly flat series has ssTot = 0 and no trend to speak of — report 0 rather than
  // dividing by zero and returning NaN, which would slip past a `< MIN_R_SQUARED` test.
  const rSquared = ssTot === 0 ? 0 : 1 - ssRes / ssTot

  return { slope, rSquared }
}

export function projectWaterLevel({ phaseDays, forecastRainMm, thresholds, k }) {
  if (phaseDays.length < MIN_PHASE_DAYS) {
    return { dataAvailable: false, reasonText: 'มีข้อมูลในช่วงปัจจุบันน้อยกว่า 3 วัน' }
  }

  const levels = phaseDays.map((d) => d.waterLevelCm)
  const fit = linearFit(levels)
  if (!(fit.rSquared >= MIN_R_SQUARED)) {
    return { dataAvailable: false, reasonText: 'ระดับน้ำไม่ได้เปลี่ยนแปลงเป็นแนวโน้มชัดเจนพอ' }
  }

  // Round the slope once, here, and use that rounded value everywhere below. The figure shown
  // to the farmer is then exactly the figure the arithmetic used, so anyone checking the
  // projection by hand from the dashboard gets the same answer we did.
  const b = round2(fit.slope)
  const current = levels[levels.length - 1]
  // `phase` here means the direction the level is moving (the sign of the slope), not whether
  // there is standing water above the soil surface. A field recovering from -12 -> -10 -> -8 is
  // still below the surface but slopes upward, so this reports "flooding" while the paddy is
  // still 8 cm below ground — that is intended, the forecast is about direction of travel.
  // currentPhaseDays (below) uses a different criterion — which side of soilSurface the run
  // sits on — to choose the regression window; the two are deliberately not the same test.
  const phase = b < 0 ? 'drying' : 'flooding'

  // Deliberately independent of the weather service — this is the figure that must survive
  // Open-Meteo being down (Global Constraint 3).
  const daysToAwdNoRain =
    phase === 'drying' ? Math.max(0, round1((current - thresholds.awdTarget) / Math.abs(b))) : null

  const projected = []
  let daysToAwdWithRain = null
  let daysToFloodWithRain = null

  if (forecastRainMm && forecastRainMm.length > 0) {
    let level = current
    for (let day = 1; day <= HORIZON_DAYS; day++) {
      const rainMm = forecastRainMm[day - 1] ?? 0
      const rainCm = round2((rainMm * k) / MM_PER_CM)
      // `+ b`, not `- Math.abs(b)`: b is negative while drying and positive while flooding,
      // so this one line covers both directions (Global Constraint 8).
      level = round2(level + rainCm + b)
      projected.push({ day, rainCm, levelCm: level })
      if (daysToAwdWithRain === null && level <= thresholds.awdTarget) daysToAwdWithRain = day
      if (daysToFloodWithRain === null && level > thresholds.floodMax) daysToFloodWithRain = day
    }
  }

  return {
    dataAvailable: true,
    horizonDays: HORIZON_DAYS,
    phase,
    drainRateCmPerDay: b,
    rSquared: round3(fit.rSquared),
    rainEffectivenessK: k,
    daysToAwdNoRain,
    daysToAwdWithRain,
    daysToFloodWithRain,
    projected,
    isSupplementaryOnly: true,
    disclaimer: DISCLAIMER,
  }
}

// The current phase is the run of days on the same side of the soil surface as the newest
// reading. Regressing across a reflood mixes a falling run with a rising one and yields a slope
// near zero while the field is in fact draining fast.
export function currentPhaseDays(chartDays, soilSurface) {
  if (chartDays.length === 0) return []
  const newestIsBelow = chartDays[chartDays.length - 1].waterLevelCm < soilSurface
  const out = []
  for (let i = chartDays.length - 1; i >= 0; i--) {
    if ((chartDays[i].waterLevelCm < soilSurface) !== newestIsBelow) break
    out.unshift(chartDays[i])
  }
  return out
}

// Drops every chart day before the farmer's most recent declared pump. The fitted slope is meant
// to describe percolation and evapotranspiration; a pump is a third input we have no sensor for,
// so any run spanning one measures the pump instead. Pumping OUT is the case that needs this
// most: it moves the level in the SAME direction as natural drying, so unlike a refill it cannot
// be caught by the soil-surface split or by R² — steady daily pumping fits a straight line
// perfectly (R² = 1.0) at a rate no soil could produce.
//
// The pump day's own reading is kept: chartDays carries the LAST reading of each day (see
// plots.js), so on the day of the pump that reading already reflects the post-pump level and is
// the correct first point of the new run.
//
// Days carry `date` (YYYY-MM-DD); ISO date strings compare correctly with >=. A day with no date
// is kept rather than silently dropped — losing readings is worse than a slightly stale window.
export function afterLastPump(chartDays, lastPumpAt) {
  if (!lastPumpAt) return chartDays
  const pumpDate = new Date(lastPumpAt).toISOString().slice(0, 10)
  return chartDays.filter((d) => d.date == null || d.date >= pumpDate)
}

// The dashboard builds its chart from one point per day over this many days, and afterLastPump
// only ever trims within it.
export const FORECAST_WINDOW_DAYS = 7

// Which pump event, if any, the UI should offer to undo. Lives beside afterLastPump because it
// answers a question about that function: is this event still trimming anything? Once it falls out
// of the window the fit no longer sees it, so taking it back would change nothing — and an undo
// button that changes nothing is worse than no button, because it implies the opposite.
export function undoablePumpId(lastPump, now = Date.now()) {
  if (!lastPump) return null
  const daysAgo = (now - new Date(lastPump.occurredAt).getTime()) / 86400000
  return daysAgo <= FORECAST_WINDOW_DAYS ? lastPump.id : null
}

// A rise this much larger than the day's rain can account for is read as irrigation. It only has
// to clear sensor noise and the error in converting rain to level, while sitting far below any
// real top-up, so the exact figure is not load-bearing.
const RISE_TOLERANCE_CM = 1.0

// Daily rainfall keyed by ISO date, so a rise can be checked against what fell that day.
export function pastRainByDate(weather) {
  const map = new Map()
  if (!weather) return map
  weather.time.forEach((isoDate, i) => {
    const mm = weather.precipitationSum[i]
    if (mm != null) map.set(isoDate, mm)
  })
  return map
}

// Catches the pump the farmer forgot to declare, without asking them for anything.
//
// This detects irrigation IN only, and that limit is deliberate. Water going in makes the level
// RISE, and a rise has only two possible causes — rain, which we already hold daily figures for,
// or a pump. Anything the rain cannot account for is therefore irrigation, and no invented
// physical constant is needed to say so.
//
// Pumping OUT is not detected here. It moves the level in the same direction as natural drying,
// so separating the two would need a ceiling on how fast a field can drain by itself. FAO's
// 15-19 mm/day covers STANDING water, where water lost equals level dropped; once the level is
// below the soil surface the water table falls faster per unit water lost, by a factor set by the
// soil's drainable porosity, which we have not measured for these fields. Picking a below-surface
// ceiling anyway would reject ordinary drying as if it were a pump. Declaring the event stays the
// only reliable signal for draining until real field data exists to calibrate against.
// Returns the most recent unexplained rise, with the figures behind the call, so the dashboard can
// tell the farmer WHY it threw data away rather than silently reporting a different number.
export function findUnexplainedRise(chartDays, rainByDate, k) {
  let found = null
  for (let i = 1; i < chartDays.length; i++) {
    const rise = chartDays[i].waterLevelCm - chartDays[i - 1].waterLevelCm
    if (rise <= 0) continue
    const rainMm = chartDays[i].date != null ? (rainByDate.get(chartDays[i].date) ?? 0) : 0
    const explainedCm = (rainMm * k) / MM_PER_CM
    if (rise > explainedCm + RISE_TOLERANCE_CM) {
      found = { index: i, date: chartDays[i].date ?? null, riseCm: round1(rise), rainMm: round1(rainMm) }
    }
  }
  return found
}

export function afterUnexplainedRise(chartDays, rainByDate, k) {
  const hit = findUnexplainedRise(chartDays, rainByDate, k)
  return hit ? chartDays.slice(hit.index) : chartDays
}

// Open-Meteo returns past_days=7 followed by forecast_days=4 in one flat array (one day more than
// the 3-day horizon below, because Open-Meteo's forecast_days counts today itself as day 1 — so
// getting 3 days strictly after today requires asking for 4). Future days are the ones dated
// after today; ISO date strings compare correctly with `>`.
export function futureRainMm(weather) {
  const today = new Date().toISOString().slice(0, 10)
  const out = []
  weather.time.forEach((isoDate, i) => {
    if (isoDate > today) out.push(weather.precipitationSum[i])
  })
  return out.slice(0, HORIZON_DAYS)
}

// An array with no usable values (e.g. `[null, null, null]` — Open-Meteo returned future dates
// with no precipitation figure for any of them) must be treated the same as no weather at all.
// Without this, `[null, null, null]` passes a plain `.length > 0` guard, projectWaterLevel's
// simulation then defaults every day's rain to 0, and the result gets presented as "including
// rain forecast" when no rain forecast was actually available.
export function usableFutureRain(future) {
  return future.some((v) => v != null) ? future : null
}

export async function computeForecast({ device, chartDays, thresholds, latestTelemetryAt, lastPumpAt }) {
  if (!device || device.latitude == null || device.longitude == null) {
    return { dataAvailable: false, reasonText: 'ยังไม่ได้ผูกอุปกรณ์ IoT กับแปลงนี้' }
  }

  // The advisory refuses to recommend anything once telemetry is more than STALE_HOURS old. A
  // projection built on the same readings cannot be more trustworthy than a statement about them,
  // so it stops at the same line — otherwise one card says the data is too old to act on while
  // the card beneath it confidently projects three days ahead from those very readings.
  // Deliberately identical wording, so both cards name one condition rather than two problems.
  // Checked only when a timestamp is supplied: with no telemetry at all there are no phase days
  // either, and the MIN_PHASE_DAYS gate below already covers that case.
  if (latestTelemetryAt) {
    const hoursSince = (Date.now() - new Date(latestTelemetryAt).getTime()) / 3600_000
    if (hoursSince > STALE_HOURS) {
      return { dataAvailable: false, reasonText: `ไม่มีข้อมูลจากอุปกรณ์มานานกว่า ${STALE_HOURS} ชั่วโมง` }
    }
  }

  const weather = await getDailyWeather({ latitude: device.latitude, longitude: device.longitude })
  // An empty future array — or one full of nulls, see usableFutureRain above — is treated the
  // same as no weather at all. Passing either through would run the simulation with every day's
  // rain defaulted to 0 and present the result as a rain-inclusive forecast, which would be a lie.
  const future = weather ? futureRainMm(weather) : []

  // Order matters. The declared pump is trimmed first because it is the farmer's own statement of
  // fact; the rain check then catches any refill they did not declare; the soil-surface split runs
  // last, since it walks back from the newest reading and would otherwise walk across either cut.
  // One k for both directions: the same fraction that turns forecast rain into a future rise is
  // what decides whether a rise already seen was rain or a pump. Two constants could drift apart.
  const k = thresholds.rainEffectivenessK
  const declared = afterLastPump(chartDays, lastPumpAt)
  const rainByDate = pastRainByDate(weather)
  // Searched on the already-declared-trimmed days, so a pump the farmer did declare cannot also
  // be reported as an undeclared one: trimming at it removes the earlier reading the rise was
  // measured from. A rise AFTER their declaration is a second pump and is still reported.
  const detectedRise = findUnexplainedRise(declared, rainByDate, k)
  const trimmed = afterUnexplainedRise(declared, rainByDate, k)

  const result = projectWaterLevel({
    phaseDays: currentPhaseDays(trimmed, thresholds.soilSurface),
    forecastRainMm: usableFutureRain(future),
    thresholds,
    k,
  })

  // Attached whether or not a forecast came out: the farmer most needs to know data was discarded
  // in the case where discarding it left too little to forecast from at all.
  return detectedRise
    ? { ...result, detectedRise: { date: detectedRise.date, riseCm: detectedRise.riseCm, rainMm: detectedRise.rainMm } }
    : result
}
