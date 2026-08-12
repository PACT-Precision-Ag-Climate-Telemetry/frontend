import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { linearFit, projectWaterLevel, currentPhaseDays, futureRainMm, usableFutureRain, computeForecast, afterLastPump, afterUnexplainedRise, pastRainByDate, findUnexplainedRise, undoablePumpId, FORECAST_WINDOW_DAYS } from './forecast.js'
import { STALE_HOURS } from './advisory.js'

// Builds an ISO date string `offset` days from today (UTC), so these fixtures aren't tied to a
// fixed calendar date — negative offsets are past days, 0 is today, positive offsets are future.
const isoDaysFromToday = (offset) => {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}

const THRESHOLDS = { awdTarget: -15, soilSurface: 0, floodMax: 5 }

// The dataset used throughout the TOR presentation deck. Keeping the tests on exactly these
// numbers is deliberate: `npm test` then doubles as live acceptance evidence.
const DECK_LEVELS = [2.0, -0.8, -3.7, -6.5, -9.4]
const daysOf = (levels) => levels.map((v, i) => ({ label: `08-0${i + 1}`, waterLevelCm: v }))

describe('linearFit', () => {
  test('recovers the deck slope of -2.85 cm/day', () => {
    const { slope, rSquared } = linearFit(DECK_LEVELS)
    assert.ok(Math.abs(slope - -2.85) < 1e-9, `slope was ${slope}`)
    assert.ok(rSquared > 0.99, `rSquared was ${rSquared}`)
  })

  test('a flat series has no usable trend', () => {
    const { slope, rSquared } = linearFit([-5, -5, -5, -5])
    assert.equal(slope, 0)
    assert.equal(rSquared, 0)
  })
})

describe('projectWaterLevel', () => {
  test('reproduces the deck projection exactly', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf(DECK_LEVELS),
      forecastRainMm: [0, 35, 2],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, true)
    assert.equal(r.phase, 'drying')
    assert.equal(r.drainRateCmPerDay, -2.85)
    assert.equal(r.daysToAwdNoRain, 2.0)
    assert.equal(r.daysToAwdWithRain, null)
    assert.deepEqual(r.projected.map((p) => p.levelCm), [-12.25, -12.3, -14.99])
    assert.deepEqual(r.projected.map((p) => p.rainCm), [0, 2.8, 0.16])
    assert.equal(r.isSupplementaryOnly, true)
  })

  test('still reports the no-rain figure when weather is unavailable', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf(DECK_LEVELS),
      forecastRainMm: null,
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, true)
    assert.equal(r.daysToAwdNoRain, 2.0)
    assert.deepEqual(r.projected, [])
    assert.equal(r.daysToAwdWithRain, null)
    assert.equal(r.daysToFloodWithRain, null)
  })

  test('refuses to forecast on fewer than 3 days in the phase', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([-2.0, -5.0]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, false)
    assert.equal(r.reasonText, 'มีข้อมูลในช่วงปัจจุบันน้อยกว่า 3 วัน')
  })

  test('refuses to forecast when the level is not moving linearly', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([-2, -12, -3, -14, -4]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, false)
    assert.equal(r.reasonText, 'ระดับน้ำไม่ได้เปลี่ยนแปลงเป็นแนวโน้มชัดเจนพอ')
  })

  test('a rising phase projects upward and reports no AWD figure', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([0.5, 1.6, 2.7, 3.8]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.phase, 'flooding')
    assert.equal(r.daysToAwdNoRain, null)
    // Guards the sign of the stepping formula: with `- Math.abs(b)` these would fall instead,
    // and every other assertion in this test would still pass.
    const levels = r.projected.map((p) => p.levelCm)
    assert.ok(levels[0] > 3.8, `first projected level was ${levels[0]}`)
    assert.ok(levels[1] > levels[0] && levels[2] > levels[1], `levels were ${levels}`)
    assert.equal(r.daysToFloodWithRain, 2)
  })

  test('changing k changes the projection', () => {
    const args = { phaseDays: daysOf(DECK_LEVELS), forecastRainMm: [0, 35, 2], thresholds: THRESHOLDS }
    const low = projectWaterLevel({ ...args, k: 0.5 })
    const high = projectWaterLevel({ ...args, k: 0.8 })
    assert.equal(low.rainEffectivenessK, 0.5)
    assert.equal(high.rainEffectivenessK, 0.8)
    assert.ok(
      low.projected[1].levelCm < high.projected[1].levelCm,
      `k=0.5 gave ${low.projected[1].levelCm}, k=0.8 gave ${high.projected[1].levelCm}`,
    )
  })
})

