const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)

export function sensorState(value) {
  if (!isNumber(value)) return 'unavailable'
  return value === 0 ? 'waiting' : 'reporting'
}

export function liveConnectionState({ hasReading, error, loading }) {
  if (hasReading && error) return 'stale'
  if (hasReading && loading) return 'refreshing'
  return hasReading ? 'connected' : 'idle'
}

export function deriveWaterLevelCm(waterOffsetMm, waterDepthMm) {
  if (!isNumber(waterOffsetMm) || !isNumber(waterDepthMm) || waterDepthMm <= 0) return null
  return Number(((waterOffsetMm - waterDepthMm) / 10).toFixed(1))
}

export function formatBangkokTimestamp(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'ไม่ทราบเวลา'
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.day}/${values.month}/${values.year} ${values.hour}:${values.minute} น.`
}

function rawDetail(value) {
  return isNumber(value) ? `raw ${value}` : null
}

function card(key, label, value, unit, extra = {}) {
  return {
    key,
    label,
    value: isNumber(value) ? String(value) : '—',
    unit,
    state: sensorState(value),
    ...extra,
  }
}

export function buildLiveTelemetryView(reading) {
  const waterLevelCm = deriveWaterLevelCm(reading.waterOffset, reading.waterDepth)
  return {
    updatedAtLabel: formatBangkokTimestamp(reading.createdAt),
    waterLevelCm,
    cards: [
      card('waterDepth', 'ระยะน้ำ', reading.waterDepth, 'mm', {
        detail: `ระยะติดตั้ง ${isNumber(reading.waterOffset) ? reading.waterOffset : '—'} mm`,
        derived: waterLevelCm == null ? null : `${waterLevelCm.toFixed(1)} cm จากผิวดิน`,
      }),
      card('temperature', 'อุณหภูมิอากาศ', reading.temperature, '°C'),
      card('humidity', 'ความชื้นอากาศ', reading.humidity, '%'),
      card('pressure', 'ความดันอากาศ', reading.pressure, 'hPa'),
      card('methane', 'มีเทน CH₄', reading.methane, 'ppm', {
        detail: rawDetail(reading.methaneRaw),
        supplementary: true,
      }),
      card('carbonDioxide', 'คาร์บอนไดออกไซด์ CO₂', reading.carbonDioxide, 'ppm', {
        supplementary: true,
      }),
      card('soilMoisture', 'ความชื้นดิน', reading.soilMoisture, '%', {
        detail: rawDetail(reading.soilMoistureRaw),
      }),
      card('batteryPercentage', 'แบตเตอรี่', reading.batteryPercentage, '%', {
        detail: isNumber(reading.batteryVoltage) ? `${reading.batteryVoltage} mV` : null,
      }),
    ],
    deviceStatus: reading.status,
    deviceError: reading.error,
  }
}
