import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import Chip, { ChipGrid } from '../components/ui/Chip.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

// ตัวเลือกการจัดการฟาง — label ไทยสำหรับ UI เท่านั้น
// การแปลงเป็น internal key สำหรับส่ง backend (คำนวณ SFo) จะทำตอน implement business logic จริง
const strawOptions = [
  { val: 'burn', label: 'เผาทิ้ง', badge: '⚠ ลดเครดิต', badgeType: 'bad' },
  { val: 'plow_under', label: 'ไถกลบ', badge: '✓ เครดิตสูง', badgeType: 'good' },
  { val: 'remove', label: 'เอาออกจากนา' },
  { val: 'soak_in_water', label: 'ปล่อยเน่าในน้ำ' },
]

export default function ScreenS3({ showToast }) {
  const navigate = useNavigate()
  const [straw, setStraw] = useState('plow_under')
  const [fert, setFert] = useState('yes')
  const [fertQty, setFertQty] = useState('')
  const [plantMonth, setPlantMonth] = useState('พฤษภาคม')
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    if (sheet === 'fertQty') setFertQty(val)
    if (sheet === 'plantMonth') setPlantMonth(val)
    showToast(`เลือก ${val}`)
    setSheet(null)
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/register/step-2')} />
      <div className="scroll-area">
        <StepBar currentStep="prep" />
        <div className="content">
          <div className="tip" style={{ marginTop: '14px' }}>
            <div>
              <div className="text-[13px] font-extrabold text-on-surface mb-1">ข้อมูลก่อนลงเมล็ด — สำคัญมาก</div>
              <div className="text-xs text-on-surf-var leading-relaxed">
                ข้อมูลส่วนนี้ใช้คำนวณ baseline ของแปลงนาท่าน ส่งผลโดยตรงต่อปริมาณคาร์บอนเครดิตที่จะได้รับ
              </div>
            </div>
          </div>

          <div className="tip">
            <div className="text-[24px] shrink-0 mt-0.5">💧</div>
            <div>
              <div className="text-[13px] font-extrabold text-on-surface mb-1">AWD คืออะไร?</div>
              <div className="text-xs text-on-surf-var leading-relaxed">
                ทำนาโดยปล่อยให้นาแห้งสลับกับการเติมน้ำ ช่วยลดการปล่อยก๊าซมีเทนได้ 30–40% ประหยัดน้ำ และได้คาร์บอนเครดิตสูงกว่านาน้ำขัง
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">ฟางจากรอบที่แล้วทำยังไง?</div>
            <ChipGrid cols={2}>
              {strawOptions.map((opt) => (
                <Chip
                  key={opt.val}
                  label={opt.label}
                  selected={straw === opt.val && opt.val !== 'burn'}
                  bad={straw === opt.val && opt.val === 'burn'}
                  badge={opt.badge}
                  badgeType={opt.badgeType}
                  onClick={() => setStraw(opt.val)}
                />
              ))}
            </ChipGrid>
            {straw === 'burn' && (
              <div className="warn" style={{ marginTop: '12px', marginBottom: 0 }}>
                <div>
                  <div className="text-[13px] font-extrabold text-[#e65100]">การเผาฟางลดคาร์บอนเครดิตลง 20-30%</div>
                  <div className="text-xs text-on-surf-var leading-relaxed">ลองเปลี่ยนเป็นไถกลบ ท่านจะได้เครดิตเพิ่มขึ้นและดินดีขึ้นด้วย</div>
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">ใส่ปุ๋ยหมัก / ปุ๋ยคอกก่อนปลูกไหม?</div>
            <ChipGrid cols={2}>
              <Chip label="ไม่ใส่" selected={fert === 'no'} onClick={() => setFert('no')} />
              <Chip label="ใส่" selected={fert === 'yes'} badge="✓ ดีต่อดิน" onClick={() => setFert('yes')} />
            </ChipGrid>
            {fert === 'yes' && (
              <div style={{ marginTop: '12px' }}>
                <label className="block text-[13px] font-bold text-on-surface mb-[7px]">ปริมาณที่ใส่ (โดยประมาณ)</label>
                <DropdownTrigger
                  value={fertQty}
                  placeholder="เลือกปริมาณ"
                  onClick={() => setSheet('fertQty')}
                />
              </div>
            )}
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-head">วางแผนลงเมล็ดเดือนไหน?</div>
            <DropdownTrigger
              value={plantMonth}
              placeholder="เลือกเดือน"
              onClick={() => setSheet('plantMonth')}
            />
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
        selectedValue={sheet === 'fertQty' ? fertQty : sheet === 'plantMonth' ? plantMonth : ''}
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
    </div>
  )
}
