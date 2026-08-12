import { STATUS_COLOR_MAP } from './statusColors.js'

// Three render states, unlike ClimateInsightCard's two: a known reason for having no forecast is
// shown rather than swallowed, following the same principle as the advisory's insufficient-data
// handling — the system says why it has no answer instead of going blank.
export default function ForecastCard({ forecast }) {
  if (!forecast) return null

  const noRainColor = STATUS_COLOR_MAP.yellow
  const withRainColor = STATUS_COLOR_MAP.green

  if (!forecast.dataAvailable) {
    if (!forecast.reasonText) return null
    return (
      <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
        <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2">พยากรณ์ระดับน้ำ</div>
        <div className="text-sm text-on-surf-var">{forecast.reasonText}</div>
      </div>
    )
  }

  const isDrying = forecast.phase === 'drying'
  const horizon = forecast.horizonDays

  // Both boxes answer the SAME question — how many days until the level reaches a threshold —
  // under two different rain assumptions. That shared question used to be printed inside each box
  // ("จะถึงเกณฑ์ AWD", twice), so it now sits once as the card's subtitle and the boxes carry only
  // what differs between them: the rain assumption and the answer.
  const days = (n) => (n > horizon ? `>${horizon} วัน` : `${Number(n).toFixed(1)} วัน`)

  const target = isDrying ? 'ถึงเกณฑ์ AWD' : 'ถึงเกณฑ์น้ำท่วม'

  const left = isDrying
    ? { value: forecast.daysToAwdNoRain == null ? '—' : days(forecast.daysToAwdNoRain) }
    : { value: 'ไม่เสี่ยงขาดน้ำ' }

  let right
  if (forecast.projected.length === 0) {
    right = { value: '—', sub: 'ดึงพยากรณ์ไม่สำเร็จ' }
  } else if (isDrying) {
    const d = forecast.daysToAwdWithRain
    right = { value: d == null ? `>${horizon} วัน` : days(d) }
  } else {
    const d = forecast.daysToFloodWithRain
    right = { value: d == null ? `>${horizon} วัน` : days(d) }
  }

  // drainRateCmPerDay is negative while drying and positive while flooding (see the phase comment
  // in forecast.js). The arrow carries the direction that "ระดับน้ำกำลังลดลง/เพิ่มขึ้น" used to
  // spell out — the same ↑/↓/→ vocabulary ClimateInsightCard already uses for its trends.
  const rate = `${isDrying ? '↓' : '↑'} ${Math.abs(forecast.drainRateCmPerDay).toFixed(2)} ซม./วัน`

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="flex items-baseline justify-between gap-2 mb-2.5">
        <div className="text-xs font-extrabold text-primary tracking-[0.06em]">พยากรณ์ระดับน้ำ</div>
        <div className="text-2xs text-on-surf-var">{target}</div>
      </div>

      <div className="flex gap-2.5">
        <div className="flex-1 rounded-2xl p-3" style={{ background: `${noRainColor}0d`, borderLeft: `3px solid ${noRainColor}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">ไม่มีฝน</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: noRainColor }}>{left.value}</div>
        </div>
        <div className="flex-1 rounded-2xl p-3" style={{ background: `${withRainColor}0d`, borderLeft: `3px solid ${withRainColor}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">มีฝน</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: withRainColor }}>{right.value}</div>
          {right.sub && <div className="text-2xs text-on-surf-var mt-0.5">{right.sub}</div>}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2 mt-2.5">
        <div className="text-2xs font-bold text-on-surf-var">{rate}</div>
        <div className="text-2xs text-on-surf-var">{forecast.disclaimer}</div>
      </div>
    </div>
  )
}
