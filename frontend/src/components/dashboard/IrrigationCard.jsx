import { useState } from 'react'
import { STATUS_COLOR_MAP, STATUS_BG_MAP } from './statusColors.js'

// The advice and the forecast were two cards answering one question between them: the advice says
// what to do about the water, the forecast says how long before you have to. Split apart, they
// repeated each other — and when the device went stale they printed the SAME sentence twice, since
// both gate on advisory.js's STALE_HOURS. Merged, the forecast reads as the evidence under the
// recommendation, which is what it always was.
//
// The card wears the advisory's status colour, because the recommendation is the headline; the
// forecast is why.
const ADVISORY_LABELS = {
  not_yet_needed: 'ยังไม่ควรให้น้ำ',
  prepare: 'ควรเตรียมให้น้ำ',
  irrigate_now: 'ควรให้น้ำ',
  should_stop: 'ควรหยุดให้น้ำ',
  watch_overflow: 'เฝ้าระวังน้ำเกิน',
  check_data_or_device: 'ตรวจสอบข้อมูล/อุปกรณ์',
}
const ADVISORY_COLOR_KEY = {
  not_yet_needed: 'green',
  prepare: 'yellow',
  irrigate_now: 'orange',
  should_stop: 'orange',
  watch_overflow: 'red',
  check_data_or_device: 'gray',
}

export default function IrrigationCard({ advisory, forecast }) {
  const [expanded, setExpanded] = useState(false)
  if (!advisory) return null

  const colorKey = ADVISORY_COLOR_KEY[advisory.action] || 'gray'
  const color = STATUS_COLOR_MAP[colorKey]
  const bg = STATUS_BG_MAP[colorKey]
  const label = ADVISORY_LABELS[advisory.action] || advisory.action

  return (
    <div className="rounded-3xl p-5 mb-2.5 md:mb-0 h-full flex flex-col" style={{ background: bg, border: `2px solid ${color}`, boxShadow: `0 4px 20px ${color}20` }}>
      <div className="text-xs font-extrabold tracking-[0.06em] mb-2" style={{ color }}>คำแนะนำการให้น้ำ</div>

      {/* One sentence, not two labels. The badge and the reason sat side by side as equals and
          read as two unrelated fragments — "ควรเตรียมให้น้ำ" then "ใกล้ถึงเกณฑ์ AWD แล้ว", with
          nothing saying the second is why the first. "เพราะ" is five characters and it makes the
          pair a clause.
          The connector lives here rather than in the reasonText strings so those stay reusable —
          they are also read on their own by nothing yet, but baking a conjunction into a data
          field would decide that for every future caller. Every advisory reason is a cause, which
          is what makes one connector work for all nine; a reasonText that is not a cause would
          need its own treatment. */}
      <div className="flex items-center flex-wrap gap-x-2 gap-y-1.5">
        <div className="rounded-2xl px-4 py-1.5" style={{ backgroundColor: color }}>
          <div className="text-sm font-extrabold text-white">{label}</div>
        </div>
        <div className="text-sm text-on-surface leading-relaxed">เพราะ{advisory.reasonText}</div>
      </div>

      <Forecast forecast={forecast} advisoryReason={advisory.reasonText} color={color} />

      {advisory.variablesUsed?.length > 0 && (
        <div className="mt-auto">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-2xs font-bold mt-1 min-h-[44px] underline cursor-pointer bg-transparent border-none px-0 py-2"
            style={{ color }}
          >
            {expanded ? 'ซ่อนเหตุผล ▲' : 'ดูเหตุผล ▼'}
          </button>
          {expanded && (
            <div className="mt-1 pt-2 border-t" style={{ borderColor: `${color}30` }}>
              {advisory.variablesUsed.map((v, i) => (
                <div key={i} className="flex justify-between text-2xs text-on-surf-var py-0.5">
                  <span>{v.label}</span>
                  <span className="font-bold text-on-surface">{v.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// No heading of its own. Two boxes labelled ไม่มีฝน / มีฝน under a line naming the threshold they
// count to are self-describing, and "พยากรณ์ระดับน้ำ" above them would be a second heading on a
// card that already has one.
function Forecast({ forecast, advisoryReason, color }) {
  if (!forecast) return null

  if (!forecast.dataAvailable) {
    // Suppressed when it would restate the advisory. Both gate on the same STALE_HOURS window, so
    // a stale device puts the identical sentence in both places — the duplication that merging
    // these two cards exists to remove. A forecast-specific reason (a fit too weak to trust, say)
    // still gets said.
    if (!forecast.reasonText || forecast.reasonText === advisoryReason) return null
    return <div className="text-2xs text-on-surf-var mt-3 pt-3 border-t" style={{ borderColor: `${color}30` }}>{forecast.reasonText}</div>
  }

  const isDrying = forecast.phase === 'drying'
  const horizon = forecast.horizonDays
  const days = (n) => (n > horizon ? `>${horizon} วัน` : `${Number(n).toFixed(1)} วัน`)
  const target = isDrying ? 'ถึงเกณฑ์ AWD' : 'ถึงเกณฑ์น้ำท่วม'

  const noRainColor = STATUS_COLOR_MAP.yellow
  const withRainColor = STATUS_COLOR_MAP.green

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
  // in forecast.js). The arrow carries the direction a clause used to spell out — the same ↑/↓/→
  // vocabulary ClimateInsightCard already uses.
  const rate = `${isDrying ? '↓' : '↑'} ${Math.abs(forecast.drainRateCmPerDay).toFixed(2)} ซม./วัน`

  return (
    <div className="mt-3 pt-3 border-t" style={{ borderColor: `${color}30` }}>
      <div className="text-2xs text-on-surf-var text-right mb-1.5">{target}</div>
      {/* White boxes, not tinted ones. The card's own background is now an advisory status tint,
          so a translucent tint inside it would composite over five different colours — the same
          reason the AWD scale sits on white. */}
      <div className="flex gap-2.5">
        <div className="flex-1 rounded-2xl bg-white p-3" style={{ borderLeft: `3px solid ${noRainColor}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">ไม่มีฝน</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: noRainColor }}>{left.value}</div>
        </div>
        <div className="flex-1 rounded-2xl bg-white p-3" style={{ borderLeft: `3px solid ${withRainColor}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">มีฝน</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: withRainColor }}>{right.value}</div>
          {right.sub && <div className="text-2xs text-on-surf-var mt-0.5">{right.sub}</div>}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2 mt-2">
        <div className="text-2xs font-bold text-on-surf-var">{rate}</div>
        <div className="text-2xs text-on-surf-var">{forecast.disclaimer}</div>
      </div>
    </div>
  )
}
