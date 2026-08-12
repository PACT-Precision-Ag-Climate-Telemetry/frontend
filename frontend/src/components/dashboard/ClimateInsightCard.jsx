// The two figures lead, because they are the facts a farmer came for: how much rain fell and how
// hot it was. Trends follow as one compact row each — an arrow and the two endpoints — rather
// than a sentence, since the chart alongside already draws the same movement and a reader had to
// parse a clause to recover two numbers. The correlation finding closes in one short line.
import { STATUS_COLOR_MAP } from './statusColors.js'

const ARROW = { rising: '↑', falling: '↓', stable: '→' }
const TREND_COLOR = { rising: STATUS_COLOR_MAP.green, falling: STATUS_COLOR_MAP.red, stable: STATUS_COLOR_MAP.gray }

function TrendRow({ label, trend, from, to, unit }) {
  if (trend == null || from == null || to == null) return null
  return (
    <div className="flex items-baseline gap-2 text-sm">
      <span className="text-on-surf-var w-[68px] shrink-0">{label}</span>
      <span className="font-extrabold text-md leading-none" style={{ color: TREND_COLOR[trend] }}>{ARROW[trend]}</span>
      <span className="text-on-surface font-semibold tabular-nums">
        {from.toFixed(1)} → {to.toFixed(1)} <span className="text-2xs text-on-surf-var font-normal">{unit}</span>
      </span>
    </div>
  )
}

export default function ClimateInsightCard({ climate }) {
  if (!climate?.dataAvailable) return null
  const insight = climate.insight

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2.5">ภูมิอากาศ 7 วัน</div>
      {insight ? (
        <>
          <div className="flex gap-6 mb-3">
            <div>
              <div className="text-xl font-extrabold text-primary leading-none tabular-nums">{insight.totalRainMm7d.toFixed(1)}</div>
              <div className="text-2xs text-on-surf-var mt-1">มม. ฝนสะสม</div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-primary leading-none tabular-nums">{insight.avgTempC7d.toFixed(1)}</div>
              <div className="text-2xs text-on-surf-var mt-1">°C เฉลี่ย</div>
            </div>
          </div>

          <div className="flex flex-col gap-1 py-2.5 border-t border-surf-var">
            <TrendRow label="ระดับน้ำ" trend={insight.trend} from={insight.waterFromCm} to={insight.waterToCm} unit="ซม." />
            <TrendRow label="ความชื้นดิน" trend={insight.soilTrend} from={insight.soilFromPct} to={insight.soilToPct} unit="%" />
          </div>

          <div className="text-sm text-on-surface leading-relaxed pt-2.5 border-t border-surf-var">{insight.impactText}</div>
        </>
      ) : (
        <div className="text-sm text-on-surf-var">ข้อมูลยังไม่พอสำหรับวิเคราะห์แนวโน้ม</div>
      )}
      <div className="text-2xs text-on-surf-var mt-2.5 leading-tight">{climate.disclaimer}</div>
    </div>
  )
}