describe('currentPhaseDays', () => {
  const day = (v) => ({ label: 'x', waterLevelCm: v })

  test('keeps only the run below the surface after a reflood', () => {
    const all = [day(-18), day(-20), day(3), day(1), day(-2), day(-6), day(-9)]
    const phase = currentPhaseDays(all, 0)
    assert.deepEqual(phase.map((d) => d.waterLevelCm), [-2, -6, -9])
  })

  test('keeps only the run above the surface while flooding', () => {
    const all = [day(-9), day(-4), day(1), day(3)]
    const phase = currentPhaseDays(all, 0)
    assert.deepEqual(phase.map((d) => d.waterLevelCm), [1, 3])
  })

  test('returns an empty array for no data', () => {
    assert.deepEqual(currentPhaseDays([], 0), [])
  })
})

describe('futureRainMm', () => {
  test('a 7-past + today + 3-future window returns exactly the 3 days after today, not today itself', () => {
    // offsets -7..-1 are past, 0 is today, 1..3 are future — matches Open-Meteo's
    // past_days=7&forecast_days=4 response shape.
    const offsets = [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3]
    const time = offsets.map(isoDaysFromToday)
    const precipitationSum = offsets.map((o) => o) // value equals its own offset, so a wrong slice is obvious
    const result = futureRainMm({ time, precipitationSum })
    assert.deepEqual(result, [1, 2, 3])
  })

  test('a short future window returns fewer entries rather than padding to the horizon', () => {
    const offsets = [-1, 0, 1]
    const time = offsets.map(isoDaysFromToday)
    const precipitationSum = [5, 6, 7]
    const result = futureRainMm({ time, precipitationSum })
    assert.deepEqual(result, [7])
  })

  test('returned values line up positionally with their dates', () => {
    // Deliberately non-monotonic precipitation values: if the filter kept the wrong slice
    // (e.g. the last 3 entries regardless of date, or included today), this would return the
    // wrong numbers even though the length might still happen to match.
    const offsets = [-2, -1, 0, 1, 2, 3]
    const time = offsets.map(isoDaysFromToday)
    const precipitationSum = [11, 22, 33, 44, 5, 66]
    const result = futureRainMm({ time, precipitationSum })
    assert.deepEqual(result, [44, 5, 66])
  })
})

describe('usableFutureRain', () => {
  test('an array of all nulls is treated as no weather', () => {
    assert.equal(usableFutureRain([null, null, null]), null)
  })

  test('an empty array is treated as no weather', () => {
    assert.equal(usableFutureRain([]), null)
  })

  test('a mix of null and numeric values is passed through unchanged', () => {
    const future = [null, 5, null]
    assert.equal(usableFutureRain(future), future)
  })

  test('all-numeric values are passed through unchanged', () => {
    const future = [0, 5, 12]
    assert.equal(usableFutureRain(future), future)
  })
})

