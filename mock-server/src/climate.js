import { getDailyWeather } from './weatherClient.js'

const RISE_THRESHOLD_CM = 2.0
const SOIL_RISE_THRESHOLD_PCT = 5.0
const HEAVY_RAIN_MM = 10.0
const DRY_RAIN_MM = 1.0
const DISCLAIMER =
  'ข้อมูลภูมิอากาศจากภายนอก (Open-Meteo) ใช้เพื่อการวิเคราะห์แนวโน้มเท่านั้น ไม่ใช่ค่าที่ใช้คำนวณคาร์บอนเครดิต'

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

  const trendText =
    trend === 'rising'
      ? `ระดับน้ำมีแนวโน้มเพิ่มขึ้นต่อเนื่อง ${consecutiveDays} วัน (จาก ${first.waterLevelCm.toFixed(1)} ซม. เป็น ${last.waterLevelCm.toFixed(1)} ซม.)`
      : trend === 'falling'
        ? `ระดับน้ำมีแนวโน้มลดลงต่อเนื่อง ${consecutiveDays} วัน (จาก ${first.waterLevelCm.toFixed(1)} ซม. เหลือ ${last.waterLevelCm.toFixed(1)} ซม.)`
        : `ระดับน้ำค่อนข้างคงที่ในช่วง 7 วันที่ผ่านมา (${first.waterLevelCm.toFixed(1)} ถึง ${last.waterLevelCm.toFixed(1)} ซม.)`

  // Soil moisture trend — TOR 5.1.4-1/5.1.4-2 also ask for this, added after the human partner's
  // decision to expand scope. Same "use every day with a reading, not just weather-matched days"
  // principle as the water-level trend fix above. Independent from the water-level trend/impact —
  // no impact-rule coupling is required by the TOR wording for soil moisture.
  const soilDays = chartDays.filter((d) => d.soilMoisturePct != null)
  let soilTrendText = null
  if (soilDays.length >= 2) {
    const soilFirst = soilDays[0].soilMoisturePct
    const soilLast = soilDays[soilDays.length - 1].soilMoisturePct
    const soilDelta = soilLast - soilFirst
    let soilTrend
    if (soilDelta >= SOIL_RISE_THRESHOLD_PCT) soilTrend = 'rising'
    else if (soilDelta <= -SOIL_RISE_THRESHOLD_PCT) soilTrend = 'falling'
    else soilTrend = 'stable'
    soilTrendText =
      soilTrend === 'rising'
        ? `ความชื้นดินมีแนวโน้มเพิ่มขึ้น (จาก ${soilFirst.toFixed(1)}% เป็น ${soilLast.toFixed(1)}%)`
        : soilTrend === 'falling'
          ? `ความชื้นดินมีแนวโน้มลดลง (จาก ${soilFirst.toFixed(1)}% เหลือ ${soilLast.toFixed(1)}%)`
          : `ความชื้นดินค่อนข้างคงที่ในช่วง 7 วันที่ผ่านมา (${soilFirst.toFixed(1)}% ถึง ${soilLast.toFixed(1)}%)`
  }

  const totalRainMm7d = fmt(validDays.reduce((sum, day) => sum + rainByDate.get(day.label), 0))
  const avgTempC7d = fmt(validDays.reduce((sum, day) => sum + tempByDate.get(day.label), 0) / validDays.length)

  let impact
  if (totalRainMm7d >= HEAVY_RAIN_MM && trend === 'rising') impact = 'rain_driven_rise'
  else if (totalRainMm7d < DRY_RAIN_MM && trend === 'falling') impact = 'dry_period_decline'
  else impact = 'no_clear_correlation'

  const impactText =
    impact === 'rain_driven_rise'
      ? `ช่วง 7 วันที่ผ่านมามีฝนตกรวม ${totalRainMm7d.toFixed(1)} มม. สอดคล้องกับระดับน้ำที่เพิ่มขึ้น`
      : impact === 'dry_period_decline'
        ? `ช่วง 7 วันที่ผ่านมาแทบไม่มีฝนตก (รวม ${totalRainMm7d.toFixed(1)} มม.) สอดคล้องกับระดับน้ำที่ลดลงต่อเนื่อง`
        : `ปริมาณฝน (${totalRainMm7d.toFixed(1)} มม.) ในช่วงนี้ยังไม่มีความสัมพันธ์ชัดเจนกับการเปลี่ยนแปลงระดับน้ำ อาจเกิดจากปัจจัยอื่น เช่น การให้น้ำเข้าแปลงเอง`

  return {
    chart7d,
    insight: { trend, trendText, soilTrendText, impact, impactText, totalRainMm7d, avgTempC7d },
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
  const dailyWeather = await getDailyWeather({ latitude: device.latitude, longitude: device.longitude })
  return mergeAndAnalyzeClimate(chartDays, pastOnlyWeather(dailyWeather))
}
