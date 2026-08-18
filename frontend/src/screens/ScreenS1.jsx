import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import WizardShell from '../components/layout/WizardShell.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

export default function ScreenS1({ showToast }) {
  const navigate = useNavigate()
  const { state, update } = useOnboarding()
  const { user } = useAuth()
  const [locEditOpen, setLocEditOpen] = useState(false)
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    const key = { province: 'province', amphoe: 'amphoe', tambon: 'tambon' }[sheet]
    if (key) {
      update(key, val)
      showToast(`เลือก ${val.split(' —')[0]}`)
    }
    setSheet(null)
  }

  const locName = `${state.amphoe}, ${state.province}`

  return (
    <WizardShell currentStep="farmer">
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      <TopBar onBack={() => navigate('/login')} />
      <div className="scroll-area">
        <StepBar currentStep="farmer" />
        <div className="content">
          <div className="sec-head" style={{ paddingTop: '16px' }}>ข้อมูลส่วนตัว</div>
          <div className="card">
            <div className="field">
              <label>ชื่อ-นามสกุล</label>
              {/* The placeholder is always the instruction. It used to fall back to user.name,
                  which for an email/password signup IS the email address — so a field asking for
                  a Thai full name suggested "fem@gmail.com" as the answer. A placeholder showing
                  a value you would still have to retype earns nothing even when that value is a
                  real name. */}
              <input
                className="input-base"
                type="text"
                value={state.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder="ระบุชื่อและนามสกุล"
              />
            </div>
            {user?.email && (
              <div className="field">
                <label>อีเมล</label>
                <input className="input-base" type="email" value={user.email} readOnly style={{ background: '#f5f5f5', color: '#888' }} />
                <div className="field-hint">อีเมลจากบัญชีที่เข้าสู่ระบบ</div>
              </div>
            )}
          </div>

          <div className="sec-head">ที่อยู่แปลงนา</div>
          <div className="card">
            {!locEditOpen ? (
              <div className="flex flex-col">
                <div className="flex items-center gap-3">
                  <div className="loc-pin-icon">📍</div>
                  <div>
                    <div className="loc-name">{locName}</div>
                    {/* The tambon, not a second copy of the line above. This was hardcoded to
                        "ลาดกระบัง, กรุงเทพฯ" — the same two fields locName already renders from
                        state, frozen at the old default, so picking another province updated the
                        line above and left this one contradicting it. */}
                    <div className="loc-sensor-id"><span className="live-dot" /><span>ตำบล{state.tambon}</span></div>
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
                <div className="field"><label>จังหวัด</label><DropdownTrigger value={state.province} placeholder="เลือกจังหวัด" onClick={() => setSheet('province')} /></div>
                <div className="field"><label>อำเภอ</label><DropdownTrigger value={state.amphoe} placeholder="เลือกอำเภอ" onClick={() => setSheet('amphoe')} /></div>
                <div className="field"><label>ตำบล / หมู่บ้าน</label><DropdownTrigger value={state.tambon} placeholder="เลือกตำบล" onClick={() => setSheet('tambon')} /></div>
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
            if (!state.name) { showToast('กรุณากรอกชื่อ-นามสกุล'); return }
            navigate('/register/baseline')
          }}
        >ถัดไป →</button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={sheet ? state[sheet] : ''}
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
      </div>
    </WizardShell>
  )
}
