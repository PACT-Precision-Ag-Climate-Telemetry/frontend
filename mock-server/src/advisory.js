import { prisma } from './db.js'

// Exported so forecast.js can gate on the SAME window. Two modules reading the same telemetry
// must not disagree about whether it is fresh enough to act on.
export const STALE_HOURS = 6
const LOW_BATTERY_PCT = 15
const LOOKBACK_READINGS = 8

function fmt(n) {
  return Number(n.toFixed(1))
}

// Implements docs/update_enpoints_tor.md #1's 6-step decision table, checked top-to-bottom —
// first match wins. Debounces on the last 2 readings (same pattern as awdCycles.js's cycle
// open/close detection) so a single noisy reading can't flip the recommendation.
//
// reasonText says only what the card's action badge and the AWD card do NOT already say. It used
// to restate both — "ระดับน้ำใกล้ถึงเกณฑ์ AWD แล้ว (-13 ซม. ห่างจากเกณฑ์อีก 2 ซม.) เตรียมเปิด
// น้ำได้" printed the level and the gap that the AWD card shows directly alongside, then repeated
// the badge's own recommendation. Every number that left is still in variablesUsed, one tap away
// behind "ดูเหตุผล". Battery is the exception: that percentage appears nowhere else on the
// dashboard, so it stays in the line.
export async function computeAdvisory({ plot, device, thresholds }) {
  if (!device || !plot.deviceId) {
    return {
      action: 'check_data_or_device',
      reasonText: 'ยังไม่ได้ผูกอุปกรณ์ IoT กับแปลงนี้',
      variablesUsed: [],
      insufficientData: true,
    }
  }

  // Wider than the 2 readings the decision logic itself needs — step 4 below looks further back
  // to tell "just reflooded after a real AWD dry spell" apart from "always flooded".
  const recent = await prisma.telemetry.findMany({
    where: { deviceId: plot.deviceId },
    orderBy: { createdAt: 'desc' },
    take: LOOKBACK_READINGS,
  })

  const now = Date.now()
  const latest = recent[0] ?? null
  const hoursSinceLatest = latest ? (now - latest.createdAt.getTime()) / 3600_000 : Infinity
  const latestBattery = latest?.batteryLevel ?? null

  // Step 1: stale/missing data or low battery — never fall back to a numeric recommendation
  // when the input itself can't be trusted.
  if (!latest || hoursSinceLatest > STALE_HOURS) {
    return {
      action: 'check_data_or_device',
      reasonText: 'ไม่มีข้อมูลจากอุปกรณ์มานานกว่า 6 ชั่วโมง',
      variablesUsed: [],
      insufficientData: true,
    }
  }
  if (recent.length < 2) {
    return {
      action: 'check_data_or_device',
      reasonText: 'ข้อมูลระดับน้ำน้อยเกินไป',
      variablesUsed: [],
      insufficientData: true,
    }
  }
  if (latestBattery != null && latestBattery < LOW_BATTERY_PCT) {
    return {
      action: 'check_data_or_device',
      reasonText: `แบตเตอรี่อุปกรณ์ต่ำ (${fmt(latestBattery)}%)`,
      variablesUsed: [],
      insufficientData: true,
    }
  }

  const levels = recent.map((r) => device.sensorOffsetCm - r.waterLevel) // [newest, ..., oldest]
  const wl = levels[0]
  const prevWl = levels[1]

  // Step 2: over-flood risk takes priority over everything below it.
  if (wl > thresholds.floodMax) {
    return {
      action: 'watch_overflow',
      reasonText: 'สูงกว่าเกณฑ์ท่วมขัง',
      variablesUsed: [
        { label: 'ระดับน้ำปัจจุบัน', value: `${fmt(wl)} ซม.` },
        { label: 'เกณฑ์น้ำท่วมขัง', value: `${fmt(thresholds.floodMax)} ซม.` },
      ],
      insufficientData: false,
    }
  }

  // Step 3: 2 consecutive readings at/below the AWD target — debounced the same way
  // awdCycles.js opens a drainage cycle.
  if (wl <= thresholds.awdTarget && prevWl <= thresholds.awdTarget) {
    return {
      action: 'irrigate_now',
      reasonText: 'ถึงเกณฑ์ AWD แล้ว',
      variablesUsed: [
        { label: 'ระดับน้ำปัจจุบัน', value: `${fmt(wl)} ซม.` },
        { label: 'เกณฑ์ AWD', value: `${fmt(thresholds.awdTarget)} ซม.` },
      ],
      insufficientData: false,
    }
  }

  // Step 4: just reflooded past soil surface (2 consecutive readings, debounced) after recently
  // being at/below the AWD target — an AWD drainage cycle closing, right now. Detected directly
  // from telemetry, not the AwdCycle table: this codebase only ever persists AwdCycle rows at
  // harvest (seasonCredit.js's finalizeSeason), so that table is empty for the entire duration of
  // an in-progress season — the only time this advisory is useful. The lookback window (readings
  // 3-8) doubles as the "how long ago" cutoff instead of a wall-clock one: once the field has
  // been flooded long enough that no dry reading remains in the window, this naturally falls
  // through to step 6 instead of recommending "stop" indefinitely.
  if (wl >= thresholds.soilSurface && prevWl >= thresholds.soilSurface) {
    const recentlyWasDry = levels.slice(2).some((level) => level <= thresholds.awdTarget)
    if (recentlyWasDry) {
      return {
        action: 'should_stop',
        reasonText: 'น้ำกลับถึงผิวดินแล้ว',
        variablesUsed: [
          { label: 'ระดับน้ำปัจจุบัน', value: `${fmt(wl)} ซม.` },
          { label: 'ผิวดิน', value: `${fmt(thresholds.soilSurface)} ซม.` },
        ],
        insufficientData: false,
      }
    }
  }

  // Step 5: approaching the AWD target within the configured buffer.
  if (wl > thresholds.awdTarget && wl <= thresholds.awdTarget + thresholds.prepareBufferCm) {
    return {
      action: 'prepare',
      reasonText: 'ใกล้ถึงเกณฑ์ AWD แล้ว',
      variablesUsed: [
        { label: 'ระดับน้ำปัจจุบัน', value: `${fmt(wl)} ซม.` },
        { label: 'เกณฑ์ AWD', value: `${fmt(thresholds.awdTarget)} ซม.` },
        { label: 'ระยะห่างจากเกณฑ์', value: `${fmt(wl - thresholds.awdTarget)} ซม.` },
      ],
      insufficientData: false,
    }
  }

  // Step 6: comfortably within the normal wet zone.
  return {
    action: 'not_yet_needed',
    reasonText: 'ระดับน้ำปกติ',
    variablesUsed: [{ label: 'ระดับน้ำปัจจุบัน', value: `${fmt(wl)} ซม.` }],
    insufficientData: false,
  }
}
