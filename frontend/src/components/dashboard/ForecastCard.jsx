import { STATUS_COLOR_MAP } from './statusColors.js'

// Three render states, unlike ClimateInsightCard's two: a known reason for having no forecast is
// shown rather than swallowed, following the same principle as the advisory's insufficient-data
// handling — the system says why it has no answer instead of going blank.
export default function ForecastCard({ forecast }) {
  if (!forecast) return null

  const soil = STATUS_COLOR_MAP.yellow
  const water = STATUS_COLOR_MAP.green

  if (!forecast.dataAvailable) {
    if (!forecast.reasonText) return null
    return (
      <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
        <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2">พยากรณ์ระดับน้ำ</div>
        <div className="text-sm text-on-surf-var">{forecast.reasonText}</div>
      </div>
    )
  }

  // daysToAwdNoRain is a plain linear extrapolation with no cap, so a nearly-flat drain rate can
  // yield a figure far beyond the 3-day horizon (e.g. 38.0). The API value is left untouched —
  // only the render hedges it, since presenting an unhedged precise day count next to a box that
  // advertises a 3-day horizon overstates how far the linear projection can be trusted.
  const noRain =
    forecast.daysToAwdNoRain == null
      ? 'ไม่มีความเสี่ยงขาดน้ำ'
      : forecast.daysToAwdNoRain > forecast.horizonDays
        ? `มากกว่า ${forecast.horizonDays} วัน`
        : `${forecast.daysToAwdNoRain.toFixed(1)} วัน`
  const isDrying = forecast.phase === 'drying'

  // The left box's "จะถึงเกณฑ์ AWD" sub-label only makes sense while drying (daysToAwdNoRain is
  // a real countdown). While flooding, daysToAwdNoRain is always null and the value above already
  // reads "ไม่มีความเสี่ยงขาดน้ำ" (no shortage risk) — pairing that with "will reach the AWD
  // threshold" contradicts it, so the sub-label must say why there is no risk instead.
  const noRainSubLabel = isDrying ? 'จะถึงเกณฑ์ AWD' : 'ระดับน้ำไม่ได้ลดลง'

  // The right box mirrors the same rain-inclusive projection, but which threshold is relevant
  // flips with phase: while drying it is the AWD floor (daysToAwdWithRain); while flooding it is
  // the flood ceiling (daysToFloodWithRain) — the design spec calls this "the flood-side figure
  // is the one that applies." Same null-vs-number rule as the AWD side: null means "not reached
  // within the horizon," never "0 วัน".
  const withRain =
    forecast.projected.length === 0
      ? 'ไม่มีข้อมูลพยากรณ์ฝน'
      : isDrying
        ? forecast.daysToAwdWithRain == null
          ? `${forecast.horizonDays} วันยังไม่ถึง`
          : `${forecast.daysToAwdWithRain} วัน`
        : forecast.daysToFloodWithRain == null
          ? `ไม่ถึงเกณฑ์น้ำท่วมใน ${forecast.horizonDays} วัน`
          : `น้ำท่วมใน ${forecast.daysToFloodWithRain} วัน`

  // drainRateCmPerDay is negative while drying and positive while flooding (see the phase
  // comment in forecast.js). Math.abs strips the sign for display since the label already states
  // the direction — using อัตราลด ("rate of decrease") for a rising level would contradict it.
  const rateLabel = isDrying ? 'อัตราลด' : 'อัตราเพิ่ม'

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2.5">พยากรณ์ระดับน้ำ</div>

      <div className="flex gap-2.5">
        <div className="flex-1 rounded-2xl p-3" style={{ background: `${soil}14`, borderLeft: `3px solid ${soil}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">ถ้าฝนไม่ตก</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: soil }}>{noRain}</div>
          <div className="text-2xs text-on-surf-var mt-0.5">{noRainSubLabel}</div>
        </div>
        <div className="flex-1 rounded-2xl p-3" style={{ background: `${water}14`, borderLeft: `3px solid ${water}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">รวมพยากรณ์ฝน</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: water }}>{withRain}</div>
          <div className="text-2xs text-on-surf-var mt-0.5">{rateLabel} {Math.abs(forecast.drainRateCmPerDay).toFixed(2)} ซม./วัน</div>
        </div>
      </div>

      <div className="text-2xs text-on-surf-var mt-2.5 leading-tight">{forecast.disclaimer}</div>
    </div>
  )
}
