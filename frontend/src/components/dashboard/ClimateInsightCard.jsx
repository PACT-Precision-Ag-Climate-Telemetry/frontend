import { STATUS_COLOR_MAP, WATER_STRONG } from './statusColors.js'

// Seven days of weather, drawn rather than written. The card used to be four blocks of prose and
// two figures — a farmer had to read "ฝนยังไม่อธิบายการเปลี่ยนแปลงของระดับน้ำ อาจมาจากการให้น้ำเอง"
// to learn something a shape could have told them. It also already held `chart7d`, seven days of
// daily rainfall, and drew none of it: the one thing about a week of weather that reads at a
// glance — which days it rained and how hard — was the one thing the card left as a single summed
// number.
//
// What is left in words is a heading, two unit labels, two row labels, a short finding and the
// source line. Everything else is a bar, a line or an arrow.
const ARROW = { rising: '↑', falling: '↓', stable: '→' }

// Colour by WHICH series, not by whether the number is going the "right" way. The trends used to
// be green for rising and red for falling, which in a product about draining paddies says the
// wrong thing for most of a season: water falling toward the AWD threshold is the behaviour that
// earns the credit, and it was drawn in the alarm colour. It read as prose and got away with it;
// as a sparkline it would be a red line sloping down across the card. Judging what the level means
// is the advisory card's job — this one reports.
const SERIES_COLOR = { water: WATER_STRONG, soil: '#8a5306' }

// The conclusion as a chip, not a clause. Same three findings the backend computes, said in three
// or four words each — the reader gets the verdict before the explanation instead of after it.
const IMPACT = {
  rain_driven_rise: { text: 'ฝนทำให้น้ำขึ้น', key: 'green' },
  dry_period_decline: { text: 'แล้งทำให้น้ำลง', key: 'yellow' },
  no_clear_correlation: { text: 'น้ำเปลี่ยนเอง ไม่ใช่เพราะฝน', key: 'gray' },
}

// A day with no reading breaks the line instead of being interpolated across, the same rule
// ChartSection follows — the card must never draw weather that was never reported.
function Sparkline({ values, color }) {
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => v != null)
  if (pts.length < 2) return null
  const W = 56
  const H = 20
  const xs = values.length - 1 || 1
  const ys = pts.map(([, v]) => v)
  const lo = Math.min(...ys)
  const hi = Math.max(...ys)
  const span = hi - lo || 1
  const d = pts.map(([i, v]) => `${((i / xs) * W).toFixed(1)},${(H - ((v - lo) / span) * H).toFixed(1)}`).join(' ')
  const [lastI, lastV] = pts[pts.length - 1]

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0 overflow-visible" aria-hidden="true">
      <polyline points={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={(lastI / xs) * W} cy={H - ((lastV - lo) / span) * H} r="2.4" fill={color} />
    </svg>
  )
}

function TrendRow({ label, trend, to, unit, values, color }) {
  if (trend == null || to == null) return null
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-2xs text-on-surf-var w-[64px] shrink-0">{label}</span>
      <Sparkline values={values} color={color} />
      <span className="text-md font-extrabold leading-none" style={{ color }}>{ARROW[trend]}</span>
      <span className="text-sm font-extrabold text-on-surface tabular-nums">
        {to.toFixed(1)} <span className="text-2xs text-on-surf-var font-normal">{unit}</span>
      </span>
    </div>
  )
}

