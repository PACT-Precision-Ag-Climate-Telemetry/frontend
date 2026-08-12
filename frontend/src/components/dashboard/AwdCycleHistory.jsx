import { useState } from 'react'
import { STATUS_COLOR_MAP } from './statusColors.js'

const WATER_CATEGORY_LABELS = {
  multiple_drainage: 'เปียกสลับแห้ง (หลายครั้ง)',
  single_drainage: 'เปียกสลับแห้ง (ครั้งเดียว)',
  continuous_flooding: 'น้ำขังตลอด',
}

export default function AwdCycleHistory({ cycles }) {
  const [expanded, setExpanded] = useState(false)

  if (!cycles || cycles.length === 0) return null

  const formatDate = (iso) => {
    if (!iso) return 'ปัจจุบัน'
    const d = new Date(iso)
    return d.toLocaleDateString('th', { day: 'numeric', month: 'short' })
  }

  return (
    <>
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between text-xs font-extrabold text-primary tracking-[0.06em] my-2 bg-white rounded-[14px] px-4 py-2.5 md:hidden"
        style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}
      >
        <span>ประวัติรอบ AWD</span>
        <span className="text-on-surf-var">{expanded ? '▲' : '▼'}</span>
      </button>
      <div className="hidden md:block text-xs font-extrabold text-primary tracking-[0.06em] mb-2">ประวัติรอบ AWD</div>

      <div className={expanded ? '' : 'hidden md:block'}>
        <div className="bg-white rounded-[20px] p-4 mb-2.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
          {cycles.map((cycle) => {
            const isCompleted = cycle.status === 'completed'
            const categoryLabel = cycle.water_management_category
              ? WATER_CATEGORY_LABELS[cycle.water_management_category] || cycle.water_management_category
              : 'กำลังดำเนินการ'
            const badgeColor = isCompleted && cycle.sf_w_applied != null ? STATUS_COLOR_MAP.green : STATUS_COLOR_MAP.gray
            const badgeBg = isCompleted && cycle.sf_w_applied != null ? '#d4f0e0' : '#f0f0f0'

            return (
              <div key={cycle.id} className="py-2.5 border-b border-surf-var last:border-b-0">
                <div className="flex items-center justify-between mb-1">
                  <div className="text-sm font-extrabold text-on-surface">
                    รอบที่ {cycle.cycle_number} · {formatDate(cycle.start_time)} - {formatDate(cycle.end_time)}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="text-xs text-on-surf-var">
                    {categoryLabel}
                    {cycle.sf_w_applied != null && ` · SFw ${cycle.sf_w_applied}`}
                    {cycle.data_quality_coverage_pct != null && ` · ข้อมูลไม่ยืนยัน ${cycle.data_quality_coverage_pct}%`}
                  </div>
                  <div
                    className="rounded-xl px-2 py-0.5 text-2xs font-extrabold flex items-center gap-1"
                    style={{ background: badgeBg, color: badgeColor }}
                  >
                    {!isCompleted && <span>⚠</span>}
                    {isCompleted ? 'ยืนยันแล้ว' : 'รอข้อมูล'}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
