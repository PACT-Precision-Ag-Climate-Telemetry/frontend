import { STATUS_COLOR_MAP } from './statusColors.js'

export default function AlertsList({ alerts }) {
  if (!alerts || alerts.length === 0) return null
  return (
    <>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1">การแจ้งเตือน</div>
      {alerts.map((a) => (
        <div key={a.id} className="bg-white rounded-[14px] p-3 mb-2 flex items-center gap-3" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
          <div className="w-2 h-2 rounded-full shrink-0" style={{ background: a.severity === 'critical' ? STATUS_COLOR_MAP.orange : STATUS_COLOR_MAP.yellow }} />
          <div className="flex-1 text-xs text-on-surf-var">{a.message}</div>
          <div className="text-2xs text-on-surf-var">{new Date(a.created_at).toLocaleDateString('th')}</div>
        </div>
      ))}
    </>
  )
}
