import { useState } from 'react'
import { logPumpEvent } from '../../api/client.js'
import { STATUS_COLOR_MAP, WATER, WATER_STRONG } from './statusColors.js'

// Sits under the forecast because it exists to correct it: the projection assumes water leaves
// only by percolation and evaporation, and a pump breaks that assumption in a way no sensor can
// see. One tap, no amount to enter — all the forecast needs is when the field stopped drying on
// its own, and a figure a farmer has to estimate while standing in a paddy would be worse than
// no figure. The copy says what the tap DOES ("คำนวณใหม่") so it reads as useful rather than
// as paperwork the app is demanding.
const thaiDate = (iso) => {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

export default function PumpLogButton({ plotId, loggedToday, detectedRise, onLogged }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  // Held separately from the `loggedToday` prop so the button confirms immediately on tap,
  // without waiting for the dashboard refetch that follows.
  const [justLogged, setJustLogged] = useState(false)
  const done = loggedToday || justLogged

  const submit = async (occurredAt) => {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      await logPumpEvent(plotId, occurredAt)
      if (!occurredAt) setJustLogged(true)
      onLogged?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleClick = () => { if (!done) submit(null) }

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      {/* No heading. The button says "วันนี้สูบน้ำ" one line below, so "บันทึกการสูบน้ำ" above it
          was the same words twice. */}

      {/* Stated as something that already happened, not as a question. The forecast above has
          been corrected either way, so this is telling the farmer why the number changed rather
          than demanding an answer before it can work. Confirming only turns the system's guess
          into their record — which is what the T-VER water-management log needs. */}
      {detectedRise?.date && !done && (
        <div className="rounded-2xl p-3 mb-2.5" style={{ background: `${WATER}14`, borderLeft: `3px solid ${WATER}` }}>
          {/* The one sentence on the dashboard that stays a sentence. It reports something the
              farmer did not tell the system and cannot see anywhere else — a rise the rain does
              not account for — and then asks them to confirm it. Both numbers have to be in it
              for the claim to be checkable against their own memory of that day. */}
          <div className="text-sm text-on-surface leading-relaxed">
            {thaiDate(detectedRise.date)} น้ำขึ้น {detectedRise.riseCm} ซม. แต่ฝนตกแค่ {detectedRise.rainMm} มม.
          </div>
          <button
            type="button"
            onClick={() => submit(detectedRise.date)}
            disabled={saving}
            className="text-2xs font-bold mt-2 underline disabled:opacity-60"
            style={{ color: WATER_STRONG }}
          >
            ยืนยันว่าสูบน้ำวันนั้น
          </button>
        </div>
      )}

      {done ? (
        <div className="flex items-start gap-2.5">
          <span className="text-md leading-none" style={{ color: STATUS_COLOR_MAP.green }}>✓</span>
          <div className="text-sm font-semibold text-on-surface">บันทึกแล้ววันนี้</div>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={handleClick}
            disabled={saving}
            className="w-full rounded-2xl min-h-[48px] py-3 text-sm font-extrabold text-white transition-opacity disabled:opacity-60"
            style={{ background: WATER_STRONG }}
          >
            {saving ? 'กำลังบันทึก…' : 'วันนี้สูบน้ำ'}
          </button>
          {/* "เพื่อให้ระบบคำนวณอัตราน้ำลดใหม่" dropped — that is what the app does with the tap,
              not something the farmer decides based on. What they need is when to tap and that it
              costs them nothing to. */}
          <div className="text-2xs text-on-surf-var mt-2 leading-tight">
            สูบน้ำเข้า/ออก · ไม่ต้องกรอกปริมาณ
          </div>
        </>
      )}

      {error && <div className="text-2xs mt-2 leading-tight" style={{ color: STATUS_COLOR_MAP.red }}>{error}</div>}
    </div>
  )
}
