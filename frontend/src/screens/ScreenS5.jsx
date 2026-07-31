import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { confirmPlot, getCreditEstimate } from '../api/client.js'
import WizardShell from '../components/layout/WizardShell.jsx'

const FERTILIZER_RANGE_TO_KG = {
  'ไม่ใส่': 0,
  'น้อยกว่า 25 กก./ไร่': 12.5,
  '25–50 กก./ไร่': 37.5,
  '50–75 กก./ไร่': 62.5,
  'มากกว่า 75 กก./ไร่': 87.5,
}

export default function ScreenS5({ showToast }) {
  const navigate = useNavigate()
  const { state, plotId, reset } = useOnboarding()
  const [deviceIdInput, setDeviceIdInput] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [creditValue, setCreditValue] = useState(0)
  const [creditDisclaimer, setCreditDisclaimer] = useState(null)
  const [plotCode, setPlotCode] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const doConfirm = async (e) => {
    e?.preventDefault()
    setErrorMsg('')

    if (!plotId) { setErrorMsg('ไม่พบแปลงนา กรุณาย้อนกลับไปกรอกข้อมูลใหม่'); return }
    const deviceId = deviceIdInput.trim()
    if (!deviceId) { setErrorMsg('กรุณากรอกรหัสอุปกรณ์'); return }

    setConfirming(true)
    try {
      const fertilizerNKgPerRai = FERTILIZER_RANGE_TO_KG[state.fertilizerChemicalRange] ?? 0
      const result = await confirmPlot(plotId, {
        deviceId,
        seasonName: `นาปี 2569 - ${state.name}`,
        fertilizerNKgPerRai,
      })
      setPlotCode(`AGC-${String(plotId).slice(-4)}`)

      const estimate = await getCreditEstimate(plotId)
      setCreditValue(estimate.estimatedTco2ePerSeason)
      setCreditDisclaimer(estimate.isRoughEstimate ? estimate.disclaimer : null)
      void result
      setConfirmed(true)
    } catch (e2) {
      setErrorMsg(e2.message)
    } finally {
      setConfirming(false)
    }
  }

  if (!confirmed) {
    return (
      <WizardShell currentStep="confirm" allDone>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
        <div className="scroll-area">
          <div className="flex flex-col items-center px-7 pt-10 pb-6 flex-1 text-center">
            <div className="text-5xl mb-5">📡</div>
            <div className="text-2xl font-extrabold text-primary mb-2">ผูกอุปกรณ์ IoT sensor</div>
            <div className="text-base text-on-surf-var leading-relaxed mb-6">
              กรอกรหัสอุปกรณ์ที่พิมพ์อยู่บนตัวเครื่อง IoT sensor<br />ที่ติดตั้งในแปลงนาของคุณ
            </div>

            {errorMsg && (
              <div className="bg-err-cont border-[1.5px] border-error rounded-2xl p-3.5 mb-3.5 text-sm font-bold text-error w-full text-left">{errorMsg}</div>
            )}

            <form onSubmit={doConfirm} className="w-full text-left">
              <label className="text-xs font-bold text-on-surf-var mb-1 block">รหัสอุปกรณ์ (Device ID)</label>
              <input
                type="text"
                value={deviceIdInput}
                onChange={(e) => setDeviceIdInput(e.target.value)}
                placeholder="เช่น device-abc123"
                className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none mb-4"
                disabled={confirming}
                autoComplete="off"
              />
              <button type="submit" className="btn w-full" disabled={confirming}>
                {confirming ? 'กำลังยืนยัน...' : 'ยืนยันและผูกอุปกรณ์ →'}
              </button>
            </form>
          </div>
        </div>
      </div>
      </WizardShell>
    )
  }

  return (
    <WizardShell currentStep="confirm" allDone>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      <div className="scroll-area">
        <div className="flex flex-col items-center justify-center px-7 pt-10 pb-6 flex-1 text-center">
          <div className="text-5xl mb-5 animate-pop-in">✅</div>
          <div className="text-2xl font-extrabold text-primary mb-2">ลงทะเบียนสำเร็จ!</div>
          <div className="text-base text-on-surf-var leading-relaxed">IoT sensor กำลังทำงานในแปลงนา<br /><strong className="text-primary">ไม่ต้องทำอะไรเพิ่ม</strong></div>

          <div className="rounded-2xl p-5 mt-6 w-full text-left" style={{ background: 'linear-gradient(135deg, #ffb702, #ffe066)', boxShadow: '0 4px 20px rgba(255,183,2,.3)' }}>
            <div className="text-xs font-bold text-on-sec-cont">เป้าหมายคาร์บอนเครดิต</div>
            <div className="text-4xl font-extrabold text-on-sec-cont leading-[1.1]">~{creditValue} <span className="text-md">tCO₂e</span></div>
            <div className="text-xs text-on-sec-cont opacity-85 mt-1">รหัสแปลง: {plotCode} • {state.amphoe} {state.province}</div>
            {creditDisclaimer && (
              <div className="text-2xs text-on-sec-cont opacity-70 mt-1.5 leading-tight">{creditDisclaimer}</div>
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
    </WizardShell>
  )
}
