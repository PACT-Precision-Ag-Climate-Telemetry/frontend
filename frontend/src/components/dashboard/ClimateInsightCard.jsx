export default function ClimateInsightCard({ climate }) {
  if (!climate?.dataAvailable) return null
  const insight = climate.insight

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2">ภูมิอากาศ</div>
      {insight ? (
        <>
          <div className="text-sm text-on-surface leading-relaxed">{insight.trendText}</div>
          {insight.soilTrendText && (
            <div className="text-sm text-on-surface leading-relaxed mt-1">{insight.soilTrendText}</div>
          )}
          <div className="h-px bg-surf-var my-2.5" />
          <div className="text-sm text-on-surface leading-relaxed">{insight.impactText}</div>
          <div className="flex gap-4 mt-3 pt-3 border-t border-surf-var">
            <div className="text-center">
              <div className="text-md font-extrabold text-primary">{insight.totalRainMm7d.toFixed(1)}</div>
              <div className="text-2xs text-on-surf-var mt-0.5">มม. ฝนสะสม 7 วัน</div>
            </div>
            <div className="text-center">
              <div className="text-md font-extrabold text-primary">{insight.avgTempC7d.toFixed(1)}</div>
              <div className="text-2xs text-on-surf-var mt-0.5">°C เฉลี่ย 7 วัน</div>
            </div>
          </div>
        </>
      ) : (
        <div className="text-sm text-on-surf-var">ข้อมูลยังไม่พอสำหรับวิเคราะห์แนวโน้ม</div>
      )}
      <div className="text-2xs text-on-surf-var mt-2 leading-tight">{climate.disclaimer}</div>
    </div>
  )
}
