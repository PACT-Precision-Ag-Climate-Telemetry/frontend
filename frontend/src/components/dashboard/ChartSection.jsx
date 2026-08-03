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
// Rain stays as bars in both variants, because rain genuinely is a quantity counted from zero.
// In `line` it hangs from the top on its own scale — the usual hydrograph arrangement, and it
// keeps the rain bars from colliding with the level line when the field is dry.

const WATER_NEG = '#ef4444'
const RAIN = '#93c5fd'

export default function ChartSection({
  title, data, maxV, color, showThresholdLines, thresholds, rainData, forecastData, variant = 'bar',
}) {
  return (
    <>
      {title && <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1">{title}</div>}
      <div className="bg-white rounded-[20px] p-4 pb-2.5 mb-2.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
        {variant === 'line' ? (
          <LinePlot data={data} color={color} thresholds={thresholds} rainData={rainData} forecastData={forecastData} />
        ) : (
          <BarPlot data={data} maxV={maxV} color={color} showThresholdLines={showThresholdLines} thresholds={thresholds} rainData={rainData} forecastData={forecastData} />
        )}
        <Legend color={color} rainData={rainData} forecastData={forecastData} />
      </div>
    </>
  )
}

function Legend({ color, rainData, forecastData }) {
  if (!rainData && !(forecastData?.length > 0)) return null
  return (
    <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-surf-var flex-wrap">
      <div className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
      <span className="text-2xs text-on-surf-var">ระดับน้ำ (ซม.)</span>
      {rainData && (
        <>
          <div className="w-2.5 h-2.5 rounded-sm ml-2" style={{ background: RAIN }} />
          <span className="text-2xs text-on-surf-var">ฝน (มม.)</span>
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

const W = 340
const H = 132
const PAD_L = 30
const PAD_R = 8
const PAD_T = 8
const PAD_B = 20
const PLOT_W = W - PAD_L - PAD_R
const PLOT_H = H - PAD_T - PAD_B
const RAIN_MAX_H = PLOT_H * 0.3 // rain hangs from the top and never eats more than a third

function LinePlot({ data, color, thresholds, rainData, forecastData }) {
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

  const rainVals = (rainData || []).map((r) => r?.value).filter((v) => v != null)
  const rainMax = rainVals.length ? Math.max(...rainVals, 1) : 1
  const barW = Math.max(2, Math.min(10, PLOT_W / points.length - 3))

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
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img"
      aria-label={`กราฟระดับน้ำ ${measured.length} วัน${forecast.length ? ` และพยากรณ์ ${forecast.length} วัน` : ''}`}>

      {/* rain, hanging from the top on its own scale */}
      {rainData && rainData.map((r, i) => {
        if (r?.value == null || i >= measured.length) return null
        const h = (r.value / rainMax) * RAIN_MAX_H
        return (
          <rect key={`r${i}`} x={xOf(i) - barW / 2} y={PAD_T} width={barW} height={Math.max(0.5, h)} fill={RAIN} opacity="0.75">
            <title>{`ฝน ${r.value.toFixed(1)} มม.`}</title>
          </rect>
        )
      })}

      {/* soil surface and AWD threshold, now in the same coordinate space as the data */}
      {typeof t.soil_surface === 'number' && (
        <g>
          <line x1={PAD_L} y1={yOf(t.soil_surface)} x2={W - PAD_R} y2={yOf(t.soil_surface)} stroke="#707973" strokeWidth="1" opacity="0.55" />
          <text x={W - PAD_R} y={yOf(t.soil_surface) - 3} textAnchor="end" fontSize="7" fill="#707973" fontWeight="700">ผิวดิน</text>
        </g>
      )}
      {typeof t.awd_target === 'number' && (
        <g>
          <line x1={PAD_L} y1={yOf(t.awd_target)} x2={W - PAD_R} y2={yOf(t.awd_target)} stroke="#c0392b" strokeWidth="1" strokeDasharray="4 3" opacity="0.7" />
          <text x={W - PAD_R} y={yOf(t.awd_target) - 3} textAnchor="end" fontSize="7" fill="#c0392b" fontWeight="700">เกณฑ์ AWD</text>
        </g>
      )}

      {/* y ticks: the two thresholds are the references that matter, plus the range ends */}
      {[hi, t.soil_surface, t.awd_target, lo]
        .filter((v, i, arr) => typeof v === 'number' && arr.indexOf(v) === i)
        .map((v) => (
          <text key={`y${v}`} x={PAD_L - 4} y={yOf(v) + 2.5} textAnchor="end" fontSize="7" fill="currentColor" opacity="0.5">
            {v.toFixed(0)}
          </text>
        ))}

      {/* measured | forecast divider */}
      {midX != null && (
        <line x1={midX} y1={PAD_T} x2={midX} y2={PAD_T + PLOT_H} stroke="currentColor" strokeWidth="0.75" strokeDasharray="2 3" opacity="0.35" />
      )}

      {/* the level itself */}
      {measuredPts.length > 1 && (
        <polyline points={path(measuredPts)} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      )}
      {forecastPts.length > 1 && (
        <polyline points={path(forecastPts)} fill="none" stroke={color} strokeWidth="2" strokeDasharray="5 3" strokeLinejoin="round" opacity="0.85" />
      )}
      {measuredPts.map(([x, y], i) => (
        <circle key={`m${i}`} cx={x} cy={y} r="2" fill={measured[i].value < 0 ? WATER_NEG : color}>
          <title>{`${measured[i].label}  ${measured[i].value.toFixed(1)} ซม.`}</title>
        </circle>
      ))}
      {forecast.map((p, i) => (
        <circle key={`f${i}`} cx={xOf(measured.length + i)} cy={yOf(p.value)} r="2" fill="none" stroke={color} strokeWidth="1.25">
          <title>{`${p.label}  ${p.value.toFixed(1)} ซม. (พยากรณ์)`}</title>
        </circle>
      ))}

      {/* x labels, thinned out when the window is long */}
      {points.map((p, i) =>
        i % labelEvery === 0 || i === points.length - 1 ? (
          <text key={`x${i}`} x={xOf(i)} y={H - 6} textAnchor="middle" fontSize="7" fill="currentColor"
            opacity={i >= measured.length ? 0.45 : 0.65}>
            {p.label}
          </text>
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
          <div className="absolute left-0 right-0 border-t border-dashed border-[#707973] opacity-50 pointer-events-none" style={{ top: `${marker0Top}px` }}>
            <span className="absolute -top-3.5 right-0 text-2xs text-[#707973] font-bold bg-white px-1">ผิวดิน</span>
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
