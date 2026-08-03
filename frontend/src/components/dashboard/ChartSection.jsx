export default function ChartSection({ title, data, maxV, color, showThresholdLines, thresholds, rainData, forecastData }) {
  const maxH = 72
  const absMax = maxV || 1
  const rainMax = rainData ? Math.max(...rainData.map((r) => r.value ?? 0), 1) : 1

  let marker0Top = null
  let markerAwdTop = null
  if (showThresholdLines && thresholds) {
    const hasNegative = data.some(d => d.value < 0) || forecastData?.some(f => f.value < 0)
    if (hasNegative) {
      marker0Top = maxH / 2
      markerAwdTop = maxH / 2 + (Math.abs(thresholds.awd_target) / absMax) * (maxH / 2)
    }
  }

  return (
    <>
      {title && <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1">{title}</div>}
      <div className="bg-white rounded-[20px] p-4 pb-2.5 mb-2.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
        <div className="relative">
          {showThresholdLines && marker0Top != null && (
            <div
              className="absolute left-0 right-0 border-t border-dashed border-[#707973] opacity-50 pointer-events-none"
              style={{ top: `${marker0Top}px` }}
            >
              <span className="absolute -top-3.5 right-0 text-2xs text-[#707973] font-bold bg-white px-1">ผิวดิน</span>
            </div>
          )}
          {showThresholdLines && markerAwdTop != null && (
            <div
              className="absolute left-0 right-0 border-t border-dashed border-[#c0392b] opacity-60 pointer-events-none"
              style={{ top: `${markerAwdTop}px` }}
            >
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
                    <div className="flex-1 rounded-t-md" style={{ height: `${h}px`, background: isNegative ? '#ef4444' : color }} />
                    {rainData && (
                      <div
                        className="w-1/3 rounded-t-md"
                        style={{ height: rainValue != null ? `${rainH}px` : '0px', background: '#93c5fd' }}
                        title={rainValue != null ? `ฝน ${rainValue.toFixed(1)} มม.` : 'ไม่มีข้อมูลฝนวันนี้'}
                      />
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
                    <div
                      className="flex-1 rounded-t-md border-2 border-dashed"
                      style={{ height: `${h}px`, background: 'transparent', borderColor: isNegative ? '#ef4444' : color }}
                    />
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
        {(rainData || forecastData?.length > 0) && (
          <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-surf-var">
            <div className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
            <span className="text-2xs text-on-surf-var">ระดับน้ำ (ซม.)</span>
            {rainData && (
              <>
                <div className="w-2.5 h-2.5 rounded-sm ml-2" style={{ background: '#93c5fd' }} />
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
        )}
      </div>
    </>
  )
}
