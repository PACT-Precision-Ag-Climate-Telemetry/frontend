import { getDailyWeather } from './weatherClient.js'

const RISE_THRESHOLD_CM = 2.0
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
    return { label: day.label, waterLevelCm: day.waterLevelCm, rainMm: rain }
  })

  const validDays = chartDays.filter((day) => {
    const rain = rainByDate.get(day.label)
    const temp = tempByDate.get(day.label)
    return rain != null && temp != null
  })

  if (validDays.length < 2) {
    return { chart7d, insight: null, isSupplementaryOnly: true, disclaimer: DISCLAIMER, dataAvailable: true }
  }

  const first = validDays[0]
  const last = validDays[validDays.length - 1]
  const delta = last.waterLevelCm - first.waterLevelCm

  let trend
  if (delta >= RISE_THRESHOLD_CM) trend = 'rising'
  else if (delta <= -RISE_THRESHOLD_CM) trend = 'falling'
  else trend = 'stable'

  let consecutiveDays = 1
  for (let i = validDays.length - 1; i >= 1; i--) {
    const curr = validDays[i].waterLevelCm
    const prev = validDays[i - 1].waterLevelCm
    if (trend === 'falling' && curr <= prev) consecutiveDays++
    else if (trend === 'rising' && curr >= prev) consecutiveDays++
    else break
  }

  const trendText =
    trend === 'rising'
      ? `ระดับน้ำมีแนวโน้มเพิ่มขึ้นต่อเนื่อง ${consecutiveDays} วัน (จาก ${fmt(first.waterLevelCm)} ซม. เป็น ${fmt(last.waterLevelCm)} ซม.)`
      : trend === 'falling'
        ? `ระดับน้ำมีแนวโน้มลดลงต่อเนื่อง ${consecutiveDays} วัน (จาก ${fmt(first.waterLevelCm)} ซม. เหลือ ${fmt(last.waterLevelCm)} ซม.)`
        : `ระดับน้ำค่อนข้างคงที่ในช่วง 7 วันที่ผ่านมา (${fmt(first.waterLevelCm)} ถึง ${fmt(last.waterLevelCm)} ซม.)`

  const totalRainMm7d = fmt(validDays.reduce((sum, day) => sum + rainByDate.get(day.label), 0))
  const avgTempC7d = fmt(validDays.reduce((sum, day) => sum + tempByDate.get(day.label), 0) / validDays.length)

  let impact
  if (totalRainMm7d >= HEAVY_RAIN_MM && trend === 'rising') impact = 'rain_driven_rise'
  else if (totalRainMm7d < DRY_RAIN_MM && trend === 'falling') impact = 'dry_period_decline'
  else impact = 'no_clear_correlation'

  const impactText =
    impact === 'rain_driven_rise'
      ? `ช่วง 7 วันที่ผ่านมามีฝนตกรวม ${totalRainMm7d} มม. สอดคล้องกับระดับน้ำที่เพิ่มขึ้น`
      : impact === 'dry_period_decline'
        ? `ช่วง 7 วันที่ผ่านมาแทบไม่มีฝนตก (รวม ${totalRainMm7d} มม.) สอดคล้องกับระดับน้ำที่ลดลงต่อเนื่อง`
        : `ปริมาณฝน (${totalRainMm7d} มม.) ในช่วงนี้ยังไม่มีความสัมพันธ์ชัดเจนกับการเปลี่ยนแปลงระดับน้ำ อาจเกิดจากปัจจัยอื่น เช่น การให้น้ำเข้าแปลงเอง`

  return {
    chart7d,
    insight: { trend, trendText, impact, impactText, totalRainMm7d, avgTempC7d },
    isSupplementaryOnly: true,
    disclaimer: DISCLAIMER,
    dataAvailable: true,
  }
}

export async function computeClimateAnalysis({ device, chartDays }) {
  if (!device?.latitude) {
    return { dataAvailable: false }
  }
  const dailyWeather = await getDailyWeather({ latitude: device.latitude, longitude: device.longitude })
  return mergeAndAnalyzeClimate(chartDays, dailyWeather)
}
