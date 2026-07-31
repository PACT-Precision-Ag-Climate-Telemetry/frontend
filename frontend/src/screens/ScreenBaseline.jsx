import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import Chip, { ChipGrid } from '../components/ui/Chip.jsx'
import WizardShell from '../components/layout/WizardShell.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

const WATER_MGMT_OPTIONS = [
  { key: 'continuous_flooding', label: 'ขังน้ำตลอดฤดู' },
  { key: 'single_drainage', label: 'ระบายน้ำ 1 ครั้ง' },
  { key: 'multiple_drainage', label: 'ระบายน้ำหลายครั้ง' },
]

const PRE_SEASON_LABEL_TO_KEY = {
  'ขังก่อนปลูกมากกว่า 30 วัน': 'flood_gt_30d',
  'ไม่ขังก่อนปลูกน้อยกว่า 180 วัน หรือขังสั้นๆ น้อยกว่า 30 วัน': 'no_flood_lt_180d_or_short',
  'ไม่ขังก่อนปลูกมากกว่า 180 วัน': 'no_flood_gt_180d',
  'ไม่ขังก่อนปลูกมากกว่า 365 วัน หรือสลับพืชอื่น': 'no_flood_gt_365d_or_rotation',
}

const ORGANIC_LABEL_TO_KEY = {
  'ไม่ใส่': 'none',
  'ไถกลบฟางน้อยกว่า 30 วันก่อนปลูก': 'plow_under_lt_30d',
  'ไถกลบฟางมากกว่า 30 วันก่อนปลูก': 'plow_under_gt_30d',
  'ปุ๋ยพืชสด': 'green_manure',
  'ปุ๋ยคอก': 'farm_manure',
  'ปุ๋ยหมัก': 'compost',
}

const KEY_TO_LABEL = (map) => Object.fromEntries(Object.entries(map).map(([l, k]) => [k, l]))
const PRE_SEASON_KEY_TO_LABEL = KEY_TO_LABEL(PRE_SEASON_LABEL_TO_KEY)
const ORGANIC_KEY_TO_LABEL = KEY_TO_LABEL(ORGANIC_LABEL_TO_KEY)

export default function ScreenBaseline({ showToast }) {
  const navigate = useNavigate()
  const { state, update } = useOnboarding()
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    if (sheet === 'preSeasonWater') update('baselinePreSeasonWater', PRE_SEASON_LABEL_TO_KEY[val])
    if (sheet === 'organicMaterial') update('baselineOrganicMaterial', ORGANIC_LABEL_TO_KEY[val])
    showToast(`เลือก ${val}`)
    setSheet(null)
  }

  return (
    <WizardShell currentStep="history">
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      <TopBar onBack={() => navigate('/register/step-1')} />
      <div className="scroll-area">
        <StepBar currentStep="history" />
        <div className="content">
          <div className="tip" style={{ marginTop: '14px' }}>
            <div>
              <div className="text-sm font-extrabold text-on-surface mb-1">ทำไมต้องถามเรื่องนี้?</div>
              <div className="text-xs text-on-surf-var leading-relaxed">
                ข้อมูลนี้ใช้เป็นข้อมูลเปรียบเทียบ (baseline) เพื่อคำนวณว่าการทำ AWD ช่วยลดการปล่อยก๊าซ
                ได้เท่าไหร่ เทียบกับที่เกษตรกรเคยทำมาก่อนเข้าร่วมโครงการ
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">การจัดการน้ำระหว่างฤดูปลูก (แบบเดิม)</div>
            <ChipGrid cols={1}>
              {WATER_MGMT_OPTIONS.map((opt) => (
                <Chip
                  key={opt.key}
                  label={opt.label}
                  selected={state.baselineWaterMgmt === opt.key}
                  onClick={() => update('baselineWaterMgmt', opt.key)}
                />
              ))}
            </ChipGrid>
          </div>

          <div className="card">
            <div className="card-head">การจัดการน้ำก่อนฤดูปลูก (แบบเดิม)</div>
            <DropdownTrigger
              value={PRE_SEASON_KEY_TO_LABEL[state.baselinePreSeasonWater]}
              placeholder="เลือกรูปแบบ"
              onClick={() => setSheet('preSeasonWater')}
            />
          </div>

          <div className="card">
            <div className="card-head">วัสดุอินทรีย์ปรับปรุงดิน (แบบเดิม)</div>
            <DropdownTrigger
              value={ORGANIC_KEY_TO_LABEL[state.baselineOrganicMaterial]}
              placeholder="เลือกวัสดุ"
              onClick={() => setSheet('organicMaterial')}
            />
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-head">ปริมาณปุ๋ยที่เคยใช้ (แบบเดิม)</div>
            <div className="field">
              <label>ปุ๋ยเคมี (กก./ไร่)</label>
              <input
                className="input-base"
                type="number"
                inputMode="numeric"
                value={state.baselineFertilizerChemicalKgPerRai}
                onChange={(e) => update('baselineFertilizerChemicalKgPerRai', e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>ปุ๋ยอินทรีย์ (กก./ไร่)</label>
              <input
                className="input-base"
                type="number"
                inputMode="numeric"
                value={state.baselineFertilizerOrganicKgPerRai}
                onChange={(e) => update('baselineFertilizerOrganicKgPerRai', e.target.value)}
                placeholder="0"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button className="btn" onClick={() => navigate('/register/step-2')}>ถัดไป &nbsp;→</button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={
          sheet === 'preSeasonWater' ? PRE_SEASON_KEY_TO_LABEL[state.baselinePreSeasonWater]
          : sheet === 'organicMaterial' ? ORGANIC_KEY_TO_LABEL[state.baselineOrganicMaterial]
          : ''
        }
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
      </div>
    </WizardShell>
  )
}
