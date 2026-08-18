import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomNav from '../components/ui/BottomNav.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import AppShell from '../components/layout/AppShell.jsx'
import BoundaryEditor from '../components/BoundaryEditor.jsx'
import { savePlotBoundary, clearPlotBoundary } from '../api/client.js'
import { STATUS_COLOR_MAP, STATUS_BG_MAP } from '../components/dashboard/statusColors.js'

const waterLabels = { irr: 'น้ำคลอง', rain: 'น้ำฝน', pump: 'สูบน้ำเอง' }
const plantLabels = { transplant: 'ปักดำ', direct: 'หว่านน้ำตม' }

const NAV_ITEMS = (navigate) => [
  { key: 'dashboard', label: 'หน้าหลัก', onClick: () => navigate('/select-plot') },
  { key: 'milestones', label: 'การเจริญเติบโต', onClick: () => navigate('/milestones') },
  { key: 'my-plots', label: 'แปลงของฉัน', onClick: () => navigate('/my-plots') },
]

export default function ScreenS8({ showToast }) {
  const navigate = useNavigate()
  const { plots, user, currentPlotId, logout, refreshPlots } = useAuth()
  const [selectedPlot, setSelectedPlot] = useState(null)

  useEffect(() => {
    if (plots.length > 0) setSelectedPlot(plots.find((p) => p.id === currentPlotId) || plots[0])
  }, [plots, currentPlotId])

  useEffect(() => { refreshPlots() }, [refreshPlots])

  if (!selectedPlot) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="my-plots" brandTitle="AgriCarbon" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลดข้อมูล...</div>
          <BottomNav active="my-plots" />
        </div>
      </AppShell>
    )
  }

  const plot = selectedPlot
  // Falls through to the email rather than to nothing: accounts that skipped the optional name
  // at signup have none, and a profile card with an empty heading reads as a loading failure.
  const farmerName = user?.name || user?.email || ''

  return (
    <AppShell navItems={NAV_ITEMS(navigate)} activeKey="my-plots" brandTitle="AgriCarbon" showMobileNav={false}>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
        <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50 md:hidden" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-lg font-extrabold text-primary">AgriCarbon</div>
        <div className="text-xs font-bold text-on-surf-var truncate max-w-[45%] text-right">{plot.plotName}</div>
      </div>

      <div className="scroll-area">
        <div className="p-4 pb-4 md:max-w-2xl md:w-full md:mx-auto md:pt-8">
          <ProfileCard name={farmerName} plotId={plot.id} />

          {plots.length > 1 && (
            <div className="flex gap-2 mb-3.5 overflow-x-auto">
              {plots.map((p) => (
                <button key={p.id} onClick={() => setSelectedPlot(p)}
                  className="shrink-0 px-4 py-2 rounded-2xl text-sm font-bold cursor-pointer"
                  style={{ background: selectedPlot?.id === p.id ? '#0f5238' : '#e2f5eb', color: selectedPlot?.id === p.id ? 'white' : '#0f5238', border: selectedPlot?.id === p.id ? 'none' : '1px solid #0f5238' }}>
                  {p.plotName}
                </button>
              ))}
            </div>
          )}

          <div className="bg-white rounded-[20px] p-4 mb-3.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
            <div className="grid grid-cols-2 gap-3">
              <InfoTile value={plot.areaRai} label="ไร่" />
              <InfoTile value={plot.riceVariety} label="สายพันธุ์" />
            </div>
          </div>

          {/* Directly under the ไร่ tile it corroborates. The two numbers belong beside each
              other: one is what the farmer declared, the other is what they can show for it. */}
          <BoundarySection plot={plot} showToast={showToast} onChanged={refreshPlots} />

          <StandardsCard plot={{
            device_id: plot.deviceId, area_rai: plot.areaRai, rice_variety: plot.riceVariety, status: plot.status,
          }} />

          <button onClick={() => navigate('/register/step-1')} className="w-full h-[52px] rounded-[26px] bg-white text-primary text-base font-extrabold cursor-pointer mb-3" style={{ border: '2.5px solid #0f5238' }}>แก้ไขข้อมูล</button>
          <button onClick={async () => { await logout(); navigate('/login', { replace: true }) }} className="w-full h-[52px] rounded-[26px] bg-err-cont text-error text-base font-extrabold cursor-pointer" style={{ border: `2.5px solid ${STATUS_COLOR_MAP.orange}` }}>ออกจากระบบ</button>
        </div>
      </div>

      <BottomNav active="my-plots" />
    </div>
    </AppShell>
  )
}

