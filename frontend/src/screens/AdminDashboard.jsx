import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

// โครงหน้าจอเปล่า — สถิติ/รายชื่อ/ข้อมูล sensor เป็น placeholder เพื่อดู layout เท่านั้น
const PLACEHOLDER_STATS = {
  total_farmers: 3,
  total_plots: 5,
  active_plots: 4,
  total_devices: 4,
  total_telemetry: 1083,
  total_seasons: 6,
  total_alerts: 11,
}

const PLACEHOLDER_FARMERS = [
  { id: 1, first_name: 'สมชาย', last_name: 'ใจดี', email: 'somchai@example.com', username: null, created_at: '2026-07-13T10:00:00Z' },
  { id: 2, first_name: 'สมหญิง', last_name: 'รักนา', email: null, username: 'somying', created_at: '2026-07-10T10:00:00Z' },
]

const PLACEHOLDER_TELEMETRY_BY_FARMER = [
  {
    farmer_id: 1,
    farmer_name: 'สมชาย ใจดี',
    device_ids: ['ACU-LKB-0001'],
    devices: [{ device_id: 'ACU-LKB-0001', telemetry_count: 361 }],
    telemetry_count: 361,
    plot_count: 1,
  },
]

const PLACEHOLDER_TELEMETRY = [
  { id: 1020, timestamp: '2026-07-13T15:30:00Z', co2_ppm: 412, ch4_ppm: 2.4, water_level_cm: 3.2 },
]

