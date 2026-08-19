import { useRef, useState, useEffect } from 'react'

// Two chart shapes, picked by `variant`.
//
// `bar` (default) is for quantities counted up from zero — CH4 ppm, and anything else where the
// value's magnitude IS the thing being shown.
//
// `line` is for water level, which is NOT a magnitude: it is a position on a scale whose zero
// (the soil surface) is a real, meaningful place, and whose negative half is where AWD is judged.
// Bars got this wrong in a way that could not be patched — every bar grew upward from the bottom
// with a height of |value|, so +5 cm of standing water and -5 cm of drawdown drew the identical
// bar, the driest reading (-16) drew the TALLEST bar of all, and bars routinely overshot the
// "soil surface" guide line because the bars and the guide lines were computed in two different
// coordinate systems. A signed axis fixes all three at once.
//
// Rain is drawn as bars in `bar` and as a second line in `line`, on its own right-hand axis
// because the units differ. A line does imply continuity that daily rainfall totals do not have
// — 35 mm on day 2 does not mean it climbed toward 35 through day 1 — so each day gets a visible
// dot, and a day with no reading breaks the line rather than being interpolated across.

// Every colour below is a token from tailwind.config.js. The line chart previously drew in
// #0ea5e9, a stock Tailwind sky that belongs to no part of this design system — which is most of
// why it read as out of place next to the rest of the dashboard.
const INK = '#151c22' // on-surface
const MUTED = '#4a5568' // on-surf-var
const RULE = '#dce3ec' // surf-var — gridlines
const AXIS = '#c8d5cc' // outline-var
const SURFACE_LINE = '#5c655f' // outline — the soil surface datum
const ALERT = '#c0392b' // error — the AWD threshold
const RAIN = '#93c5fd' // the original light blue — a hue AND value step away from the level line
// The rain line can be pale because it is a graphical element judged at 3:1. Its axis text cannot:
// #93c5fd on white is about 2:1, so the numbers beside the right-hand axis were barely there.
const RAIN_INK = '#0369a1' // 5.9:1 on white — the same readable blue the rest of the app uses
const WATER_NEG = '#ef4444' // bar variant only, unchanged