// The farmer's own outline of the field: evidence for the MRV record and a check on the ไร่ figure
// above, never a replacement for it. The credit calculation reads areaRai and only areaRai.
//
// The map is not rendered until they ask for it. Seeing the saved shape is the dashboard's job;
// this screen is where it gets drawn, and loading 50 kB of Leaflet on every visit to แปลงของฉัน to
// show a polygon nobody came here to look at would undo the bundle work outright.
function BoundarySection({ plot, showToast, onChanged }) {
  const [editing, setEditing] = useState(false)
  const b = plot.boundary

  async function handleSave(geoJson) {
    const saved = await savePlotBoundary(plot.id, geoJson)
    await onChanged()
    setEditing(false)
    showToast?.(`บันทึกขอบเขตแล้ว ${saved.areaRai} ไร่`)
  }

  async function handleClear() {
    await clearPlotBoundary(plot.id)
    await onChanged()
    setEditing(false)
    showToast?.('ลบขอบเขตแล้ว')
  }

  return (
    <div className="bg-white rounded-[20px] p-4 mb-3.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="text-sm font-extrabold text-on-surface">ขอบเขตแปลง</div>
        {!editing && (
          <button onClick={() => setEditing(true)} className="min-h-[44px] px-4 text-sm font-extrabold text-primary underline underline-offset-4">
            {b ? 'แก้ไข' : 'วาดขอบเขต'}
          </button>
        )}
      </div>

      {editing ? (
        <>
          <BoundaryEditor
            device={plot.device}
            initialGeoJson={b?.geoJson ?? null}
            declaredAreaRai={plot.areaRai}
            maxDeviationPct={b?.maxDeviationPct ?? 10}
            onSave={handleSave}
            onClear={handleClear}
          />
          <button onClick={() => setEditing(false)} className="w-full min-h-[44px] mt-2 text-sm font-bold text-on-surf-var">
            ยกเลิก
          </button>
        </>
      ) : b ? (
        <BoundarySummary boundary={b} declaredAreaRai={plot.areaRai} />
      ) : (
        <div className="text-sm text-on-surf-var">
          ยังไม่ได้วาด — ขอบเขตที่วาดไว้ใช้เป็นหลักฐานประกอบการตรวจสอบ ไม่ได้ใช้คำนวณเครดิต
        </div>
      )}
    </div>
  )
}

function BoundarySummary({ boundary, declaredAreaRai }) {
  const exceeds = boundary.exceedsThreshold
  const dev = boundary.deviationPct

  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-extrabold text-primary tabular-nums leading-none">{boundary.areaRai}</span>
        <span className="text-2xs text-on-surf-var">ไร่จากรูปที่วาด · กรอกไว้ {declaredAreaRai} ไร่</span>
      </div>

      {dev != null && (
        <div
          className="inline-flex items-center rounded-2xl px-3 py-1.5 mt-2 text-2xs font-extrabold"
          style={{
            color: exceeds ? STATUS_COLOR_MAP.orange : STATUS_COLOR_MAP.green,
            background: exceeds ? STATUS_BG_MAP.orange : STATUS_BG_MAP.green,
          }}
        >
          {exceeds
            ? `ต่างกัน ${dev > 0 ? '+' : ''}${dev.toFixed(0)}% — ตรวจสอบว่าเลขไหนถูก`
            : 'ตรงกับที่กรอกไว้'}
        </div>
      )}

      {/* Only when we actually checked. sensorInside is null for a device with no coordinates,
          and accusing a farmer of a bad drawing over an unlocated device would be the wrong
          conversation entirely. */}
      {boundary.sensorInside === false && (
        <div className="text-2xs mt-2" style={{ color: STATUS_COLOR_MAP.orange }}>
          หมุดเซ็นเซอร์อยู่นอกขอบเขตที่วาด — เซ็นเซอร์ควรอยู่ในแปลงที่วัด
        </div>
      )}
    </div>
  )
}

function ProfileCard({ name, plotId }) {
  return (
    <div className="rounded-3xl p-6 mb-3.5 text-center" style={{ background: 'linear-gradient(135deg, #1a6b47, #0f5238)' }}>
      <div className="text-xl font-extrabold text-white">{name}</div>
      {/* Labelled, the way ScreenS5 labels the same string when it first shows it at
          registration. Unlabelled it was a bare "AGC-utc7" under the farmer's email — a code with
          no stated purpose, which reads as a device serial rather than the plot reference it is. */}
      <div className="inline-block bg-white/15 rounded-[20px] px-3.5 py-1 text-xs font-extrabold text-white/90 mt-2">รหัสแปลง AGC-{String(plotId).slice(-4)}</div>
    </div>
  )
}

function InfoTile({ value, label }) {
  return (
    <div className="bg-primary-light rounded-2xl p-3.5 text-center">
      <div className="font-extrabold text-primary text-3xl">{value}</div>
      <div className="text-xs font-bold text-on-surf-var mt-0.5">{label}</div>
    </div>
  )
}

function StandardsCard({ plot }) {
  return (
    <div className="bg-white rounded-[20px] p-4 mb-3.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="flex items-center gap-3.5 py-2 border-b border-surf-var">
        <div><div className="text-sm font-extrabold text-on-surface">Premium T-VER (T-VER-P-METH-13-08)</div><div className="text-xs text-on-surf-var">มาตรฐานคาร์บอนเครดิตไทย</div></div>
        <div className="ml-auto bg-suc-cont rounded-xl px-2.5 py-1 text-xs font-extrabold text-success">ใช้งานอยู่</div>
      </div>
      <div className="flex items-center gap-3.5 py-2 border-b border-surf-var">
        <div><div className="text-sm font-extrabold text-on-surface">IoT Sensor</div><div className="text-xs text-on-surf-var">CH₄ + CO₂ แบบ real-time</div></div>
        <div className="ml-auto flex items-center gap-1"><span className="live-dot" /><span className="text-xs font-extrabold text-success">{plot.device_id || 'ยังไม่ผูก'}</span></div>
      </div>
      <div className="flex items-center gap-3.5 py-2">
        <div><div className="text-sm font-extrabold text-on-surface">พื้นที่</div><div className="text-xs text-on-surf-var">{plot.area_rai} ไร่ • {plot.rice_variety}</div></div>
        <div className="ml-auto"><span className={`text-xs font-extrabold ${plot.status === 'active' ? 'text-success' : 'text-on-surf-var'}`}>{plot.status === 'active' ? '● กำลังดำเนินการ' : plot.status}</span></div>
      </div>
    </div>
  )
}
