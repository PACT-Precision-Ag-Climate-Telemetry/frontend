import { getDailyWeather } from './weatherClient.js'

const RISE_THRESHOLD_CM = 2.0
const SOIL_RISE_THRESHOLD_PCT = 5.0
const HEAVY_RAIN_MM = 10.0
const DRY_RAIN_MM = 1.0
// Source and exclusion, nothing else. Both facts are load-bearing — the source because this data
// did not come from the farmer's own device, the exclusion because Standing Rule 1 requires it —
// but "ใช้เพื่อการวิเคราะห์แนวโน้มเท่านั้น" restated the exclusion a second time.
const DISCLAIMER = 'Open-Meteo · ไม่ใช้คำนวณเครดิต'

function fmt(n) {
  return Number(n.toFixed(1))
}

export function mergeAndAnalyzeClimate(chartDays, dailyWeather) {
  if (!dailyWeather) {
    return { dataAvailable: false }
  }

  const rainByDate = new Map()
  const tempByDate = new Map()
  dailyWeather.time.forEach((isoDate, i) => {
    const mmdd = isoDate.slice(5, 10)
    rainByDate.set(mmdd, dailyWeather.precipitationSum[i])
    tempByDate.set(mmdd, dailyWeather.temperatureMean[i])
  })

  const chart7d = chartDays.map((day) => {
    const rain = rainByDate.has(day.label) ? rainByDate.get(day.label) : null
    return { label: day.label, waterLevelCm: day.waterLevelCm, rainMm: rain, soilMoisturePct: day.soilMoisturePct ?? null }
  })

  const validDays = chartDays.filter((day) => {
    const rain = rainByDate.get(day.label)
    const temp = tempByDate.get(day.label)
    return rain != null && temp != null
  })

  if (validDays.length < 2) {
    return { chart7d, insight: null, isSupplementaryOnly: true, disclaimer: DISCLAIMER, dataAvailable: true }
  }

  // Trend is computed over the full chartDays window (every day with a water-level reading),
  // NOT validDays (days that also happen to have matching weather data) — water level comes
  // from the farmer's own sensor and is always present. The weather passed in here has already
  // been restricted to past-only days by computeClimateAnalysis (see pastOnlyWeather below) —
  // Open-Meteo's forecast_days now counts today itself as a forecast day, so without that
  // upstream filtering today's precipitation_sum would be a same-day forecast masquerading as
  // an observation. Gating the trend on validDays would still systematically drop today's
  // water-level reading and always describe "yesterday" while the chart/AWD card show today.
  const first = chartDays[0]
  const last = chartDays[chartDays.length - 1]
  const delta = last.waterLevelCm - first.waterLevelCm

  let trend
  if (delta >= RISE_THRESHOLD_CM) trend = 'rising'
  else if (delta <= -RISE_THRESHOLD_CM) trend = 'falling'
  else trend = 'stable'

  let consecutiveDays = 1
  for (let i = chartDays.length - 1; i >= 1; i--) {
    const curr = chartDays[i].waterLevelCm
    const prev = chartDays[i - 1].waterLevelCm
    if (trend === 'falling' && curr <= prev) consecutiveDays++
    else if (trend === 'rising' && curr >= prev) consecutiveDays++
    else break
  }

  // Numbers, not prose. The card composes its own compact row from these — a full sentence here
  // forced the UI to restate in words what the chart beside it already draws, and the reader had
  // to parse a clause to recover two figures.
  const waterFromCm = fmt(first.waterLevelCm)
  const waterToCm = fmt(last.waterLevelCm)

  // Soil moisture trend — TOR 5.1.4-1/5.1.4-2 also ask for this, added after the human partner's
  // decision to expand scope. Same "use every day with a reading, not just weather-matched days"
  // principle as the water-level trend fix above. Independent from the water-level trend/impact —
  // no impact-rule coupling is required by the TOR wording for soil moisture.
  const soilDays = chartDays.filter((d) => d.soilMoisturePct != null)
  let soilTrend = null
  let soilFromPct = null
  let soilToPct = null
  if (soilDays.length >= 2) {
    const soilFirst = soilDays[0].soilMoisturePct
    const soilLast = soilDays[soilDays.length - 1].soilMoisturePct
    const soilDelta = soilLast - soilFirst
    if (soilDelta >= SOIL_RISE_THRESHOLD_PCT) soilTrend = 'rising'
    else if (soilDelta <= -SOIL_RISE_THRESHOLD_PCT) soilTrend = 'falling'
    else soilTrend = 'stable'
    soilFromPct = fmt(soilFirst)
    soilToPct = fmt(soilLast)
  }

  const totalRainMm7d = fmt(validDays.reduce((sum, day) => sum + rainByDate.get(day.label), 0))
  const avgTempC7d = fmt(validDays.reduce((sum, day) => sum + tempByDate.get(day.label), 0) / validDays.length)

  let impact
  if (totalRainMm7d >= HEAVY_RAIN_MM && trend === 'rising') impact = 'rain_driven_rise'
  else if (totalRainMm7d < DRY_RAIN_MM && trend === 'falling') impact = 'dry_period_decline'
  else impact = 'no_clear_correlation'

  // The rain total is already shown as its own figure on the card, so repeating it inside the
  // sentence said the same number twice and pushed the conclusion to the end of a long clause.
  const impactText =
    impact === 'rain_driven_rise'
      ? 'ฝนที่ตกสอดคล้องกับระดับน้ำที่เพิ่มขึ้น'
      : impact === 'dry_period_decline'
        ? 'ช่วงแล้ง สอดคล้องกับระดับน้ำที่ลดลง'
        : 'ฝนยังไม่อธิบายการเปลี่ยนแปลงของระดับน้ำ อาจมาจากการให้น้ำเอง'

  return {
    chart7d,
    insight: {
      trend, waterFromCm, waterToCm,
      soilTrend, soilFromPct, soilToPct,
      impact, impactText, totalRainMm7d, avgTempC7d,
    },
    isSupplementaryOnly: true,
    disclaimer: DISCLAIMER,
    dataAvailable: true,
  }
}

// Restricts a weather response to entries strictly before today (UTC, matching how
// weatherClient.js requests `timezone=UTC`). Open-Meteo's `forecast_days` counts today itself as
// a forecast day, so the raw response now includes a same-day forecast for "today" — a whole-day
// precipitation_sum that bakes in hours that have not happened yet. mergeAndAnalyzeClimate must
// stay time-independent to keep it testable against fixed fixtures, so the past-only filtering
// happens here, in the async wrapper, before the pure function ever sees the data.
export function pastOnlyWeather(dailyWeather) {
  if (!dailyWeather) return dailyWeather
  const today = new Date().toISOString().slice(0, 10)
  const time = []
  const precipitationSum = []
  const temperatureMean = []
  dailyWeather.time.forEach((isoDate, i) => {
    if (isoDate < today) {
      time.push(isoDate)
      precipitationSum.push(dailyWeather.precipitationSum[i])
      temperatureMean.push(dailyWeather.temperatureMean[i])
    }
  })
  return { time, precipitationSum, temperatureMean }
}

export async function computeClimateAnalysis({ device, chartDays }) {
  if (!device || device.latitude == null || device.longitude == null) {
    return { dataAvailable: false }
  }
  const dates = chartDays.map((day) => day.date).filter(Boolean).sort()
  const dailyWeather = await getDailyWeather({
    latitude: device.latitude,
    longitude: device.longitude,
    startDate: dates[0],
    endDate: dates[dates.length - 1],
  })
  return mergeAndAnalyzeClimate(chartDays, pastOnlyWeather(dailyWeather))
}
