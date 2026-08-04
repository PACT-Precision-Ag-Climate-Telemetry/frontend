import { useState } from 'react'
import { logPumpEvent } from '../../api/client.js'

// Sits under the forecast because it exists to correct it: the projection assumes water leaves
// only by percolation and evaporation, and a pump breaks that assumption in a way no sensor can
// see. One tap, no amount to enter — all the forecast needs is when the field stopped drying on
// its own, and a figure a farmer has to estimate while standing in a paddy would be worse than
// no figure. The copy says what the tap DOES ("คำนวณใหม่") so it reads as useful rather than
// as paperwork the app is demanding.
export default function PumpLogButton({ plotId, loggedToday, onLogged }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  // Held separately from the `loggedToday` prop so the button confirms immediately on tap,
  // without waiting for the dashboard refetch that follows.
  const [justLogged, setJustLogged] = useState(false)
  const done = loggedToday || justLogged

  const handleClick = async () => {
    if (saving || done) return
    setSaving(true)
    setError(null)
    try {
      await logPumpEvent(plotId)
      setJustLogged(true)
      onLogged?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2.5">บันทึกการสูบน้ำ</div>

      {done ? (
        <div className="flex items-start gap-2.5">
          <span className="text-md leading-none" style={{ color: '#1a7a45' }}>✓</span>
          <div>
            <div className="text-sm font-semibold text-on-surface">บันทึกแล้ววันนี้</div>
            <div className="text-2xs text-on-surf-var mt-0.5 leading-tight">
              ระบบจะเริ่มคำนวณอัตราน้ำลดใหม่จากวันนี้
            </div>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={handleClick}
            disabled={saving}
            className="w-full rounded-2xl py-3 text-sm font-extrabold text-white transition-opacity disabled:opacity-60"
            style={{ background: '#0ea5e9' }}
          >
            {saving ? 'กำลังบันทึก…' : 'วันนี้สูบน้ำ'}
          </button>
          <div className="text-2xs text-on-surf-var mt-2 leading-tight">
            กดเมื่อสูบน้ำเข้าหรือออกจากแปลง เพื่อให้ระบบคำนวณอัตราน้ำลดใหม่ ไม่ต้องกรอกปริมาณ
          </div>
        </>
      )}

      {error && <div className="text-2xs mt-2 leading-tight" style={{ color: '#c0392b' }}>{error}</div>}
    </div>
  )
}