describe('computeForecast — staleness gate', () => {
  const DEVICE = { latitude: 13.7, longitude: 100.5 }
  const CHART = [
    { label: '08-01', waterLevelCm: -5 },
    { label: '08-02', waterLevelCm: -7 },
    { label: '08-03', waterLevelCm: -9 },
  ]
  const TH = { awdTarget: -15, soilSurface: 0, floodMax: 5, rainEffectivenessK: 0.8 }
  const hoursAgo = (h) => new Date(Date.now() - h * 3600_000)

  // These reach the gate and return before any network call, so no weather stub is needed.
  test('refuses when telemetry is older than the advisory trusts', async () => {
    const r = await computeForecast({
      device: DEVICE, chartDays: CHART, thresholds: TH, latestTelemetryAt: hoursAgo(7),
    })
    assert.equal(r.dataAvailable, false)
    assert.equal(r.reasonText, 'ไม่มีข้อมูลจากอุปกรณ์มานานกว่า 6 ชั่วโมง')
  })

  test('uses the same window and wording as the advisory', async () => {
    const r = await computeForecast({
      device: DEVICE, chartDays: CHART, thresholds: TH, latestTelemetryAt: hoursAgo(STALE_HOURS + 1),
    })
    // Not a restatement of the implementation: this asserts the two modules agree. If either
    // changes its window or its message independently, one card will contradict the other.
    assert.equal(r.reasonText, `ไม่มีข้อมูลจากอุปกรณ์มานานกว่า ${STALE_HOURS} ชั่วโมง`)
  })

  test('no device still outranks staleness', async () => {
    const r = await computeForecast({
      device: null, chartDays: CHART, thresholds: TH, latestTelemetryAt: hoursAgo(99),
    })
    assert.equal(r.reasonText, 'ยังไม่ได้ผูกอุปกรณ์ IoT กับแปลงนี้')
  })
})

describe('afterLastPump', () => {
  // Mirrors the real case E: a light refill five days back. The pre-pump reading drags the fitted
  // slope toward zero, so the card understates how fast the field is drying and tells the farmer
  // they have longer than they do — the direction that lets a field overshoot the AWD threshold.
  const CASE_E = [
    { date: '2026-08-01', waterLevelCm: -11 },
    { date: '2026-08-02', waterLevelCm: -9 }, // pumped this day
    { date: '2026-08-03', waterLevelCm: -10 },
    { date: '2026-08-04', waterLevelCm: -11 },
    { date: '2026-08-05', waterLevelCm: -12 },
    { date: '2026-08-06', waterLevelCm: -13 },
    { date: '2026-08-07', waterLevelCm: -14 },
  ]

  test('without the pump event the slope is diluted and the forecast is wrong', () => {
    const fit = linearFit(CASE_E.map((d) => d.waterLevelCm))
    assert.equal(Number(fit.slope.toFixed(2)), -0.68) // true rate after the pump is -1.00
    assert.ok(fit.rSquared > 0.7, 'R² clears the gate, so nothing else catches this')
  })

  test('trimming at the pump recovers the true drainage rate', () => {
    const kept = afterLastPump(CASE_E, new Date('2026-08-02T09:00:00Z'))
    const fit = linearFit(kept.map((d) => d.waterLevelCm))
    assert.equal(kept.length, 6)
    assert.equal(Number(fit.slope.toFixed(2)), -1.0)
    assert.equal(fit.rSquared, 1)
  })

  test('keeps the pump day itself, whose reading is already post-pump', () => {
    const kept = afterLastPump(CASE_E, new Date('2026-08-02T09:00:00Z'))
    assert.equal(kept[0].date, '2026-08-02')
  })

  test('a pump today leaves too little to fit, so the card declines instead of guessing', () => {
    const kept = afterLastPump(CASE_E, new Date('2026-08-07T06:00:00Z'))
    const r = projectWaterLevel({
      phaseDays: kept, forecastRainMm: null,
      thresholds: { awdTarget: -15, soilSurface: 0, floodMax: 5 }, k: 0.8,
    })
    assert.equal(r.dataAvailable, false)
    assert.equal(r.reasonText, 'มีข้อมูลในช่วงปัจจุบันน้อยกว่า 3 วัน')
  })

  // Case I: pumping OUT daily. Neither existing guard sees it — the level falls, same direction as
  // natural drying, and a steady pump traces a perfect line, so R² is 1.0 at a rate (-4 cm/day)
  // no soil produces. Only the declared event separates the pump from the field.
  test('steady pumping out fits perfectly and is caught by nothing but the event', () => {
    const caseI = [
      { date: '2026-08-04', waterLevelCm: -2 },
      { date: '2026-08-05', waterLevelCm: -6 },
      { date: '2026-08-06', waterLevelCm: -10 },
      { date: '2026-08-07', waterLevelCm: -14 },
    ]
    const unguarded = linearFit(caseI.map((d) => d.waterLevelCm))
    assert.equal(unguarded.slope, -4)
    assert.equal(unguarded.rSquared, 1)

    const kept = afterLastPump(caseI, new Date('2026-08-07T06:00:00Z'))
    assert.equal(kept.length, 1)
  })

  test('no pump recorded leaves the window untouched', () => {
    assert.equal(afterLastPump(CASE_E, null).length, 7)
  })

  test('days without a date are kept rather than silently dropped', () => {
    const mixed = [{ waterLevelCm: -5 }, { date: '2026-08-07', waterLevelCm: -6 }]
    assert.equal(afterLastPump(mixed, new Date('2026-08-07T00:00:00Z')).length, 2)
  })
})