export default function AdminDashboard() {
  const navigate = useNavigate()
  const farmer = { first_name: 'แอดมิน', last_name: 'ระบบ', username: 'admin' }

  const [tab, setTab] = useState('overview') // overview | farmers | telemetry
  const [stats] = useState(PLACEHOLDER_STATS)
  const [farmers, setFarmers] = useState(PLACEHOLDER_FARMERS)
  const [telemetryByFarmer, setTelemetryByFarmer] = useState(PLACEHOLDER_TELEMETRY_BY_FARMER)
  const [expandedFarmer, setExpandedFarmer] = useState(null)
  const [farmerTelemetry, setFarmerTelemetry] = useState(PLACEHOLDER_TELEMETRY)
  const [confirmDelete, setConfirmDelete] = useState(null) // { type, id, name, count }

  const handleDelete = () => {
    if (!confirmDelete) return
    if (confirmDelete.type === 'farmer') {
      setFarmers(farmers.filter(f => f.id !== confirmDelete.id))
      setTelemetryByFarmer(telemetryByFarmer.filter(tf => tf.farmer_id !== confirmDelete.id))
    } else if (confirmDelete.type === 'telemetry') {
      setFarmerTelemetry(farmerTelemetry.filter(t => t.id !== confirmDelete.id))
    } else if (confirmDelete.type === 'telemetry-farmer') {
      setExpandedFarmer(null)
      setFarmerTelemetry([])
      setTelemetryByFarmer(telemetryByFarmer.map(tf => tf.farmer_id === confirmDelete.id ? { ...tf, telemetry_count: 0, devices: tf.devices.map(d => ({ ...d, telemetry_count: 0 })) } : tf))
    }
    setConfirmDelete(null)
  }

  const handleLogout = () => {
    navigate('/login', { replace: true })
  }

  const handleExpandFarmer = (farmerId) => {
    if (expandedFarmer === farmerId) {
      setExpandedFarmer(null)
      return
    }
    setExpandedFarmer(farmerId)
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      {/* Header */}
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-[19px] font-extrabold text-primary">Admin Dashboard</div>
        <button
          onClick={handleLogout}
          className="text-xs font-bold text-error px-3 py-1.5 rounded-xl bg-err-cont"
        >
          ออกจากระบบ
        </button>
      </div>

      <div className="scroll-area">
        {/* Tabs */}
        <div className="flex gap-2 p-3.5 pb-0">
          {[
            { key: 'overview', label: 'ภาพรวม' },
            { key: 'farmers', label: 'ผู้ใช้' },
            { key: 'telemetry', label: 'ข้อมูล Sensor' },
          ].map(t => (
            <button
              key={t.key}
              onClick={() => { setTab(t.key); setExpandedFarmer(null) }}
              className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
              style={{
                background: tab === t.key ? '#0f5238' : 'transparent',
                color: tab === t.key ? 'white' : '#0f5238',
                border: tab === t.key ? 'none' : '2px solid #0f5238',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-3.5">
          {/* Overview Tab */}
          {tab === 'overview' && stats && (
            <div>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <StatCard label="เกษตรกรทั้งหมด" value={stats.total_farmers} color="#0f5238" />
                <StatCard label="แปลงนาทั้งหมด" value={stats.total_plots} color="#1a7a45" />
                <StatCard label="แปลงนาที่ใช้งาน" value={stats.active_plots} color="#2d6a4f" />
                <StatCard label="อุปกรณ์ IoT" value={stats.total_devices} color="#0ea5e9" />
                <StatCard label="ข้อมูล Sensor" value={stats.total_telemetry} color="#f59e0b" />
                <StatCard label="ฤดูกาล" value={stats.total_seasons} color="#8b5cf6" />
                <StatCard label="การแจ้งเตือน" value={stats.total_alerts} color="#e65100" />
              </div>

              <div className="bg-white rounded-[20px] p-4" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
                <div className="text-sm font-extrabold text-on-surface mb-2">ข้อมูล Admin</div>
                <div className="text-xs text-on-surf-var">
                  <div>ชื่อ: {farmer.first_name} {farmer.last_name}</div>
                  <div>Username: {farmer.username}</div>
                </div>
              </div>
            </div>
          )}

          {/* Farmers Tab */}
          {tab === 'farmers' && (
            <div>
              <div className="text-xs font-bold text-on-surf-var mb-2">
                ทั้งหมด {farmers.length} เกษตรกร
              </div>
              {farmers.length === 0 ? (
                <div className="text-center text-on-surf-var text-sm py-8">ไม่มีเกษตรกร</div>
              ) : (
                <div className="space-y-2">
                  {farmers.map(f => (
                    <div key={f.id} className="bg-white rounded-[16px] p-3.5 flex items-center gap-3" style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                      <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center text-primary font-extrabold text-sm shrink-0">
                        {f.first_name?.[0] || f.username?.[0] || '?'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-on-surface truncate">
                          {f.first_name} {f.last_name}
                        </div>
                        <div className="text-[11px] text-on-surf-var truncate">
                          {f.email || f.username || `ID: ${f.id}`}
                        </div>
                        <div className="text-[10px] text-on-surf-var">
                          สมัคร: {new Date(f.created_at).toLocaleDateString('th')}
                        </div>
                      </div>
                      <button
                        onClick={() => setConfirmDelete({ type: 'farmer', id: f.id, name: `${f.first_name} ${f.last_name}` })}
                        className="shrink-0 px-3 h-9 rounded-xl bg-err-cont text-error font-bold text-xs cursor-pointer"
                      >
                        ลบ
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="text-[10px] text-on-surf-var mt-3 text-center">
                * การลบเกษตรกรจะลบข้อมูล sensor และแปลงนาที่เกี่ยวข้องทั้งหมดด้วย
              </div>
            </div>
          )}

          {/* Telemetry Tab — grouped by farmer */}
          {tab === 'telemetry' && (
            <div>
              <div className="text-xs font-bold text-on-surf-var mb-2">
                ข้อมูล sensor แยกตามผู้ใช้ ({telemetryByFarmer.length} คน)
              </div>
              {telemetryByFarmer.length === 0 ? (
                <div className="text-center text-on-surf-var text-sm py-8">ไม่มีข้อมูล sensor</div>
              ) : (
                <div className="space-y-2">
                  {telemetryByFarmer.map(tf => (
                    <div key={tf.farmer_id} className="bg-white rounded-[16px] overflow-hidden" style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                      {/* Farmer header row */}
                      <div
                        className="p-3.5 flex items-center gap-3 cursor-pointer"
                        onClick={() => handleExpandFarmer(tf.farmer_id)}
                      >
                        <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center text-primary font-extrabold text-sm shrink-0">
                          {tf.farmer_name?.[0] || '?'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-on-surface truncate">
                            {tf.farmer_name}
                          </div>
                          <div className="text-[11px] text-on-surf-var">
                            {tf.plot_count} แปลง • {tf.devices.length} อุปกรณ์ • {tf.telemetry_count} รายการ sensor
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {tf.telemetry_count > 0 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                setConfirmDelete({
                                  type: 'telemetry-farmer',
                                  id: tf.farmer_id,
                                  name: tf.farmer_name,
                                  count: tf.telemetry_count,
                                })
                              }}
                              className="px-3 h-9 rounded-xl bg-err-cont text-error font-bold text-xs cursor-pointer"
                            >
                              ลบทั้งหมด
                            </button>
                          )}
                          <span className="text-on-surf-var text-xs">
                            {expandedFarmer === tf.farmer_id ? '▼' : '▶'}
                          </span>
                        </div>
                      </div>

                      {/* Expanded: show devices + telemetry */}
                      {expandedFarmer === tf.farmer_id && (
                        <div className="border-t border-surf-var">
                          {tf.devices.length > 0 ? (
                            <div className="p-3 space-y-1.5">
                              {tf.devices.map(dev => (
                                <div key={dev.device_id} className="flex items-center justify-between bg-primary-light rounded-xl px-3 py-2">
                                  <div className="text-xs font-bold text-primary">{dev.device_id}</div>
                                  <div className="text-[10px] text-on-surf-var">{dev.telemetry_count} รายการ</div>
                                </div>
                              ))}

                              <div className="pt-2">
                                <div className="text-[10px] font-bold text-on-surf-var mb-1.5">
                                  รายการ sensor ล่าสุด ({farmerTelemetry.length}):
                                </div>
                                {farmerTelemetry.length === 0 ? (
                                  <div className="text-[11px] text-on-surf-var text-center py-2">ไม่มีข้อมูล</div>
                                ) : (
                                  <div className="space-y-1 max-h-[200px] overflow-y-auto">
                                    {farmerTelemetry.map(t => (
                                      <div key={t.id} className="flex items-center gap-2 bg-surface rounded-lg px-2.5 py-1.5">
                                        <div className="flex-1 min-w-0">
                                          <div className="text-[10px] text-on-surf-var">
                                            {new Date(t.timestamp).toLocaleString('th')}
                                          </div>
                                          <div className="flex gap-2 text-[10px] text-on-surf-var">
                                            {t.co2_ppm != null && <span>CO₂: {t.co2_ppm}</span>}
                                            {t.ch4_ppm != null && <span>CH₄: {t.ch4_ppm}</span>}
                                            {t.water_level_cm != null && <span>น้ำ: {t.water_level_cm}cm</span>}
                                          </div>
                                        </div>
                                        <button
                                          onClick={() => setConfirmDelete({ type: 'telemetry', id: t.id, name: `sensor #${t.id}` })}
                                          className="shrink-0 w-7 h-7 rounded-lg bg-err-cont text-error font-bold text-[10px] cursor-pointer"
                                        >
                                          ลบ
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="p-3 text-center text-[11px] text-on-surf-var">
                              ไม่มีอุปกรณ์ IoT ผูกกับเกษตรกรนี้
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation modal */}
      {confirmDelete && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setConfirmDelete(null)}>
          <div className="bg-white rounded-3xl p-6 mx-6 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <div className="text-lg font-extrabold text-error mb-2">ยืนยันการลบ</div>
            <div className="text-sm text-on-surf-var mb-4">
              {confirmDelete.type === 'farmer' && (
                <>ต้องการลบ <strong>{confirmDelete.name}</strong> ใช่หรือไม่?<br />ข้อมูล sensor และแปลงนาที่เกี่ยวข้องจะถูกลบทั้งหมด ไม่สามารถย้อนกลับได้</>
              )}
              {confirmDelete.type === 'telemetry' && (
                <>ต้องการลบ <strong>{confirmDelete.name}</strong> ใช่หรือไม่?</>
              )}
              {confirmDelete.type === 'telemetry-farmer' && (
                <>ต้องการลบข้อมูล sensor ทั้งหมด <strong>{confirmDelete.count} รายการ</strong> ของ <strong>{confirmDelete.name}</strong> ใช่หรือไม่?<br />ไม่สามารถย้อนกลับได้</>
              )}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="flex-1 h-[48px] rounded-2xl border-2 border-surf-var text-on-surf-var font-bold text-sm cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                onClick={handleDelete}
                className="flex-1 h-[48px] rounded-2xl bg-error text-white font-bold text-sm cursor-pointer"
              >
                ลบ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, color }) {
  return (
    <div className="bg-white rounded-[20px] p-4" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-[28px] font-extrabold leading-none" style={{ color }}>{value}</div>
      <div className="text-[11px] font-bold text-on-surf-var mt-1">{label}</div>
    </div>
  )
}