export default function ChartSection({
  title, data, maxV, color, showThresholdLines, thresholds, rainData, forecastData, variant = 'bar', unit = 'ซม.',
}) {
  return (
    <>
      {title && <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1">{title}</div>}
      <div className="bg-white rounded-[20px] p-4 pb-2.5 mb-2.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
        {variant === 'line' ? (
          <LinePlot data={data} color={color} thresholds={thresholds} rainData={rainData} forecastData={forecastData} unit={unit} />
        ) : (
          <BarPlot data={data} maxV={maxV} color={color} showThresholdLines={showThresholdLines} thresholds={thresholds} rainData={rainData} forecastData={forecastData} />
        )}
        <Legend color={color} rainData={rainData} forecastData={forecastData} variant={variant} />
      </div>
    </>
  )
}

function Legend({ color, rainData, forecastData, variant }) {
  if (!rainData && !(forecastData?.length > 0)) return null
  // The weather series always trails the sensor series by a day; this checks rather than assumes,
  // so the note disappears by itself if a provider ever supplies today as an observation.
  const rainEndsBeforeToday = rainData?.length > 0 && rainData[rainData.length - 1]?.value == null
  const isLine = variant === 'line'
  return (
    <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-surf-var flex-wrap">
      <div className={isLine ? 'w-3.5 h-0 border-t-2' : 'w-2.5 h-2.5 rounded-sm'}
        style={isLine ? { borderColor: color } : { background: color }} />
      <span className="text-2xs text-on-surf-var">ระดับน้ำ (ซม.)</span>
      {rainData && (
        <>
          <div className={isLine ? 'w-3.5 h-0 border-t-2 ml-2' : 'w-2.5 h-2.5 rounded-sm ml-2'}
            style={isLine ? { borderColor: RAIN } : { background: RAIN }} />
          {/* Says why the rain line stops a day short of the water line. It is not missing data:
              climate.js refuses today's precipitation_sum because Open-Meteo counts today as a
              forecast day, so that figure is a whole-day projection including hours that have not
              happened. Without this the shorter line reads as a bug — it was reported as one. */}
          <span className="text-2xs text-on-surf-var">
            ฝน (มม.){rainEndsBeforeToday && <span className="opacity-70"> · ถึงเมื่อวาน</span>}
          </span>
        </>
      )}
      {forecastData?.length > 0 && (
        <>
          <div className="w-2.5 h-2.5 rounded-sm ml-2 border-2 border-dashed" style={{ borderColor: color }} />
          <span className="text-2xs text-on-surf-var">พยากรณ์</span>
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Line variant — signed y-axis, zero at its true position
// ---------------------------------------------------------------------------

// The SVG is authored in these units and stretched to whatever width the card gives it, so every
// number inside — padding, type, stroke — is magnified by the same factor. At 340 units in a
// 1200px card that factor is 3.5x: a 34-unit gutter becomes 121px and 6-unit type becomes 21px,
// which is why the plot looked marooned in the middle of a very tall card on desktop.
//
// So the viewBox width tracks the rendered width instead of being fixed, holding the magnification
// near this constant. 2.2 is chosen from the type floor: the smallest label in here is 5.5 units,
// and 5.5 x 2.2 is 12.1px, just clear of the 12px minimum the rest of the app keeps.
const UNIT_PX = 2.2
const W_MIN = 340
const H = 138
const PAD_L = 34
const PAD_R = 30 // room for the rain axis on the right
const PAD_T = 12
const PAD_B = 24
const PLOT_H = H - PAD_T - PAD_B

// Round tick values (…, -15, -10, -5, 0, 5, …) rather than whatever the data range happens to be.
// Returns { ticks, decimals } — a step under 1 needs a decimal place, or every label rounds to
// the same integer and the axis reads 4, 4, 3, 3.
function niceTicks(lo, hi, target = 5) {
  const raw = (hi - lo) / target
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  const out = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(4)))
  return { ticks: out, decimals: step < 1 ? (step < 0.1 ? 2 : 1) : 0 }
}

// Measures what the browser actually gave the chart. A breakpoint cannot stand in for this: at the
// md breakpoint the card is around 512px and at 1536px it is 1209px, so one fixed viewBox width
// would be badly magnified at one end or badly shrunk at the other.
function useRenderedWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

function LinePlot({ data, color, thresholds, rainData, forecastData, unit }) {
  // W_MIN is the floor, so anything narrower than about 750px renders exactly as it did before —
  // this only ever widens the viewBox, never shrinks it below the mobile design.
  const [boxRef, boxW] = useRenderedWidth()
  const W = Math.max(W_MIN, Math.round(boxW / UNIT_PX))
  const PLOT_W = W - PAD_L - PAD_R

  const measured = data || []
  const forecast = forecastData || []
  const points = [...measured, ...forecast]
  if (points.length === 0) return null

  const t = thresholds || {}
  const values = points.map((p) => p.value)
  // The guide lines only mean anything if they are inside the drawn range, so the scale has to
  // cover them as well as the data.
  const candHi = [...values, t.soil_surface, t.flood_max].filter((v) => typeof v === 'number')
  const candLo = [...values, t.soil_surface, t.awd_target].filter((v) => typeof v === 'number')
  const rawHi = Math.max(...candHi)
  const rawLo = Math.min(...candLo)
  const span = Math.max(1, rawHi - rawLo)
  const hi = rawHi + span * 0.12
  const lo = rawLo - span * 0.12

  const yOf = (v) => PAD_T + ((hi - v) / (hi - lo)) * PLOT_H
  const xOf = (i) => (points.length === 1 ? PAD_L + PLOT_W / 2 : PAD_L + (i / (points.length - 1)) * PLOT_W)

  // Rain gets its own axis on the right: different unit, and its zero is a real floor rather
  // than the signed zero the level axis uses.
  const rainVals = (rainData || []).map((r) => r?.value).filter((v) => v != null)
  const rainMax = rainVals.length ? Math.max(...rainVals, 1) : 1
  // Rain is confined to a band across the top rather than the full height. Sharing the full plot
  // makes the two series cross constantly, and a rain line dipping toward its own zero reads at a
  // glance as a water level plunging into the AWD zone — the opposite of the truth. The band ends
  // at the soil surface, so rain stays entirely in the above-ground half, which is also where it
  // belongs conceptually.
  const rainFloor = typeof t.soil_surface === 'number'
    ? Math.max(yOf(t.soil_surface), PAD_T + PLOT_H * 0.25)
    : PAD_T + PLOT_H * 0.42
  const rainYOf = (v) => PAD_T + (1 - v / rainMax) * (rainFloor - PAD_T)

  // A day with no rain reading breaks the line instead of being interpolated across, so the
  // chart never invents rainfall for a day the weather service had nothing for.
  const rainSegments = []
  let run = []
  ;(rainData || []).forEach((r, i) => {
    if (i >= measured.length) return
    if (r?.value == null) {
      if (run.length) rainSegments.push(run)
      run = []
    } else {
      run.push([xOf(i), rainYOf(r.value), r.value, i])
    }
  })
  if (run.length) rainSegments.push(run)

  const path = (pts) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const measuredPts = measured.map((p, i) => [xOf(i), yOf(p.value)])
  // The forecast line starts at the last measured point so the two read as one trajectory.
  const forecastPts = forecast.length && measuredPts.length
    ? [measuredPts[measuredPts.length - 1], ...forecast.map((p, i) => [xOf(measured.length + i), yOf(p.value)])]
    : forecast.map((p, i) => [xOf(measured.length + i), yOf(p.value)])

  const labelEvery = points.length > 9 ? Math.ceil(points.length / 7) : 1
  const midX = measured.length > 0 && forecast.length > 0
    ? (xOf(measured.length - 1) + xOf(measured.length)) / 2
    : null

  return (
    <svg ref={boxRef} viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img"
      aria-label={`กราฟระดับน้ำ ${measured.length} วัน${forecast.length ? ` และพยากรณ์ ${forecast.length} วัน` : ''}`}>

      {/* the below-threshold zone, marked once and quietly rather than restated on every point */}
      {typeof t.awd_target === 'number' && yOf(t.awd_target) < PAD_T + PLOT_H && (
        <rect x={PAD_L} y={yOf(t.awd_target)} width={PLOT_W} height={PAD_T + PLOT_H - yOf(t.awd_target)}
          fill={ALERT} opacity="0.045" />
      )}

      {/* gridlines on round values */}
      {niceTicks(lo, hi).ticks.map((v) => (
        <line key={`g${v}`} x1={PAD_L} y1={yOf(v)} x2={PAD_L + PLOT_W} y2={yOf(v)} stroke={RULE} strokeWidth="0.6" />
      ))}

      {/* axes */}
      <line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={PAD_T + PLOT_H} stroke={AXIS} strokeWidth="0.8" />
      <line x1={PAD_L} y1={PAD_T + PLOT_H} x2={PAD_L + PLOT_W} y2={PAD_T + PLOT_H} stroke={AXIS} strokeWidth="0.8" />

      {/* rain, as its own line on the right-hand axis */}
      {rainSegments.map((seg, s) => (
        <g key={`rs${s}`} opacity="0.95">
          {seg.length > 1 && (
            <polyline points={path(seg.map(([x, y]) => [x, y]))} fill="none" stroke={RAIN} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
          )}
          {seg.map(([x, y, v, i]) => (
            <circle key={`rp${i}`} cx={x} cy={y} r="1.7" fill={RAIN}>
              <title>{`ฝน ${v.toFixed(1)} มม.`}</title>
            </circle>
          ))}
        </g>
      ))}
      {rainData && rainVals.length > 0 && (
        <g fill={RAIN_INK}>
          <text x={W - PAD_R + 4} y={rainYOf(rainMax) + 2.5} fontSize="6">{rainMax.toFixed(0)}</text>
          <text x={W - PAD_R + 4} y={rainYOf(0) + 2.5} fontSize="6">0</text>
          <text x={W - PAD_R + 4} y={PAD_T - 4} fontSize="5.5">มม.</text>
        </g>
      )}

      {/* soil surface and AWD threshold, now in the same coordinate space as the data */}
      {/* Threshold captions sit at the LEFT edge: the right edge is where the forecast tail ends,
          and a right-anchored caption lands straight on top of it. */}
      {typeof t.soil_surface === 'number' && (
        <g>
          <line x1={PAD_L} y1={yOf(t.soil_surface)} x2={PAD_L + PLOT_W} y2={yOf(t.soil_surface)} stroke={SURFACE_LINE} strokeWidth="0.9" />
          <text x={PAD_L + 3} y={yOf(t.soil_surface) + 6} fontSize="6" fill={SURFACE_LINE} letterSpacing="0.3">ผิวดิน</text>
        </g>
      )}
      {typeof t.awd_target === 'number' && (
        <g>
          <line x1={PAD_L} y1={yOf(t.awd_target)} x2={PAD_L + PLOT_W} y2={yOf(t.awd_target)} stroke={ALERT} strokeWidth="0.9" strokeDasharray="3 2.5" />
          <text x={PAD_L + 3} y={yOf(t.awd_target) + 6} fontSize="6" fill={ALERT} letterSpacing="0.3">เกณฑ์ AWD</text>
        </g>
      )}

      {/* y axis: round ticks with marks, and the unit named once at the top */}
      {niceTicks(lo, hi).ticks.map((v) => (
        <g key={`yt${v}`}>
          <line x1={PAD_L - 2.5} y1={yOf(v)} x2={PAD_L} y2={yOf(v)} stroke={AXIS} strokeWidth="0.8" />
          <text x={PAD_L - 4.5} y={yOf(v) + 2} textAnchor="end" fontSize="6" fill={MUTED}>{v.toFixed(niceTicks(lo, hi).decimals)}</text>
        </g>
      ))}
      <text x={PAD_L - 4.5} y={PAD_T - 4} textAnchor="end" fontSize="5.5" fill={MUTED}>{unit}</text>

      {/* measured | forecast divider */}
      {midX != null && (
        <g>
          <line x1={midX} y1={PAD_T} x2={midX} y2={PAD_T + PLOT_H} stroke={AXIS} strokeWidth="0.7" strokeDasharray="2 2" />
          <text x={midX + 2.5} y={PAD_T + 5} fontSize="5.5" fill={MUTED}>พยากรณ์</text>
        </g>
      )}

      {/* the level itself — one uniform marker; the shaded zone below the threshold already says
          which readings are past it, so recolouring every point restates it */}
      {measuredPts.length > 1 && (
        <polyline points={path(measuredPts)} fill="none" stroke={color} strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" />
      )}
      {forecastPts.length > 1 && (
        <polyline points={path(forecastPts)} fill="none" stroke={color} strokeWidth="1.9" strokeDasharray="4 2.5" strokeLinejoin="round" opacity="0.8" />
      )}
      {measuredPts.map(([x, y], i) => (
        <circle key={`m${i}`} cx={x} cy={y} r="2" fill={color}>
          <title>{`${measured[i].label}  ${measured[i].value.toFixed(1)} ซม.`}</title>
        </circle>
      ))}
      {forecast.map((p, i) => (
        <circle key={`f${i}`} cx={xOf(measured.length + i)} cy={yOf(p.value)} r="2" fill="#ffffff" stroke={color} strokeWidth="1.2">
          <title>{`${p.label}  ${p.value.toFixed(1)} ซม. (พยากรณ์)`}</title>
        </circle>
      ))}

      {/* x labels, thinned out when the window is long */}
      {points.map((p, i) =>
        i % labelEvery === 0 || i === points.length - 1 ? (
          <g key={`x${i}`}>
            <line x1={xOf(i)} y1={PAD_T + PLOT_H} x2={xOf(i)} y2={PAD_T + PLOT_H + 2.5} stroke={AXIS} strokeWidth="0.8" />
            <text x={xOf(i)} y={H - 8} textAnchor="middle" fontSize="6" fill={MUTED}>
              {p.label}
            </text>
          </g>
        ) : null,
      )}
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Bar variant — unchanged; correct for quantities counted up from zero
// ---------------------------------------------------------------------------

function BarPlot({ data, maxV, color, showThresholdLines, thresholds, rainData, forecastData }) {
  const maxH = 72
  const absMax = maxV || 1
  const rainMax = rainData ? Math.max(...rainData.map((r) => r.value ?? 0), 1) : 1

  let marker0Top = null
  let markerAwdTop = null
  if (showThresholdLines && thresholds) {
    const hasNegative = data.some((d) => d.value < 0) || forecastData?.some((f) => f.value < 0)
    if (hasNegative) {
      marker0Top = maxH / 2
      markerAwdTop = maxH / 2 + (Math.abs(thresholds.awd_target) / absMax) * (maxH / 2)
    }
  }

  return (
    <>
      <div className="relative">
        {showThresholdLines && marker0Top != null && (
          <div className="absolute left-0 right-0 border-t border-dashed border-outline opacity-50 pointer-events-none" style={{ top: `${marker0Top}px` }}>
            <span className="absolute -top-3.5 right-0 text-2xs text-outline font-bold bg-white px-1">ผิวดิน</span>
          </div>
        )}
        {showThresholdLines && markerAwdTop != null && (
          <div className="absolute left-0 right-0 border-t border-dashed border-[#c0392b] opacity-60 pointer-events-none" style={{ top: `${markerAwdTop}px` }}>
            <span className="absolute -top-3.5 right-0 text-2xs text-[#c0392b] font-bold bg-white px-1">เกณฑ์ AWD</span>
          </div>
        )}
        <div className="flex items-end h-[72px] gap-[3px] border-b-[1.5px] border-surf-var">
          {data.map((d, i) => {
            const h = Math.max(4, Math.round((Math.abs(d.value) / absMax) * maxH))
            const isNegative = d.value < 0
            const rainValue = rainData?.[i]?.value
            const rainH = rainValue != null ? Math.max(2, Math.round((rainValue / rainMax) * maxH)) : 0
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <div className="text-2xs font-bold text-on-surf-var">{typeof d.value === 'number' ? d.value.toFixed(1) : d.value}</div>
                <div className="w-full flex items-end justify-center gap-0.5">
                  <div className="flex-1 rounded-t-md" style={{ height: `${h}px`, background: isNegative ? WATER_NEG : color }} />
                  {rainData && (
                    <div className="w-1/3 rounded-t-md"
                      style={{ height: rainValue != null ? `${rainH}px` : '0px', background: RAIN }}
                      title={rainValue != null ? `ฝน ${rainValue.toFixed(1)} มม.` : 'ไม่มีข้อมูลฝนวันนี้'} />
                  )}
                </div>
              </div>
            )
          })}
          {forecastData?.length > 0 && (
            <div className="self-stretch border-l border-dashed border-on-surf-var opacity-40 mx-0.5" />
          )}
          {forecastData?.map((f, i) => {
            const h = Math.max(4, Math.round((Math.abs(f.value) / absMax) * maxH))
            const isNegative = f.value < 0
            return (
              <div key={`f${i}`} className="flex-1 flex flex-col items-center gap-1">
                <div className="text-2xs font-bold text-on-surf-var opacity-60">{f.value.toFixed(1)}</div>
                <div className="w-full flex items-end justify-center">
                  <div className="flex-1 rounded-t-md border-2 border-dashed"
                    style={{ height: `${h}px`, background: 'transparent', borderColor: isNegative ? WATER_NEG : color }} />
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="flex gap-[3px] mt-1">
        {data.map((d, i) => (
          <div key={i} className="flex-1 text-center text-2xs font-semibold text-on-surf-var">{d.label}</div>
        ))}
        {forecastData?.length > 0 && <div className="w-px" />}
        {forecastData?.map((f, i) => (
          <div key={`fl${i}`} className="flex-1 text-center text-2xs font-semibold text-on-surf-var opacity-60">{f.label}</div>
        ))}
      </div>
    </>
  )
}
