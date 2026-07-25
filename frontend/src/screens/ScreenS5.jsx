import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { getDevices, confirmPlot, getCreditEstimate } from '../api/client.js'
import ErrorState from '../components/ui/ErrorState.jsx'

export default function ScreenS5({ showToast }) {
  const navigate = useNavigate()
  const { state, plotId, reset } = useOnboarding()
  const [confirming, setConfirming] = useState(true)
  const [confirmed, setConfirmed] = useState(false)
  const [creditValue, setCreditValue] = useState(0)
  const [creditDisclaimer, setCreditDisclaimer] = useState(null)
  const [plotCode, setPlotCode] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const doConfirm = useCallback(async () => {
    setConfirming(true)
    setErrorMsg('')
    try {
      if (!plotId) throw new Error('ไม่พบแปลงนา กรุณาย้อนกลับไปกรอกข้อมูลใหม่')

      const devices = await getDevices()
      if (devices.length === 0) throw new Error('ไม่มีอุปกรณ์ให้ผูกในระบบ')
      const deviceId = devices[0].id

      const result = await confirmPlot(plotId, { deviceId, seasonName: `นาปี 2569 - ${state.name}` })
      setPlotCode(`AGC-${String(plotId).slice(-4)}`)

      const estimate = await getCreditEstimate(plotId)
      setCreditValue(estimate.estimatedTco2ePerSeason)
      setCreditDisclaimer(estimate.isRoughEstimate ? estimate.disclaimer : null)
      void result
    } catch (e) {
      setErrorMsg(e.message)
    } finally {
      setConfirming(false)
      setConfirmed(true)
    }
  }, [plotId, state.name])

  useEffect(() => { doConfirm() }, [doConfirm])

  if (errorMsg && !confirming) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <div className="scroll-area">
          <ErrorState message={`ยืนยันแปลงนาไม่สำเร็จ: ${errorMsg}`} onRetry={doConfirm} />
        </div>
      </div>
    )
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="scroll-area">
        <div className="flex flex-col items-center justify-center px-7 pt-10 pb-6 flex-1 text-center">
          {confirming ? (
            <>
              <div className="text-5xl mb-5 animate-pop-in">⏳</div>
              <div className="text-2xl font-extrabold text-primary mb-2">กำลังยืนยัน...</div>
              <div className="text-[15px] text-on-surf-var leading-relaxed">กำลังเชื่อมต่อกับระบบ IoT sensor<br /><strong className="text-primary">กรุณารอสักครู่</strong></div>
            </>
          ) : (
            <>
              <div className="text-5xl mb-5 animate-pop-in">✅</div>
              <div className="text-2xl font-extrabold text-primary mb-2">ลงทะเบียนสำเร็จ!</div>
              <div className="text-[15px] text-on-surf-var leading-relaxed">IoT sensor กำลังทำงานในแปลงนา<br /><strong className="text-primary">ไม่ต้องทำอะไรเพิ่ม</strong></div>
            </>
          )}

          <div className="rounded-2xl p-5 mt-6 w-full text-left" style={{ background: 'linear-gradient(135deg, #ffb702, #ffe066)', boxShadow: '0 4px 20px rgba(255,183,2,.3)' }}>
            <div className="text-xs font-bold text-on-sec-cont">เป้าหมายคาร์บอนเครดิต</div>
            <div className="text-[38px] font-extrabold text-on-sec-cont leading-[1.1]">~{creditValue} <span className="text-[18px]">tCO₂e</span></div>
            <div className="text-xs text-on-sec-cont opacity-85 mt-1">รหัสแปลง: {plotCode} • {state.amphoe} {state.province}</div>
            {creditDisclaimer && (
              <div className="text-[10px] text-on-sec-cont opacity-70 mt-1.5 leading-tight">{creditDisclaimer}</div>
            )}
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button
          className="btn"
          onClick={() => {
            const id = plotId
            reset()
            navigate(`/dashboard/${id}`)
          }}
        >ดูแผงควบคุม &nbsp;→</button>
      </div>
    </div>
  )
}