// Daily rainfall as seven bars. The summed figure above says how much fell in the week; this says
// when, which is the part that changes what a farmer expects the field to do next. A day the
// weather service had no reading for draws no bar at all rather than a zero-height one, which
// would read as "no rain that day".
function RainBars({ days }) {
  const withRain = days.filter((d) => d.rainMm != null)
  if (withRain.length === 0) return null
  const max = Math.max(...withRain.map((d) => d.rainMm), 1)

  return (
    // Capped rather than stretched: seven flex-1 bars across this card's full desktop width would
    // be 150px slabs, and a bar chart reads as a shape long before that. The card puts the space
    // it saves to use in its own three-column row rather than leaving it blank.
    <div className="flex items-end gap-1.5 max-w-[440px] md:mx-auto" style={{ height: 74 }}>
      {days.map((d) => (
        <div key={d.label} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
          {d.rainMm != null && d.rainMm > 0 && (
            <span className="text-2xs font-bold tabular-nums leading-none" style={{ color: WATER_STRONG }}>
              {d.rainMm.toFixed(0)}
            </span>
          )}
          <div
            className="w-full rounded-t-[3px]"
            style={{
              // A day that genuinely had 0 mm still gets a 2px stub, so "no rain" and "no reading"
              // stay visually distinct: a stub means measured-and-dry, nothing means unmeasured.
              height: d.rainMm == null ? 0 : Math.max(2, (d.rainMm / max) * 46),
              background: d.rainMm == null ? 'transparent' : WATER_STRONG,
              opacity: d.rainMm === 0 ? 0.25 : 1,
            }}
          />
          <span className="text-2xs text-on-surf-var tabular-nums leading-none">{d.label.slice(3)}</span>
        </div>
      ))}
    </div>
  )
}

export default function ClimateInsightCard({ climate }) {
  if (!climate?.dataAvailable) return null
  const insight = climate.insight
  const days = climate.chart7d || []

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <div className="text-xs font-extrabold text-primary tracking-[0.06em]">ภูมิอากาศ 7 วัน</div>
        <div className="text-2xs text-on-surf-var">{climate.disclaimer}</div>
      </div>

      {insight ? (
        // Three columns on desktop, reading left to right as how much → when → what the field did
        // about it. Stacked in that same order on mobile. Without this the card's contents huddled
        // in its leftmost 440px and left the other 680 blank: the bar chart is capped on purpose,
        // so the card has to spend the width rather than pad it.
        <div className="md:flex md:items-start md:gap-6 mt-1">
          <div className="flex gap-8 md:flex-col md:gap-4 md:shrink-0">
            <div>
              <div className="text-2xl font-extrabold text-primary leading-none tabular-nums">{insight.totalRainMm7d.toFixed(1)}</div>
              <div className="text-2xs text-on-surf-var mt-1">มม. ฝนสะสม</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-primary leading-none tabular-nums">{insight.avgTempC7d.toFixed(1)}</div>
              <div className="text-2xs text-on-surf-var mt-1">°C เฉลี่ย</div>
            </div>
          </div>

          <div className="mt-3 md:mt-0 md:flex-1 md:min-w-0 md:border-l md:border-surf-var md:pl-6">
            <RainBars days={days} />
          </div>

          <div className="flex flex-col gap-2 mt-3 pt-3 border-t border-surf-var md:mt-0 md:pt-0 md:border-t-0 md:border-l md:pl-6 md:w-[300px] md:shrink-0">
            {/* Only the end value beside each line. The starting figure was the left half of
                "-2.0 → -13.0", which the sparkline now draws — printing both made the reader
                compare two numbers to recover a shape that was already on screen. */}
            <TrendRow
              label="ระดับน้ำ" trend={insight.trend} to={insight.waterToCm} unit="ซม."
              values={days.map((d) => d.waterLevelCm)} color={SERIES_COLOR.water}
            />
            <TrendRow
              label="ความชื้นดิน" trend={insight.soilTrend} to={insight.soilToPct} unit="%"
              values={days.map((d) => d.soilMoisturePct)} color={SERIES_COLOR.soil}
            />
            {IMPACT[insight.impact] && (
              <div
                className="inline-flex self-start items-center rounded-2xl px-3 py-1.5 mt-1 text-2xs font-extrabold"
                style={{
                  color: STATUS_COLOR_MAP[IMPACT[insight.impact].key],
                  background: `${STATUS_COLOR_MAP[IMPACT[insight.impact].key]}1a`,
                }}
              >
                {IMPACT[insight.impact].text}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="text-sm text-on-surf-var mt-2">ข้อมูลยังไม่พอสำหรับวิเคราะห์แนวโน้ม</div>
      )}
    </div>
  )
}
