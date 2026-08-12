import { useState } from 'react'
import { STATUS_COLOR_MAP, STATUS_BG_MAP } from './statusColors.js'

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

export default function AdvisoryCard({ advisory }) {
  const [expanded, setExpanded] = useState(false)
  if (!advisory) return null

  const colorKey = ADVISORY_COLOR_KEY[advisory.action] || 'gray'
  const color = STATUS_COLOR_MAP[colorKey]
  const bg = STATUS_BG_MAP[colorKey]
  const label = ADVISORY_LABELS[advisory.action] || advisory.action

  return (
    <div className="rounded-3xl p-5 mb-2.5 md:mb-0 flex-1 flex flex-col justify-between" style={{ background: bg, border: `2px solid ${color}`, boxShadow: `0 4px 20px ${color}20` }}>
      <div>
        <div className="text-xs font-extrabold tracking-[0.06em] mb-2" style={{ color }}>คำแนะนำการให้น้ำ</div>
        <div className="inline-block rounded-2xl px-4 py-1.5 mb-2" style={{ backgroundColor: color }}>
          <div className="text-sm font-extrabold text-white">{label}</div>
        </div>
        <div className="text-sm text-on-surface leading-relaxed">{advisory.reasonText}</div>
      </div>

      {advisory.variablesUsed?.length > 0 && (
        <div>
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-2xs font-bold mt-1 min-h-[44px] underline cursor-pointer bg-transparent border-none px-0 py-2"
            style={{ color }}
          >
            {expanded ? 'ซ่อนเหตุผล ▲' : 'ดูเหตุผล ▼'}
          </button>
          {expanded && (
            <div className="mt-2 pt-2 border-t" style={{ borderColor: `${color}30` }}>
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