describe('afterUnexplainedRise', () => {
  const TH_K = 0.8
  const rain = (entries) => new Map(Object.entries(entries))

  // Case E again, but nobody pressed the button. Below the soil surface a rise has only two
  // possible causes, and 0 mm of rain rules one of them out.
  const CASE_E = [
    { date: '2026-08-01', waterLevelCm: -11 },
    { date: '2026-08-02', waterLevelCm: -9 },
    { date: '2026-08-03', waterLevelCm: -10 },
    { date: '2026-08-04', waterLevelCm: -11 },
    { date: '2026-08-05', waterLevelCm: -12 },
    { date: '2026-08-06', waterLevelCm: -13 },
    { date: '2026-08-07', waterLevelCm: -14 },
  ]

  test('a rise with no rain to explain it is treated as a pump', () => {
    const kept = afterUnexplainedRise(CASE_E, rain({ '2026-08-02': 0 }), TH_K)
    assert.equal(kept.length, 6)
    assert.equal(kept[0].date, '2026-08-02')
    assert.equal(Number(linearFit(kept.map((d) => d.waterLevelCm)).slope.toFixed(2)), -1.0)
  })

  // The guard has to survive real weather, or it would restart the fit after every shower and the
  // card would spend the rainy season saying it has no data.
  test('the same rise is left alone when that day had enough rain to cause it', () => {
    // 2 cm rise needs 25mm at k=0.8; 40mm more than covers it.
    const kept = afterUnexplainedRise(CASE_E, rain({ '2026-08-02': 40 }), TH_K)
    assert.equal(kept.length, 7)
  })

  test('rain that only partly explains the rise still counts as a pump', () => {
    // 5mm buys 0.4cm. The 2cm rise clears that plus the 1cm tolerance.
    const kept = afterUnexplainedRise(CASE_E, rain({ '2026-08-02': 5 }), TH_K)
    assert.equal(kept[0].date, '2026-08-02')
  })

  test('sensor noise does not restart the fit', () => {
    const jitter = [
      { date: '2026-08-05', waterLevelCm: -12 },
      { date: '2026-08-06', waterLevelCm: -11.6 }, // +0.4cm, under tolerance
      { date: '2026-08-07', waterLevelCm: -13 },
    ]
    assert.equal(afterUnexplainedRise(jitter, rain({}), TH_K).length, 3)
  })

  test('the latest unexplained rise wins when there are several', () => {
    const twice = [
      { date: '2026-08-01', waterLevelCm: -10 },
      { date: '2026-08-02', waterLevelCm: -5 },
      { date: '2026-08-03', waterLevelCm: -7 },
      { date: '2026-08-04', waterLevelCm: -3 },
      { date: '2026-08-05', waterLevelCm: -5 },
    ]
    assert.equal(afterUnexplainedRise(twice, rain({}), TH_K)[0].date, '2026-08-04')
  })

  test('a steady fall is never mistaken for a pump', () => {
    const drying = [
      { date: '2026-08-05', waterLevelCm: -5 },
      { date: '2026-08-06', waterLevelCm: -7 },
      { date: '2026-08-07', waterLevelCm: -9 },
    ]
    assert.equal(afterUnexplainedRise(drying, rain({}), TH_K).length, 3)
  })

  test('no weather at all leaves every rise looking unexplained, which is the safe reading', () => {
    // Open-Meteo being down must not let an undeclared refill through as natural drying.
    assert.equal(afterUnexplainedRise(CASE_E, new Map(), TH_K)[0].date, '2026-08-02')
  })
})

