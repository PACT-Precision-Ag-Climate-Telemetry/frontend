import { buildLiveTelemetryView, liveConnectionState } from './liveTelemetryViewModel.js'
import { STATUS_BG_MAP, STATUS_COLOR_MAP, WATER_STRONG } from './statusColors.js'

const STATE_META = {
  reporting: {
    label: 'กำลังส่งข้อมูล',
    color: STATUS_COLOR_MAP.green,
    background: STATUS_BG_MAP.green,
  },
  waiting: {
    label: 'รอข้อมูลจากเซนเซอร์',
    color: STATUS_COLOR_MAP.gray,
    background: STATUS_BG_MAP.gray,
  },
  unavailable: {
    label: 'ไม่มีข้อมูล',
    color: STATUS_COLOR_MAP.gray,
    background: STATUS_BG_MAP.gray,
  },
}

function EmptyPanel({ loading, error, onRefresh }) {
  return (
    <section className="rounded-[22px] border border-outline-var bg-white p-4 shadow-[0_2px_12px_rgba(0,0,0,.06)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-extrabold text-on-surface">ข้อมูลสดจากอุปกรณ์</div>
          <div className="mt-1 text-xs text-on-surf-var">
            {loading ? 'กำลังเชื่อมต่ออุปกรณ์...' : (error || 'ยังไม่มีข้อมูลจากอุปกรณ์')}
          </div>
        </div>
        <RefreshButton loading={loading} onRefresh={onRefresh} />
      </div>
    </section>
  )
}

function RefreshButton({ loading, onRefresh }) {
  return (
    <button
      type="button"
      onClick={onRefresh}
      disabled={loading}
      className="min-h-[44px] shrink-0 rounded-2xl border border-primary/20 bg-primary-light px-3 text-xs font-extrabold text-primary transition-colors hover:bg-on-primary-cont disabled:cursor-wait disabled:opacity-60"
    >
      {loading ? 'กำลังโหลด' : 'รีเฟรช'}
    </button>
  )
}

function SensorCard({ sensor }) {
  const state = STATE_META[sensor.state]
  const isWater = sensor.key === 'waterDepth'

  return (
    <article className="relative min-w-0 overflow-hidden rounded-[18px] border border-outline-var bg-white p-3.5">
      <div
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: isWater ? WATER_STRONG : state.color }}
      />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-2xs font-bold text-on-surf-var">{sensor.label}</div>
        <span
          className="mt-0.5 h-2 w-2 shrink-0 rounded-full"
          style={{ background: state.color }}
          aria-hidden="true"
        />
      </div>

      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="truncate text-2xl font-extrabold leading-none text-on-surface tabular-nums">
          {sensor.value}
        </span>
        <span className="text-2xs font-bold text-on-surf-var">{sensor.unit}</span>
      </div>

      {sensor.derived && (
        <div className="mt-2 rounded-xl bg-sky-50 px-2.5 py-1.5 text-2xs font-extrabold text-sky-800">
          {sensor.derived}
        </div>
      )}
      {sensor.detail && <div className="mt-1.5 text-2xs text-on-surf-var">{sensor.detail}</div>}

      <div
        className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-xl px-2 py-1 text-[10px] font-extrabold leading-tight"
        style={{ color: state.color, background: state.background }}
      >
        <span className="truncate">{state.label}</span>
      </div>

      {sensor.supplementary && (
        <div className="mt-2 border-t border-surf-var pt-2 text-[10px] font-bold leading-tight text-[#8a5306]">
          ข้อมูลเสริม · ไม่ใช้คำนวณเครดิต
        </div>
      )}
    </article>
  )
}

export default function LiveTelemetryPanel({ data, loading, error, onRefresh }) {
  if (!data?.reading) {
    return <EmptyPanel loading={loading} error={error} onRefresh={onRefresh} />
  }

  const view = buildLiveTelemetryView(data.reading)
  const connection = liveConnectionState({ hasReading: true, error, loading })
  const connectionLabel = connection === 'stale'
    ? 'ข้อมูลล่าสุดที่บันทึกไว้'
    : connection === 'refreshing' ? 'กำลังรีเฟรช' : 'เชื่อมต่อ API แล้ว'

  return (
    <section className="overflow-hidden rounded-[22px] border border-outline-var bg-white shadow-[0_2px_12px_rgba(0,0,0,.06)]">
      <div className="border-b border-surf-var bg-[linear-gradient(135deg,#f8fffb,#edf8f2)] p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-on-surface">ข้อมูลสดจากอุปกรณ์</h2>
              <span className={`inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-[10px] font-extrabold ${connection === 'stale' ? 'bg-warn-bg text-[#8a5306]' : 'bg-suc-cont text-success'}`}>
                <span className={connection === 'connected' ? 'live-dot' : 'h-2 w-2 rounded-full bg-current opacity-70'} /> {connectionLabel}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-2xs text-on-surf-var">
              <span className="font-bold">{data.deviceId}</span>
              <span>อัปเดต {view.updatedAtLabel}</span>
            </div>
          </div>
          <RefreshButton loading={loading} onRefresh={onRefresh} />
        </div>
        {error && (
          <div className="mt-3 rounded-xl border border-warn-border bg-warn-bg px-3 py-2 text-2xs font-bold text-[#8a5306]">
            แสดงค่าล่าสุดที่ได้รับ · รีเฟรชไม่สำเร็จ: {error}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 p-3.5 lg:grid-cols-4">
        {view.cards.map((sensor) => <SensorCard key={sensor.key} sensor={sensor} />)}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surf-var bg-surface px-4 py-2.5 text-2xs text-on-surf-var">
        <span>ค่าตาม API โดยตรง · ศูนย์หมายถึงเซนเซอร์ยังไม่ส่งข้อมูล</span>
        <span className="font-bold tabular-nums">
          status {String(view.deviceStatus ?? '—')} · error {String(view.deviceError ?? '—')}
        </span>
      </div>
    </section>
  )
}
