import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'
import { adminListFarmers, adminListDevices, adminListTelemetry, adminGetThresholds, adminUpdateThresholds } from '../api/client.js'
import DeviceMap from '../components/DeviceMap.jsx'
import AppShell from '../components/layout/AppShell.jsx'
import { STATUS_COLOR_MAP, WATER } from '../components/dashboard/statusColors.js'

const TABS = [
  { key: 'overview', label: 'ภาพรวม' },
  { key: 'map', label: 'แผนที่' },
  { key: 'farmers', label: 'ผู้ใช้' },
  { key: 'telemetry', label: 'ข้อมูล Sensor' },
  { key: 'thresholds', label: 'ตั้งค่าเกณฑ์' },
]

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
    if (tab === 'overview' || tab === 'map') { fetchFarmers(); fetchDevices() }
    if (tab === 'farmers') fetchFarmers()
  }, [tab, fetchFarmers, fetchDevices])

  useEffect(() => { if (tab === 'telemetry') fetchTelemetry() }, [tab, fetchTelemetry])

  const handleLogout = async () => { await logout(); navigate('/login', { replace: true }) }

  if (loading) return <div className="flex items-center justify-center h-screen text-on-surf-var text-sm">กำลังโหลด...</div>

  return (
    <AppShell
      navItems={TABS.map((t) => ({ key: t.key, label: t.label, onClick: () => { setTab(t.key); setError('') } }))}
      activeKey={tab}
     
      footer={
        <>
          <div className="text-xs text-on-surf-var truncate">{user?.name}</div>
          <div className="text-2xs text-on-surf-var truncate">{user?.email}</div>
          <button onClick={handleLogout} className="text-xs font-bold text-error px-3 py-1.5 rounded-xl bg-err-cont mt-1">ออกจากระบบ</button>
        </>
      }
    >
      <div className="flex items-center justify-between px-4 py-3 bg-white border-b-[1.5px] border-surf-var md:hidden">
        <div className="text-lg font-extrabold text-primary">Admin Dashboard</div>
        <button onClick={handleLogout} className="text-xs font-bold text-error px-3 py-1.5 rounded-xl bg-err-cont">ออกจากระบบ</button>
      </div>
      <div className="max-w-[1600px] mx-auto p-4 md:px-7 md:py-8">
        {error && (
          <div className="bg-err-cont border-[1.5px] border-error rounded-2xl p-3.5 mb-3.5 text-sm font-bold text-error">
            {error}<button onClick={() => setError('')} className="ml-2 underline">ปิด</button>
          </div>
        )}
        {tab === 'overview' && (
          <div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              <StatCard label="เกษตรกรทั้งหมด" value={farmers.length} color="#0f5238" />
              <StatCard label="อุปกรณ์ IoT" value={devices.length} color={WATER} />
              <StatCard label="อุปกรณ์ที่ผูกแปลงแล้ว" value={devices.filter((d) => d.plotId).length} color="#1a7a45" />
              <StatCard label="อุปกรณ์ว่าง" value={devices.filter((d) => !d.plotId).length} color={STATUS_COLOR_MAP.orange} />
            </div>
            <div className="bg-white rounded-[20px] p-4" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
              <div className="text-sm font-extrabold text-on-surface mb-2">ข้อมูล Admin</div>
              <div className="text-xs text-on-surf-var"><div>ชื่อ: {user?.name}</div><div>อีเมล: {user?.email}</div></div>
            </div>
          </div>
        )}
        {tab === 'map' && (
          <div>
            <div className="text-xs font-bold text-on-surf-var mb-2">ตำแหน่งอุปกรณ์และแปลงนา ({devices.length} อุปกรณ์)</div>
            <DeviceMap devices={devices} />
          </div>
        )}
        {tab === 'farmers' && (
          <div>
            <div className="text-xs font-bold text-on-surf-var mb-2">ทั้งหมด {farmers.length} เกษตรกร</div>
            {farmers.length === 0 ? (
              <div className="text-center text-on-surf-var text-sm py-8">ไม่มีเกษตรกร</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {farmers.map((f) => (
                  <div key={f.id} className="bg-white rounded-[16px] p-3.5 flex items-center gap-3" style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                    <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center text-primary font-extrabold text-sm shrink-0">{f.name?.[0] || '?'}</div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-on-surface truncate">{f.name}</div>
                      <div className="text-xs text-on-surf-var truncate">{f.email}</div>
                      <div className="text-2xs text-on-surf-var">สมัคร: {new Date(f.createdAt).toLocaleDateString('th')}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {tab === 'thresholds' && <ThresholdEditor />}
        {tab === 'telemetry' && (
          <div>
            <div className="text-xs font-bold text-on-surf-var mb-2">ข้อมูล sensor ล่าสุด ({telemetry.length} รายการ)</div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1">
              {telemetry.map((t) => (
                <div key={t.id} className="flex items-center gap-2 bg-white rounded-lg px-2.5 py-1.5" style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                  <div className="flex-1 min-w-0">
                    <div className="text-2xs text-on-surf-var">{new Date(t.createdAt).toLocaleString('th')}</div>
                    <div className="flex gap-2 text-2xs text-on-surf-var">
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
    </AppShell>
  )
}

const THRESHOLD_FIELDS = [
  { key: 'floodMax', label: 'เกณฑ์น้ำท่วมขัง (floodMax)', hint: 'ซม. เหนือผิวดิน' },
  { key: 'soilSurface', label: 'ผิวดิน (soilSurface)', hint: 'ปกติ = 0' },
  { key: 'awdTarget', label: 'เกณฑ์ AWD (awdTarget)', hint: 'ซม. ใต้ผิวดิน มาตรฐาน = -15' },
  { key: 'criticalDry', label: 'เกณฑ์แห้งวิกฤต (criticalDry)', hint: 'ซม. ใต้ผิวดิน' },
  { key: 'prepareBufferCm', label: 'ระยะเตือนล่วงหน้า (prepareBufferCm)', hint: 'ซม. ก่อนถึงเกณฑ์ AWD ที่จะเริ่มเตือน "ควรเตรียมให้น้ำ"' },
  { key: 'rainEffectivenessK', label: 'สัดส่วนฝนที่กลายเป็นน้ำขัง (k)', hint: '0–1 · FAO ระบุช่วง 0.5–0.8 สำหรับนาข้าว · ขึ้นกับความสูงคันนา' },
  { key: 'boundaryDeviationPct', label: 'เกณฑ์ความต่างของพื้นที่ (boundaryDeviationPct)', hint: '% ที่พื้นที่จากขอบเขตที่วาดต่างจากที่เกษตรกรกรอกได้ ก่อนระบบจะเตือน' },
]

function validateThresholds(v) {
  if (!(v.criticalDry < v.awdTarget && v.awdTarget < v.soilSurface && v.soilSurface < v.floodMax)) {
    return 'ค่าต้องเรียงลำดับ: เกณฑ์แห้งวิกฤต < เกณฑ์ AWD < ผิวดิน < เกณฑ์น้ำท่วมขัง'
  }
  if (!(v.prepareBufferCm > 0)) return 'ระยะเตือนล่วงหน้าต้องมากกว่า 0'
  if (!(v.rainEffectivenessK > 0 && v.rainEffectivenessK <= 1)) return 'ค่า k ต้องอยู่ระหว่าง 0 ถึง 1'
  // Mirrors the server's own bound. A tolerance nothing can exceed is the cross-check deleted,
  // which should be done by removing the warning rather than hiding it behind a large number.
  if (!(v.boundaryDeviationPct > 0 && v.boundaryDeviationPct <= 100)) return 'เกณฑ์ความต่างของพื้นที่ต้องอยู่ระหว่าง 0 ถึง 100 เปอร์เซ็นต์'
  return null
}

function ThresholdEditor() {
  const [values, setValues] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    adminGetThresholds()
      .then((data) => setValues(data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const handleChange = (key, raw) => {
    setSaved(false)
    setValues((prev) => ({ ...prev, [key]: raw === '' ? '' : Number(raw) }))
  }

  const handleSave = async () => {
    setError('')
    setSaved(false)
    const validationError = validateThresholds(values)
    if (validationError) { setError(validationError); return }
    setSaving(true)
    try {
      const data = await adminUpdateThresholds(values)
      setValues(data)
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="text-center text-on-surf-var text-sm py-8">กำลังโหลด...</div>
  if (!values) return null

  return (
    <div>
      <div className="text-xs font-bold text-on-surf-var mb-3 max-w-3xl">
        ค่าเหล่านี้ใช้คำนวณหมวดหมู่การจัดการน้ำ (เครดิต) และคำแนะนำการให้น้ำทั้งระบบ — แก้ด้วยความระมัดระวัง
      </div>
      {error && (
        <div className="bg-err-cont border-[1.5px] border-error rounded-2xl p-3.5 mb-3.5 text-sm font-bold text-error">{error}</div>
      )}
      {saved && (
        <div className="bg-suc-cont border-[1.5px] border-success rounded-2xl p-3.5 mb-3.5 text-sm font-bold text-success">บันทึกเกณฑ์สำเร็จ</div>
      )}
      {/* A grid, not a stack. Eight number fields in a single 448px column left two thirds of the
          page empty beside them and pushed the save button below the fold on a laptop. */}
      <div className="bg-white rounded-[20px] p-5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        {THRESHOLD_FIELDS.map((f) => (
          <div key={f.key}>
            <label className="text-xs font-bold text-on-surface mb-1 block">{f.label}</label>
            <input
              type="number"
              step="0.1"
              value={values[f.key] ?? ''}
              onChange={(e) => handleChange(f.key, e.target.value)}
              className="w-full h-11 px-3 rounded-xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="text-2xs text-on-surf-var mt-1">{f.hint}</div>
          </div>
        ))}
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full sm:w-56 sm:ml-auto sm:block h-11 rounded-2xl bg-primary text-white text-sm font-extrabold cursor-pointer disabled:opacity-50 mt-5"
        >
          {saving ? 'กำลังบันทึก...' : 'บันทึกเกณฑ์'}
        </button>
      </div>
    </div>
  )
}

function StatCard({ label, value, color }) {
  return (
    <div className="bg-white rounded-[20px] p-4" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-3xl font-extrabold leading-none" style={{ color }}>{value}</div>
      <div className="text-xs font-bold text-on-surf-var mt-1">{label}</div>
    </div>
  )
}
