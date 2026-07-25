import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'
import { adminListFarmers, adminListDevices, adminListTelemetry } from '../api/client.js'

export default function AdminDashboard() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const [tab, setTab] = useState('overview')
  const [farmers, setFarmers] = useState([])
  const [devices, setDevices] = useState([])
  const [telemetry, setTelemetry] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchFarmers = useCallback(async () => {
    try { setFarmers(await adminListFarmers()) } catch (err) { setError(err.message) }
  }, [])
  const fetchDevices = useCallback(async () => {
    try { setDevices(await adminListDevices()) } catch (err) { setError(err.message) }
  }, [])
  const fetchTelemetry = useCallback(async () => {
    try { setTelemetry(await adminListTelemetry(0, 50)) } catch (err) { setError(err.message) }
  }, [])

  useEffect(() => {
    async function init() {
      setLoading(true)
      await Promise.all([fetchFarmers(), fetchDevices()])
      setLoading(false)
    }
    init()
  }, [fetchFarmers, fetchDevices])

  useEffect(() => {
    if (tab === 'overview') { fetchFarmers(); fetchDevices() }
    if (tab === 'farmers') fetchFarmers()
  }, [tab, fetchFarmers, fetchDevices])

  useEffect(() => { if (tab === 'telemetry') fetchTelemetry() }, [tab, fetchTelemetry])

  const handleLogout = async () => { await logout(); navigate('/login', { replace: true }) }

  if (loading) return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลด...</div>

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-[19px] font-extrabold text-primary">Admin Dashboard</div>
        <button onClick={handleLogout} className="text-xs font-bold text-error px-3 py-1.5 rounded-xl bg-err-cont">ออกจากระบบ</button>
      </div>

      <div className="scroll-area">
        {error && (
          <div className="bg-err-cont border-[1.5px] border-error rounded-2xl p-3.5 m-3.5 text-sm font-bold text-error">
            {error}<button onClick={() => setError('')} className="ml-2 underline">ปิด</button>
          </div>
        )}

        <div className="flex gap-2 p-3.5 pb-0">
          {[{ key: 'overview', label: 'ภาพรวม' }, { key: 'farmers', label: 'ผู้ใช้' }, { key: 'telemetry', label: 'ข้อมูล Sensor' }].map((t) => (
            <button key={t.key} onClick={() => { setTab(t.key); setError('') }}
              className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
              style={{ background: tab === t.key ? '#0f5238' : 'transparent', color: tab === t.key ? 'white' : '#0f5238', border: tab === t.key ? 'none' : '2px solid #0f5238' }}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-3.5">
          {tab === 'overview' && (
            <div>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <StatCard label="เกษตรกรทั้งหมด" value={farmers.length} color="#0f5238" />
                <StatCard label="อุปกรณ์ IoT" value={devices.length} color="#0ea5e9" />
              </div>
              <div className="bg-white rounded-[20px] p-4" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
                <div className="text-sm font-extrabold text-on-surface mb-2">ข้อมูล Admin</div>
                <div className="text-xs text-on-surf-var"><div>ชื่อ: {user?.name}</div><div>อีเมล: {user?.email}</div></div>
              </div>
            </div>
          )}

          {tab === 'farmers' && (
            <div>
              <div className="text-xs font-bold text-on-surf-var mb-2">ทั้งหมด {farmers.length} เกษตรกร</div>
              {farmers.length === 0 ? (
                <div className="text-center text-on-surf-var text-sm py-8">ไม่มีเกษตรกร</div>
              ) : (
                <div className="space-y-2">
                  {farmers.map((f) => (
                    <div key={f.id} className="bg-white rounded-[16px] p-3.5 flex items-center gap-3" style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                      <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center text-primary font-extrabold text-sm shrink-0">{f.name?.[0] || '?'}</div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-on-surface truncate">{f.name}</div>
                        <div className="text-[11px] text-on-surf-var truncate">{f.email}</div>
                        <div className="text-[10px] text-on-surf-var">สมัคร: {new Date(f.createdAt).toLocaleDateString('th')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'telemetry' && (
            <div>
              <div className="text-xs font-bold text-on-surf-var mb-2">ข้อมูล sensor ล่าสุด ({telemetry.length} รายการ)</div>
              <div className="space-y-1">
                {telemetry.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 bg-white rounded-lg px-2.5 py-1.5" style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] text-on-surf-var">{new Date(t.createdAt).toLocaleString('th')}</div>
                      <div className="flex gap-2 text-[10px] text-on-surf-var">
                        {t.carbonDioxideLevel != null && <span>CO₂: {t.carbonDioxideLevel.toFixed(0)}</span>}
                        {t.methaneLevel != null && <span>CH₄: {t.methaneLevel.toFixed(1)}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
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
