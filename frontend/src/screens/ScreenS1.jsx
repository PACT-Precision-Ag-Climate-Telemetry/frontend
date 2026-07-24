import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

export default function ScreenS1({ showToast }) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [province, setProvince] = useState('กรุงเทพฯ')
  const [amphoe, setAmphoe] = useState('ลาดกระบัง')
  const [tambon, setTambon] = useState('ลาดกระบัง')
  const [locEditOpen, setLocEditOpen] = useState(false)
  const [sheet, setSheet] = useState(null)

  const openSheet = (type) => setSheet(type)
  const closeSheet = () => setSheet(null)

  const handleSelect = (val) => {
    if (sheet === 'province') setProvince(val)
    if (sheet === 'amphoe') setAmphoe(val)
    if (sheet === 'tambon') setTambon(val)
    showToast(`เลือก ${val.split(' —')[0]}`)
    closeSheet()
  }

  const locName = `${amphoe}, ${province}`

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/login')} />
      <div className="scroll-area">
        <StepBar currentStep="farmer" />
        <div className="content">
          <div className="sec-head" style={{ paddingTop: '16px' }}>ข้อมูลส่วนตัว</div>
          <div className="card">
            <div className="field">
              <label>ชื่อ-นามสกุล</label>
              <input
                className="input-base"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ระบุชื่อและนามสกุล"
              />
            </div>
          </div>

          <div className="sec-head">ที่อยู่แปลงนา</div>
          <div className="card">
            {!locEditOpen ? (
              <div className="flex flex-col">
                <div className="flex items-center gap-3">
                  <div className="loc-pin-icon">📍</div>
                  <div>
                    <div className="loc-name">{locName}</div>
                    <div className="loc-sensor-id">
                      <span className="live-dot" />
                      <span>ลาดกระบัง, กรุงเทพฯ</span>
                    </div>
                  </div>
                </div>
                <div className="loc-footer">
                  <span className="loc-footer-label">IoT sensor พร้อมในพื้นที่นำร่อง</span>
                  <button className="loc-edit-link" onClick={() => setLocEditOpen(true)}>แก้ไข?</button>
                </div>
              </div>
            ) : (
              <div className="block">
                <div className="loc-edit-header">แก้ไขที่อยู่ด้วยตนเอง</div>
                <div className="field">
                  <label>จังหวัด</label>
                  <DropdownTrigger value={province} placeholder="เลือกจังหวัด" onClick={() => openSheet('province')} />
                </div>
                <div className="field">
                  <label>อำเภอ</label>
                  <DropdownTrigger value={amphoe} placeholder="เลือกอำเภอ" onClick={() => openSheet('amphoe')} />
                </div>
                <div className="field">
                  <label>ตำบล / หมู่บ้าน</label>
                  <DropdownTrigger value={tambon} placeholder="เลือกตำบล" onClick={() => openSheet('tambon')} />
                </div>
                <button className="loc-confirm-btn" onClick={() => setLocEditOpen(false)}>✓ ใช้ที่อยู่นี้</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button
          className="btn"
          onClick={() => {
            if (!name) { showToast('กรุณากรอกชื่อ-นามสกุล'); return }
            navigate('/register/step-2')
          }}
        >
          ถัดไป →
        </button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={sheet === 'province' ? province : sheet === 'amphoe' ? amphoe : sheet === 'tambon' ? tambon : ''}
        onSelect={handleSelect}
        onClose={closeSheet}
      />
    </div>
  )
}