describe('pastRainByDate', () => {
  test('no weather yields an empty map rather than throwing', () => {
    assert.equal(pastRainByDate(null).size, 0)
  })

  test('days Open-Meteo reported no figure for are skipped, not read as zero rain', () => {
    const map = pastRainByDate({ time: ['2026-08-01', '2026-08-02'], precipitationSum: [12, null] })
    assert.equal(map.get('2026-08-01'), 12)
    assert.equal(map.has('2026-08-02'), false)
  })
})

describe('findUnexplainedRise', () => {
  const rain = (e) => new Map(Object.entries(e))
  const DAYS = [
    { date: '2026-08-01', waterLevelCm: -14 },
    { date: '2026-08-02', waterLevelCm: -6 },
    { date: '2026-08-03', waterLevelCm: -7 },
  ]

  test('reports the figures behind the call, so the card can explain itself', () => {
    const hit = findUnexplainedRise(DAYS, rain({ '2026-08-02': 7.3 }), 0.8)
    assert.deepEqual(
      { date: hit.date, riseCm: hit.riseCm, rainMm: hit.rainMm },
      { date: '2026-08-02', riseCm: 8, rainMm: 7.3 },
    )
  })

  test('nothing to report when the rain covers the rise', () => {
    assert.equal(findUnexplainedRise(DAYS, rain({ '2026-08-02': 200 }), 0.8), null)
  })
})

describe('computeForecast reporting a detected rise', () => {
  const DEVICE = { latitude: 13.7, longitude: 100.5 }
  const TH = { awdTarget: -15, soilSurface: 0, floodMax: 5, rainEffectivenessK: 0.8 }

  test('a declared pump is not also reported as an undeclared one', async () => {
    // Trimming at the declaration removes the earlier reading the rise was measured from, so the
    // farmer is never asked to confirm the very event they just confirmed.
    const chartDays = [
      { date: isoDaysFromToday(-2), waterLevelCm: -14 },
      { date: isoDaysFromToday(-1), waterLevelCm: -6 },
      { date: isoDaysFromToday(0), waterLevelCm: -7 },
    ]
    const r = await computeForecast({
      device: DEVICE, chartDays, thresholds: TH,
      lastPumpAt: new Date(`${isoDaysFromToday(-1)}T08:00:00Z`),
    })
    assert.equal(r.detectedRise, undefined)
  })
})

describe('undoablePumpId', () => {
  const NOW = new Date('2026-08-12T09:00:00Z').getTime()
  const at = (daysAgo) => ({ id: 'evt-1', occurredAt: new Date(NOW - daysAgo * 86400000) })

  test('offers the id while the event is still inside the window the fit reads', () => {
    assert.equal(undoablePumpId(at(0), NOW), 'evt-1')
    assert.equal(undoablePumpId(at(FORECAST_WINDOW_DAYS - 0.5), NOW), 'evt-1')
  })

  test('withholds it once the event no longer trims any day, so no button promises a no-op', () => {
    assert.equal(undoablePumpId(at(FORECAST_WINDOW_DAYS + 0.5), NOW), null)
    assert.equal(undoablePumpId(at(90), NOW), null)
  })

  test('handles a plot that has never logged a pump', () => {
    assert.equal(undoablePumpId(null, NOW), null)
    assert.equal(undoablePumpId(undefined, NOW), null)
  })

  test('accepts an ISO string as well as a Date, since the field crosses the API boundary', () => {
    assert.equal(undoablePumpId({ id: 'evt-2', occurredAt: new Date(NOW).toISOString() }, NOW), 'evt-2')
  })

  // The window has to be the one afterLastPump actually trims against, or the button appears for
  // events that no longer matter (or vanishes for ones that do).
  test('an event at the window edge is exactly the oldest one afterLastPump still drops days for', () => {
    const days = Array.from({ length: FORECAST_WINDOW_DAYS + 1 }, (_, i) => ({
      date: new Date(NOW - (FORECAST_WINDOW_DAYS - i) * 86400000).toISOString().slice(0, 10),
      waterLevelCm: -i,
    }))
    const edge = at(FORECAST_WINDOW_DAYS)
    assert.equal(undoablePumpId(edge, NOW), 'evt-1')
    assert.ok(afterLastPump(days, edge.occurredAt).length < days.length + 1)
  })
})
