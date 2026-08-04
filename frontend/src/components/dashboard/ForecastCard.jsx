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
  // under two different rain assumptions. So they get parallel wording: a conditional label, a
  // duration, and the threshold being counted to. An earlier version labelled them "ถ้าฝนไม่ตก"
  // and "รวมพยากรณ์ฝน" and put the drainage rate in the second box's third slot, so one box
  // explained what its number meant and the other showed an unrelated statistic there.
  const days = (n) => (n > horizon ? `เกิน ${horizon} วัน` : `${Number(n).toFixed(1)} วัน`)

  const left = isDrying
    ? { value: forecast.daysToAwdNoRain == null ? '—' : days(forecast.daysToAwdNoRain), sub: 'จะถึงเกณฑ์ AWD' }
    : { value: 'ไม่มีความเสี่ยงขาดน้ำ', sub: 'ระดับน้ำกำลังเพิ่มขึ้น' }

  let right
  if (forecast.projected.length === 0) {
    right = { value: 'ไม่มีข้อมูล', sub: 'ดึงพยากรณ์อากาศไม่สำเร็จ' }
  } else if (isDrying) {
    const d = forecast.daysToAwdWithRain
    right = { value: d == null ? `เกิน ${horizon} วัน` : days(d), sub: 'จะถึงเกณฑ์ AWD' }
  } else {
    const d = forecast.daysToFloodWithRain
    right = { value: d == null ? `เกิน ${horizon} วัน` : days(d), sub: 'จะถึงเกณฑ์น้ำท่วม' }
  }

  // drainRateCmPerDay is negative while drying and positive while flooding (see the phase comment
  // in forecast.js). It is the basis of both figures above, so it belongs under them as shared
  // supporting detail rather than inside one of the two boxes. Written as a sentence: "อัตราลด"
  // beside a rising level would contradict itself, and the bare noun read as jargon.
  const rateSentence = isDrying
    ? `ระดับน้ำกำลังลดลง ${Math.abs(forecast.drainRateCmPerDay).toFixed(2)} ซม./วัน`
    : `ระดับน้ำกำลังเพิ่มขึ้น ${Math.abs(forecast.drainRateCmPerDay).toFixed(2)} ซม./วัน`

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2.5">พยากรณ์ระดับน้ำ</div>

      <div className="flex gap-2.5">
        <div className="flex-1 rounded-2xl p-3" style={{ background: `${noRainColor}14`, borderLeft: `3px solid ${noRainColor}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">ถ้าฝนไม่ตก</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: noRainColor }}>{left.value}</div>
          <div className="text-2xs text-on-surf-var mt-0.5">{left.sub}</div>
        </div>
        <div className="flex-1 rounded-2xl p-3" style={{ background: `${withRainColor}14`, borderLeft: `3px solid ${withRainColor}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">ถ้าฝนตกตามพยากรณ์</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: withRainColor }}>{right.value}</div>
          <div className="text-2xs text-on-surf-var mt-0.5">{right.sub}</div>
        </div>
      </div>

      <div className="text-2xs text-on-surf-var mt-2.5">{rateSentence}</div>
      <div className="text-2xs text-on-surf-var mt-1 leading-tight">{forecast.disclaimer}</div>
    </div>
  )
}
