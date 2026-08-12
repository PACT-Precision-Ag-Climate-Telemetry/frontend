import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import { STATUS_COLOR_MAP } from '../components/dashboard/statusColors.js'
import Chip, { ChipGrid } from '../components/ui/Chip.jsx'
import WizardShell from '../components/layout/WizardShell.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

const strawOptions = [
  { val: 'burn', label: 'เผาทิ้ง', badge: '⚠ ลดเครดิต', badgeType: 'bad' },
  { val: 'plow_under', label: 'ไถกลบ', badge: '✓ เครดิตสูง', badgeType: 'good' },
  { val: 'remove', label: 'เอาออกจากนา' },
  { val: 'soak_in_water', label: 'ปล่อยเน่าในน้ำ' },
]

export default function ScreenS3({ showToast }) {
  const navigate = useNavigate()
  const { state, update } = useOnboarding()
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    if (sheet === 'fertQty') update('fertQty', val)
    if (sheet === 'fertilizerChemical') update('fertilizerChemicalRange', val)
    if (sheet === 'plantMonth') update('plantMonth', val)
    showToast(`เลือก ${val}`)
    setSheet(null)
  }

  return (
    <WizardShell currentStep="prep">
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      <TopBar onBack={() => navigate('/register/step-2')} />
      <div className="scroll-area">
        <StepBar currentStep="prep" />
        <div className="content">
          <div className="tip" style={{ marginTop: '14px' }}>
            <div>
              <div className="text-sm font-extrabold text-on-surface mb-1">ข้อมูลก่อนลงเมล็ด — สำคัญมาก</div>
              <div className="text-xs text-on-surf-var leading-relaxed">ข้อมูลส่วนนี้ใช้คำนวณผลของฤดูปลูกนี้ (ไม่ใช่ baseline) ส่งผลโดยตรงต่อคาร์บอนเครดิตที่จะได้รับ</div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">ฟางจากรอบที่แล้วทำยังไง?</div>
            <ChipGrid cols={2}>
              {strawOptions.map((opt) => (
                <Chip key={opt.val} label={opt.label} selected={state.straw === opt.val && opt.val !== 'burn'}
                  bad={state.straw === opt.val && opt.val === 'burn'} badge={opt.badge} badgeType={opt.badgeType}
                  onClick={() => update('straw', opt.val)} />
              ))}
            </ChipGrid>
            {state.straw === 'burn' && (
              <div className="warn" style={{ marginTop: '12px', marginBottom: 0 }}>
                <div>
                  <div className="text-sm font-extrabold" style={{ color: STATUS_COLOR_MAP.orange }}>การเผาฟางลดคาร์บอนเครดิตลง 20-30%</div>
                  <div className="text-xs text-on-surf-var leading-relaxed">ลองเปลี่ยนเป็นไถกลบ ท่านจะได้เครดิตเพิ่มขึ้นและดินดีขึ้นด้วย</div>
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">ใส่ปุ๋ยหมัก / ปุ๋ยคอกก่อนปลูกไหม?</div>
            <ChipGrid cols={2}>
              <Chip label="ไม่ใส่" selected={state.fert === 'no'} onClick={() => update('fert', 'no')} />
              <Chip label="ใส่" selected={state.fert === 'yes'} badge="✓ ดีต่อดิน" onClick={() => update('fert', 'yes')} />
            </ChipGrid>
            {state.fert === 'yes' && (
              <div style={{ marginTop: '12px' }}>
                <label className="block text-sm font-bold text-on-surface mb-[7px]">ปริมาณที่ใส่ (โดยประมาณ)</label>
                <DropdownTrigger value={state.fertQty} placeholder="เลือกปริมาณ" onClick={() => setSheet('fertQty')} />
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">ปุ๋ยเคมีไนโตรเจนที่ใช้ในฤดูนี้</div>
            <DropdownTrigger
              value={state.fertilizerChemicalRange}
              placeholder="เลือกปริมาณ"
              onClick={() => setSheet('fertilizerChemical')}
            />
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-head">วางแผนลงเมล็ดเดือนไหน?</div>
            <DropdownTrigger value={state.plantMonth} placeholder="เลือกเดือน" onClick={() => setSheet('plantMonth')} />
            <div className="field-hint" style={{ marginTop: '8px' }}>ใช้สำหรับวางแผนการแจ้งเตือนระยะการเติบโต</div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button className="btn" onClick={() => navigate('/register/step-4')}>ถัดไป &nbsp;→</button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={
          sheet === 'fertQty' ? state.fertQty
          : sheet === 'fertilizerChemical' ? state.fertilizerChemicalRange
          : sheet === 'plantMonth' ? state.plantMonth
          : ''
        }
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
      </div>
    </WizardShell>
  )
}
