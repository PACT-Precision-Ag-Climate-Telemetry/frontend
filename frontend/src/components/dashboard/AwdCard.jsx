import { STATUS_COLOR_MAP } from './statusColors.js'

export default function AwdCard({ awd, thresholds, statusColor, statusBg, statusBorder }) {
  const wl = awd.water_level_cm
  const { flood_max, soil_surface, awd_target, critical_dry } = thresholds
  const rangeMin = critical_dry
  const rangeMax = flood_max
  const rangeSpan = rangeMax - rangeMin

  const pct = Math.max(0, Math.min(100, ((rangeMax - wl) / rangeSpan) * 100))
  const marker0Pct = Math.max(0, Math.min(100, ((rangeMax - soil_surface) / rangeSpan) * 100))
  const markerAwdPct = Math.max(0, Math.min(100, ((rangeMax - awd_target) / rangeSpan) * 100))

  return (
    <div className="rounded-3xl p-5 mb-2.5 md:mb-0" style={{ background: statusBg, border: `2px solid ${statusBorder}`, boxShadow: `0 4px 20px ${statusBorder}20` }}>
      {/* The Thai gloss rides along with the acronym rather than living in a help page. This is
          the screen a farmer opens every day, and "AWD" appeared on it eleven times with nothing
          anywhere saying what it stands for. "เปียกสลับแห้ง" is the same wording
          AwdCycleHistory's category labels already use.
          The heading spans the card instead of sharing its row with the status pill — the two
          together no longer fit on one line, and letting the heading wrap beside the pill pushed
          them into each other. */}
      <div className="text-xs font-extrabold tracking-[0.06em] mb-2" style={{ color: statusColor }}>
        ระดับน้ำ AWD <span className="font-bold opacity-90">(เปียกสลับแห้ง)</span>
      </div>
      <div className="flex justify-between items-start mb-3.5">
        <div>
          <div className="flex items-baseline gap-1.5">
            <div className="text-4xl md:text-3xl font-extrabold text-primary leading-none">{wl.toFixed(1)}</div>
            <div className="text-md font-bold text-on-surf-var">ซม.</div>
          </div>
          {awd.distance_to_awd_threshold_cm != null && (
            <div className="text-2xs text-on-surf-var mt-1">
              อีก {awd.distance_to_awd_threshold_cm.toFixed(1)} ซม. ถึงเกณฑ์ AWD
            </div>
          )}
        </div>
        <div className="rounded-2xl px-4 py-1.5 shrink-0 max-w-[45%] text-right" style={{ backgroundColor: statusColor }}>
          <div className="text-sm font-extrabold text-white">{awd.status_label}</div>
        </div>
      </div>
      <div>
      <div className="relative h-2.5 bg-surf-var rounded-[5px] mt-1">
        <div
          className="absolute h-full"
          style={{ left: `${marker0Pct}%`, transform: 'translateX(-50%)', width: '2px', backgroundColor: STATUS_COLOR_MAP.gray, opacity: 0.6 }}
          title="ผิวดิน"
        />
        <div
          className="absolute h-full"
          style={{ left: `${markerAwdPct}%`, transform: 'translateX(-50%)', width: '2px', backgroundColor: STATUS_COLOR_MAP.red, opacity: 0.7 }}
          title="เกณฑ์ AWD"
        />
        <div
          className="absolute h-full rounded-[3px]"
          style={{ left: `${pct}%`, transform: 'translateX(-50%)', width: '4px', backgroundColor: statusColor, boxShadow: `0 0 0 3px white` }}
        />
      </div>
      <div className="flex justify-between text-2xs font-semibold mt-1.5">
        <span style={{ color: STATUS_COLOR_MAP.gray }}>│ ผิวดิน (0)</span>
        <span style={{ color: STATUS_COLOR_MAP.red }}>│ เกณฑ์ AWD ({awd_target})</span>
      </div>
      {awd.water_level_data_quality === 'unconfirmed' && (
        <div className="text-2xs text-on-surf-var mt-2 flex items-center gap-1">
          <span>⚠</span>
          <span>ข้อมูลระดับน้ำยังไม่ยืนยัน</span>
        </div>
      )}
      </div>
    </div>
  )
}
