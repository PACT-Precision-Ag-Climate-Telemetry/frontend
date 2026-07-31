import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import WizardShell from '../components/layout/WizardShell.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { createPlot, getCreditEstimate } from '../api/client.js'

const strawLabels = { burn: 'เผาทิ้ง ⚠', plow_under: 'ไถกลบ ✓', remove: 'เอาออกจากนา', soak_in_water: 'ปล่อยเน่าในน้ำ' }
const waterLabels = { irr: 'ชลประทาน', rain: 'น้ำฝน', pump: 'สูบน้ำเอง' }
const plantLabels = { transplant: 'ปักดำ', direct: 'หว่านน้ำตม' }
const monthToNum = { 'มกราคม': 1, 'กุมภาพันธ์': 2, 'มีนาคม': 3, 'เมษายน': 4, 'พฤษภาคม': 5, 'มิถุนายน': 6, 'กรกฎาคม': 7, 'สิงหาคม': 8, 'กันยายน': 9, 'ตุลาคม': 10, 'พฤศจิกายน': 11, 'ธันวาคม': 12 }

export default function ScreenS4({ showToast }) {
  const navigate = useNavigate()
  const { state, plotId, setPlotId } = useOnboarding()
  const [estimate, setEstimate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // Guards against StrictMode's dev-mode double effect invocation (mount → unmount → mount):
  // both invocations read plotId as null from context before the first createPlot() call's
  // setPlotId commits, so without this ref both would POST a new plot.
  const creatingRef = useRef(false)

  const varietyShort = state.variety ? state.variety.split(' —')[0] : 'กข43'
  const strawClass = state.straw === 'burn' ? 'bad' : state.straw === 'plow_under' ? 'good' : ''

  const fetchEstimate = useCallback(async () => {
    if (!plotId && creatingRef.current) return
    setLoading(true)
    setError(null)
    try {
      let id = plotId
      if (!id) {
        creatingRef.current = true
        const plot = await createPlot({
          plotName: `แปลงนาของ${state.name}`,
          areaRai: parseFloat(state.area) || 15,
          riceVariety: varietyShort,
          plantingMethod: state.plant,
          waterSource: state.water,
          strawManagement: state.straw,
          fertilizerType: state.fert === 'yes' ? 'organic' : null,
          // NOTE: this feeds credit.js's `roaKgPerRai` (organic material application rate),
          // paired with baselineOrganicMaterial in the SFo/CFOA calc — it must be the baseline
          // organic fertilizer amount, not the current-season chemical fertilizer figure.
          fertilizerAmountKgPerRai: parseFloat(state.baselineFertilizerOrganicKgPerRai) || 0,
          seedMonth: monthToNum[state.plantMonth] || 5,
          seedYear: 2026,
          baselineWaterMgmt: state.baselineWaterMgmt,
          baselinePreSeasonWater: state.baselinePreSeasonWater,
          baselineOrganicMaterial: state.baselineOrganicMaterial,
          baselineFertilizer: {
            chemicalKgPerRai: parseFloat(state.baselineFertilizerChemicalKgPerRai) || 0,
            chemicalNPercent: 46,
            organicKgPerRai: parseFloat(state.baselineFertilizerOrganicKgPerRai) || 0,
            organicType: null,
          },
        })
        id = plot.id
        setPlotId(id)
      }
      const est = await getCreditEstimate(id)
      setEstimate(est)
    } catch (err) {
      creatingRef.current = false
      setError(err.message || 'ไม่สามารถสร้างแปลงนาได้')
    } finally {
      setLoading(false)
    }
  }, [plotId, state, varietyShort, setPlotId])

  useEffect(() => { fetchEstimate() }, [fetchEstimate])

  if (error) {
    return (
      <WizardShell currentStep="confirm">
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <TopBar onBack={() => navigate('/register/step-3')} />
          <ErrorState message={error} onRetry={fetchEstimate} />
        </div>
      </WizardShell>
    )
  }

  const e = estimate || { estimatedTco2ePerSeason: 0, carbonCreditsPerSeason: 0, areaRai: parseFloat(state.area) || 15 }

  return (
    <WizardShell currentStep="confirm">
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      <TopBar onBack={() => navigate('/register/step-3')} />
      <div className="scroll-area">
        <StepBar currentStep="confirm" />
        <div className="content">
          <div className="sec-head" style={{ paddingTop: '16px' }}>ตรวจสอบข้อมูล</div>

          <div className="card">
            <div className="card-head">ข้อมูลเกษตรกร</div>
            <div className="summary-row"><span className="sum-label">ชื่อ</span><span className="sum-value">{state.name}</span></div>
            <div className="summary-row"><span className="sum-label">พื้นที่</span><span className="sum-value">{state.amphoe}, {state.province}</span></div>
          </div>

          <div className="card">
            <div className="card-head">ข้อมูลแปลงนา</div>
            <div className="summary-row"><span className="sum-label">พื้นที่</span><span className="sum-value">{state.area} ไร่</span></div>
            <div className="summary-row"><span className="sum-label">สายพันธุ์</span><span className="sum-value">{varietyShort}</span></div>
            <div className="summary-row"><span className="sum-label">แหล่งน้ำ</span><span className="sum-value">{waterLabels[state.water]}</span></div>
            <div className="summary-row"><span className="sum-label">วิธีปลูก</span><span className="sum-value">{plantLabels[state.plant]}</span></div>
          </div>

          <div className="card">
            <div className="card-head">ข้อมูลเตรียมนา</div>
            <div className="summary-row"><span className="sum-label">การจัดการฟาง</span><span className={`sum-value ${strawClass}`}>{strawLabels[state.straw]}</span></div>
            <div className="summary-row" style={{ borderBottom: 'none' }}><span className="sum-label">เดือนลงเมล็ด</span><span className="sum-value">{state.plantMonth}</span></div>
          </div>

          <div className="credit-card">
            <div className="credit-label">คาร์บอนเครดิตที่คาดการณ์ (ต่อฤดูกาล)</div>
            {loading ? (
              <div className="credit-value text-md">กำลังคำนวณ...</div>
            ) : (
              <>
                <div className="credit-value">~{e.estimatedTco2ePerSeason} <span className="text-md font-semibold">tCO₂e</span></div>
                <div className="credit-sub">จากพื้นที่ {e.areaRai} ไร่ • เครดิต ~{e.carbonCreditsPerSeason} tCO₂e</div>
                {e.isRoughEstimate && (
                  <div className="text-2xs text-on-sec-cont opacity-70 mt-1.5 leading-tight">{e.disclaimer}</div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="bottom-bar" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button className="btn" onClick={() => navigate('/register/step-5')} disabled={loading}>{loading ? 'กำลังเชื่อมต่อ...' : 'ยืนยันและเริ่มฤดูกาล'}</button>
        <button className="btn btn-outline" onClick={() => navigate('/register/step-3')}>← แก้ไขข้อมูล</button>
      </div>
      </div>
    </WizardShell>
  )
}
