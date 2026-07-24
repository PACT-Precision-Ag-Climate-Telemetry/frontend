import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import Chip, { ChipGrid } from '../components/ui/Chip.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

export default function ScreenS2({ showToast }) {
  const navigate = useNavigate()
  const [area, setArea] = useState('')
  const [variety, setVariety] = useState('')
  const [plant, setPlant] = useState('transplant')
  const [water, setWater] = useState('irr')
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    setVariety(val)
    showToast(`เลือก ${val.split(' —')[0]}`)
    setSheet(null)
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/register/step-1')} />
      <div className="scroll-area">
        <StepBar currentStep="plot" />
        <div className="content">
          <div className="sec-head" style={{ paddingTop: '16px' }}>ขนาดและสายพันธุ์</div>
          <div className="card">
            <div className="field">
              <label>พื้นที่นาทั้งหมด</label>
              <div className="relative">
                <input
                  className="input-base"
                  type="number"
                  inputMode="numeric"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="0"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-on-surf-var">ไร่</span>
              </div>
            </div>
            <div className="field">
              <label>สายพันธุ์ข้าวที่ปลูก</label>
              <DropdownTrigger
                value={variety ? variety.split(' —')[0] : ''}
                placeholder="เลือกสายพันธุ์"
                onClick={() => setSheet('variety')}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>วิธีปลูก</label>
              <ChipGrid cols={2}>
                <Chip
                  label="ปักดำ"
                  selected={plant === 'transplant'}
                  onClick={() => setPlant('transplant')}
                />
                <Chip
                  label="หว่านน้ำตม"
                  selected={plant === 'direct'}
                  onClick={() => setPlant('direct')}
                />
              </ChipGrid>
            </div>
          </div>

          <div className="sec-head">แหล่งน้ำ</div>
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>แหล่งน้ำหลักที่ใช้</label>
              <ChipGrid cols={3}>
                <Chip
                  label="น้ำคลอง"
                  sublabel="จากคลองชลประทาน"
                  selected={water === 'irr'}
                  onClick={() => setWater('irr')}
                />
                <Chip
                  label="น้ำฝน"
                  sublabel="รอฝนตามฤดูกาล"
                  selected={water === 'rain'}
                  onClick={() => setWater('rain')}
                />
                <Chip
                  label="สูบน้ำเอง"
                  sublabel="จากบ่อ/แม่น้ำ"
                  selected={water === 'pump'}
                  onClick={() => setWater('pump')}
                />
              </ChipGrid>
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button className="btn" onClick={() => navigate('/register/step-3')}>ถัดไป &nbsp;→</button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={variety}
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
    </div>
  )
}
