import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomNav from '../components/ui/BottomNav.jsx'

const waterLabels = { 'ชลประทาน': 'น้ำคลอง', 'น้ำฝน': 'น้ำฝน', 'บาดาล': 'สูบน้ำเอง' }
const plantLabels = { 'ปักดำ': 'ปักดำ', 'หว่าน': 'หว่านน้ำตม', 'หยอด': 'หยอด' }

// โครงหน้าจอเปล่า — รายการแปลงเป็น placeholder เพื่อดู layout เท่านั้น
const PLACEHOLDER_PLOTS = [
  {
    id: 1,
    plot_name: 'แปลงนาของสมชาย',
    area_rai: 15,
    rice_variety: 'ขาวดอกมะลิ 105',
    planting_method: 'ปักดำ',
    water_source: 'ชลประทาน',
    status: 'active',
    device_id: 'ACU-LKB-0001',
  },
]

export default function ScreenS8({ showToast }) {
  const navigate = useNavigate()
  const [plots] = useState(PLACEHOLDER_PLOTS)
  const [selectedPlot, setSelectedPlot] = useState(PLACEHOLDER_PLOTS[0])
  const farmerName = 'สมชาย ใจดี'

  const plot = selectedPlot

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-[19px] font-extrabold text-primary">AgriCarbon</div>
        <div className="text-xs font-bold text-on-surf-var">AGC-{String(plot.id).padStart(4, '0')}</div>
      </div>

      <div className="scroll-area">
        <div className="p-4 pb-4">
          <ProfileCard name={farmerName} plotId={plot.id} />

          {/* Plot selector */}
          {plots.length > 1 && (
            <div className="flex gap-2 mb-3.5 overflow-x-auto">
              {plots.map(p => (
                <button
                  key={p.id}
                  onClick={() => setSelectedPlot(p)}
                  className="shrink-0 px-4 py-2 rounded-2xl text-sm font-bold cursor-pointer"
                  style={{
                    background: selectedPlot?.id === p.id ? '#0f5238' : '#e2f5eb',
                    color: selectedPlot?.id === p.id ? 'white' : '#0f5238',
                    border: selectedPlot?.id === p.id ? 'none' : '1px solid #0f5238',
                  }}
                >
                  {p.plot_name}
                </button>
              ))}
            </div>
          )}

          <div className="bg-white rounded-[20px] p-4 mb-3.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
            <div className="grid grid-cols-2 gap-3">
              <InfoTile value={plot.area_rai} label="ไร่" />
              <InfoTile value={plot.rice_variety} label="สายพันธุ์" />
              <InfoTile value={waterLabels[plot.water_source] || plot.water_source} label="แหล่งน้ำ" small />
              <InfoTile value={plantLabels[plot.planting_method] || plot.planting_method} label="วิธีปลูก" small />
            </div>
          </div>

          <StandardsCard plot={plot} />

          <button
            onClick={() => navigate('/register/step-1')}
            className="w-full h-[52px] rounded-[26px] bg-white text-primary text-[15px] font-extrabold cursor-pointer mb-3"
            style={{ border: '2.5px solid #0f5238' }}
          >
            แก้ไขข้อมูล
          </button>

          <button
            onClick={() => navigate('/login', { replace: true })}
            className="w-full h-[52px] rounded-[26px] bg-err-cont text-error text-[15px] font-extrabold cursor-pointer"
            style={{ border: '2.5px solid #e65100' }}
          >
            ออกจากระบบ
          </button>
        </div>
      </div>

      <BottomNav active="my-plots" />
    </div>
  )
}

function ProfileCard({ name, plotId }) {
  return (
    <div className="rounded-3xl p-6 mb-3.5 text-center" style={{ background: 'linear-gradient(135deg, #1a6b47, #0f5238)' }}>
      <div className="text-xl font-extrabold text-white">{name}</div>
      <div className="text-[13px] text-white/70 mt-1">ลาดกระบัง, กรุงเทพฯ</div>
      <div className="inline-block bg-white/15 rounded-[20px] px-3.5 py-1 text-xs font-extrabold text-white/90 mt-2">AGC-{String(plotId).padStart(4, '0')}</div>
    </div>
  )
}

function InfoTile({ value, label, small }) {
  return (
    <div className="bg-primary-light rounded-2xl p-3.5 text-center">
      <div className={`font-extrabold text-primary ${small ? 'text-[11px]' : 'text-[28px]'}`}>{value}</div>
      <div className="text-[11px] font-bold text-on-surf-var mt-0.5">{label}</div>
    </div>
  )
}

function StandardsCard({ plot }) {
  return (
    <div className="bg-white rounded-[20px] p-4 mb-3.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="flex items-center gap-3.5 py-2 border-b border-surf-var">
        <div>
          <div className="text-sm font-extrabold text-on-surface">Premium T-VER (T-VER-P-METH-13-08)</div>
          <div className="text-[11px] text-on-surf-var">มาตรฐานคาร์บอนเครดิตไทย</div>
        </div>
        <div className="ml-auto bg-suc-cont rounded-xl px-2.5 py-1 text-[11px] font-extrabold text-success">ใช้งานอยู่</div>
      </div>
      <div className="flex items-center gap-3.5 py-2 border-b border-surf-var">
        <div>
          <div className="text-sm font-extrabold text-on-surface">IoT Sensor</div>
          <div className="text-[11px] text-on-surf-var">CH₄ + CO₂ แบบ real-time</div>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <span className="live-dot" />
          <span className="text-[11px] font-extrabold text-success">{plot.device_id || 'LIVE'}</span>
        </div>
      </div>
      <div className="flex items-center gap-3.5 py-2">
        <div>
          <div className="text-sm font-extrabold text-on-surface">นาปี 2569</div>
          <div className="text-[11px] text-on-surf-var">
            พื้นที่ {plot.area_rai} ไร่ • {plot.rice_variety}
          </div>
        </div>
        <div className="ml-auto">
          <span className={`text-[11px] font-extrabold ${plot.status === 'active' ? 'text-success' : 'text-on-surf-var'}`}>
            {plot.status === 'active' ? '● กำลังดำเนินการ' : plot.status}
          </span>
        </div>
      </div>
    </div>
  )
}
