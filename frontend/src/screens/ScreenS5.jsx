import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

// โครงหน้าจอเปล่า — จำลองสถานะ "กำลังยืนยัน" ด้วย timer สั้นๆ เพื่อดู layout
// การผูก device / สร้าง season จริงจะเรียก backend ตอน implement business logic
const PLOT_CODE = 'AGC-0001'
const CREDIT_VALUE = 4.5

export default function ScreenS5({ showToast }) {
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(true)

  useEffect(() => {
    const t = setTimeout(() => setConfirming(false), 800)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="scroll-area">
        <div className="flex flex-col items-center justify-center px-7 pt-10 pb-6 flex-1 text-center">
          {confirming ? (
            <>
              <div className="text-5xl mb-5 animate-pop-in">⏳</div>
              <div className="text-2xl font-extrabold text-primary mb-2">กำลังยืนยัน...</div>
              <div className="text-[15px] text-on-surf-var leading-relaxed">
                กำลังเชื่อมต่อกับระบบ IoT sensor<br />
                <strong className="text-primary">กรุณารอสักครู่</strong>
              </div>
            </>
          ) : (
            <>
              <div className="text-5xl mb-5 animate-pop-in">✅</div>
              <div className="text-2xl font-extrabold text-primary mb-2">ลงทะเบียนสำเร็จ!</div>
              <div className="text-[15px] text-on-surf-var leading-relaxed">
                IoT sensor กำลังทำงานในแปลงนา<br />
                <strong className="text-primary">ไม่ต้องทำอะไรเพิ่ม</strong>
              </div>
            </>
          )}

          <div
            className="rounded-2xl p-5 mt-6 w-full text-left"
            style={{ background: 'linear-gradient(135deg, #ffb702, #ffe066)', boxShadow: '0 4px 20px rgba(255,183,2,.3)' }}
          >
            <div className="text-xs font-bold text-on-sec-cont">เป้าหมายคาร์บอนเครดิต</div>
            <div className="text-[38px] font-extrabold text-on-sec-cont leading-[1.1]">
              ~{CREDIT_VALUE} <span className="text-[18px]">tCO₂e</span>
            </div>
            <div className="text-xs text-on-sec-cont opacity-85 mt-1">
              รหัสแปลง: {PLOT_CODE} • ลาดกระบัง กรุงเทพฯ
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button className="btn" onClick={() => navigate('/dashboard/1')}>
          ดูแผงควบคุม &nbsp;→
        </button>
      </div>
    </div>
  )
}
