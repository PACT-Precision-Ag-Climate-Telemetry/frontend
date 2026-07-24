import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'

// โครงหน้าจอเปล่า — ตัวเลขสรุป/ประมาณเครดิตเป็น placeholder เพื่อดู layout เท่านั้น
// ค่าจริงจะมาจาก backend ตอน implement business logic (ห้ามคำนวณเองฝั่ง frontend)
const PLACEHOLDER_SUMMARY = {
  name: 'สมชาย ใจดี',
  location: 'ลาดกระบัง, กรุงเทพฯ',
  area: 15,
  variety: 'กข43',
  water: 'ชลประทาน',
  plant: 'ปักดำ',
  straw: 'ไถกลบ ✓',
  strawGood: true,
  fert: 'ใส่ ✓',
  plantMonth: 'พฤษภาคม',
}

const PLACEHOLDER_ESTIMATE = {
  estimated_tco2e_per_season: 4.5,
  carbon_credits_per_season: 2.5,
  area_rai: 15,
}

export default function ScreenS4({ showToast }) {
  const navigate = useNavigate()
  const s = PLACEHOLDER_SUMMARY
  const estimate = PLACEHOLDER_ESTIMATE

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/register/step-3')} />
      <div className="scroll-area">
        <StepBar currentStep="confirm" />
        <div className="content">
          <div className="sec-head" style={{ paddingTop: '16px' }}>ตรวจสอบข้อมูล</div>

          <div className="card">
            <div className="card-head">ข้อมูลเกษตรกร</div>
            <div className="summary-row">
              <span className="sum-label">ชื่อ</span>
              <span className="sum-value">{s.name}</span>
            </div>
            <div className="summary-row">
              <span className="sum-label">พื้นที่</span>
              <span className="sum-value">{s.location}</span>
            </div>
          </div>

          <div className="card">
            <div className="card-head">ข้อมูลแปลงนา</div>
            <div className="summary-row">
              <span className="sum-label">พื้นที่</span>
              <span className="sum-value">{s.area} ไร่</span>
            </div>
            <div className="summary-row">
              <span className="sum-label">สายพันธุ์</span>
              <span className="sum-value">{s.variety}</span>
            </div>
            <div className="summary-row">
              <span className="sum-label">แหล่งน้ำ</span>
              <span className="sum-value">{s.water}</span>
            </div>
            <div className="summary-row">
              <span className="sum-label">วิธีปลูก</span>
              <span className="sum-value">{s.plant}</span>
            </div>
          </div>

          <div className="card">
            <div className="card-head">ข้อมูลเตรียมนา</div>
            <div className="summary-row">
              <span className="sum-label">การจัดการฟาง</span>
              <span className={`sum-value ${s.strawGood ? 'good' : ''}`}>{s.straw}</span>
            </div>
            <div className="summary-row">
              <span className="sum-label">ปุ๋ยหมัก</span>
              <span className="sum-value good">{s.fert}</span>
            </div>
            <div className="summary-row" style={{ borderBottom: 'none' }}>
              <span className="sum-label">เดือนลงเมล็ด</span>
              <span className="sum-value">{s.plantMonth}</span>
            </div>
          </div>

          <div className="credit-card">
            <div className="credit-label">
              คาร์บอนเครดิตที่คาดการณ์ (ต่อฤดูกาล)
              <CreditInfoIcon />
            </div>
            <div className="credit-value">~{estimate.estimated_tco2e_per_season} <span className="text-[18px] font-semibold">tCO₂e</span></div>
            <div className="credit-sub">
              จากพื้นที่ {estimate.area_rai} ไร่ • เครดิต ~{estimate.carbon_credits_per_season} tCO₂e
            </div>
          </div>

          <div className="tip" style={{ marginBottom: '4px' }}>
            <div>
              <div className="text-[13px] font-extrabold text-on-surface mb-1">
                <span className="live-dot" />IoT กำลังทำงาน
              </div>
              <div className="text-xs text-on-surf-var leading-relaxed">
                หลังยืนยัน ท่านไม่ต้องทำอะไรเพิ่ม IoT sensor จะวัด CH₄ และ CO₂ ให้ทุก 30 นาทีตลอดฤดูกาล
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-bar" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button className="btn" onClick={() => navigate('/register/step-5')}>
          ยืนยันและเริ่มฤดูกาล
        </button>
        <button className="btn btn-outline" onClick={() => navigate('/register/step-3')}>
          ← แก้ไขข้อมูล
        </button>
      </div>
    </div>
  )
}

// §3.5 — Info icon (ⓘ) สำหรับแสดง breakdown ของ credit estimate
function CreditInfoIcon() {
  const [show, setShow] = useState(false)
  return (
    <span className="relative inline-block ml-1.5 align-middle">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setShow(!show) }}
        className="w-5 h-5 rounded-full bg-white/20 text-white text-[11px] font-bold flex items-center justify-center cursor-pointer"
        title="ดูรายละเอียดการคำนวณ"
      >
        ⓘ
      </button>
      {show && (
        <div
          className="absolute z-50 top-6 right-0 w-[260px] rounded-2xl p-3.5 text-left"
          style={{ background: 'white', boxShadow: '0 4px 20px rgba(0,0,0,.15)', border: '1px solid #dce3ec' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-[13px] font-extrabold text-on-surface mb-2">รายละเอียดการประมาณ</div>
          <div className="text-[10px] text-on-surf-var leading-relaxed pt-1.5">
            ตัวเลขนี้เป็นการประมาณเบื้องต้น จะแม่นยำขึ้นเมื่อมีข้อมูล sensor จริงจากแปลง
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setShow(false) }}
            className="absolute top-2 right-2 text-on-surf-var text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </span>
  )
}
