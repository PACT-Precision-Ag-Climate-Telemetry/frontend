import { useState } from 'react'
import { STATUS_COLOR_MAP, STATUS_BG_MAP, WATER, WATER_STRONG } from './statusColors.js'
import { logPumpEvent, deletePumpEvent } from '../../api/client.js'

// The advice and the forecast were two cards answering one question between them: the advice says
// what to do about the water, the forecast says how long before you have to. Split apart, they
// repeated each other — and when the device went stale they printed the SAME sentence twice, since
// both gate on advisory.js's STALE_HOURS. Merged, the forecast reads as the evidence under the
// recommendation, which is what it always was.
//
// The card wears the advisory's status colour, because the recommendation is the headline; the
// forecast is why.
const ADVISORY_LABELS = {
  not_yet_needed: 'ยังไม่ควรให้น้ำ',
  prepare: 'ควรเตรียมให้น้ำ',
  irrigate_now: 'ควรให้น้ำ',
  should_stop: 'ควรหยุดให้น้ำ',
  watch_overflow: 'เฝ้าระวังน้ำเกิน',
  check_data_or_device: 'ตรวจสอบข้อมูล/อุปกรณ์',
}
const ADVISORY_COLOR_KEY = {
  not_yet_needed: 'green',
  prepare: 'yellow',
  irrigate_now: 'orange',
  should_stop: 'orange',
  watch_overflow: 'red',
  check_data_or_device: 'gray',
}

// The pump log is loudest exactly when the system has just told the farmer to move water, or when
// it thinks they already did. Everywhere else it is a quiet link. The action is used perhaps five
// times in a 120-day season, so a control that shouted on all of the other 115 days would be
// training people to ignore it — and it is destructive (see PumpLog), so an easy mis-tap costs
// more than a hard-to-find button does.
const PUMP_PROMINENT_ACTIONS = ['irrigate_now', 'should_stop']

export default function IrrigationCard({ advisory, forecast, plotId, pump, onPumpChange }) {
  const [expanded, setExpanded] = useState(false)
  if (!advisory) return null

  const colorKey = ADVISORY_COLOR_KEY[advisory.action] || 'gray'
  const color = STATUS_COLOR_MAP[colorKey]
  const bg = STATUS_BG_MAP[colorKey]
  const label = ADVISORY_LABELS[advisory.action] || advisory.action

  return (
    <div className="rounded-3xl p-5 mb-2.5 md:mb-0 h-full flex flex-col" style={{ background: bg, border: `2px solid ${color}`, boxShadow: `0 4px 20px ${color}20` }}>
      <div className="text-xs font-extrabold tracking-[0.06em] mb-2" style={{ color }}>คำแนะนำการให้น้ำ</div>

      {/* One sentence, not two labels. The badge and the reason sat side by side as equals and
          read as two unrelated fragments — "ควรเตรียมให้น้ำ" then "ใกล้ถึงเกณฑ์ AWD แล้ว", with
          nothing saying the second is why the first. "เพราะ" is five characters and it makes the
          pair a clause.
          The connector lives here rather than in the reasonText strings so those stay reusable —
          they are also read on their own by nothing yet, but baking a conjunction into a data
          field would decide that for every future caller. Every advisory reason is a cause, which
          is what makes one connector work for all nine; a reasonText that is not a cause would
          need its own treatment. */}
      <div className="flex items-center flex-wrap gap-x-2 gap-y-1.5">
        <div className="rounded-2xl px-4 py-1.5" style={{ backgroundColor: color }}>
          <div className="text-sm font-extrabold text-white">{label}</div>
        </div>
        <div className="text-sm text-on-surface leading-relaxed">เพราะ{advisory.reasonText}</div>
      </div>

      {/* Forecast and pump log side by side from md up: the projection assumes nobody moved the
          water, and the control that corrects that assumption is the thing next to it. Stacked on
          mobile, forecast first — the farmer reads before they act. */}
      <div className="md:flex md:gap-4 md:items-start">
        <div className="md:flex-1 md:min-w-0">
          <Forecast forecast={forecast} advisoryReason={advisory.reasonText} color={color} />
        </div>
        <div className="md:w-64 md:shrink-0 md:border-l md:pl-4" style={{ borderColor: `${color}30` }}>
          <PumpLog
            plotId={plotId}
            pump={pump}
            detectedRise={forecast?.detectedRise}
            prominent={PUMP_PROMINENT_ACTIONS.includes(advisory.action) || !!forecast?.detectedRise}
            color={color}
            onChange={onPumpChange}
          />
        </div>
      </div>

      {advisory.variablesUsed?.length > 0 && (
        <div className="mt-auto">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-2xs font-bold mt-1 min-h-[44px] underline cursor-pointer bg-transparent border-none px-0 py-2"
            style={{ color }}
          >
            {expanded ? 'ซ่อนเหตุผล ▲' : 'ดูเหตุผล ▼'}
          </button>
          {expanded && (
            <div className="mt-1 pt-2 border-t" style={{ borderColor: `${color}30` }}>
              {advisory.variablesUsed.map((v, i) => (
                <div key={i} className="flex justify-between text-2xs text-on-surf-var py-0.5">
                  <span>{v.label}</span>
                  <span className="font-bold text-on-surface">{v.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// No heading of its own. Two boxes labelled ไม่มีฝน / มีฝน under a line naming the threshold they
// count to are self-describing, and "พยากรณ์ระดับน้ำ" above them would be a second heading on a
// card that already has one.
function Forecast({ forecast, advisoryReason, color }) {
  if (!forecast) return null

  if (!forecast.dataAvailable) {
    // Suppressed when it would restate the advisory. Both gate on the same STALE_HOURS window, so
    // a stale device puts the identical sentence in both places — the duplication that merging
    // these two cards exists to remove. A forecast-specific reason (a fit too weak to trust, say)
    // still gets said.
    if (!forecast.reasonText || forecast.reasonText === advisoryReason) return null
    return <div className="text-2xs text-on-surf-var mt-3 pt-3 border-t" style={{ borderColor: `${color}30` }}>{forecast.reasonText}</div>
  }

  const isDrying = forecast.phase === 'drying'
  const horizon = forecast.horizonDays
  // Below a day, a decimal fraction of a day is a unit conversion the reader has to do in their
  // head while standing in a field: 0.6 วัน is fourteen hours, and nobody reads it that way. Under
  // one day this switches to hours, which is the number they can act on directly. A day and over
  // stays in days — half a day is something people handle, and "36 ชั่วโมง" is worse than "1.5 วัน".
  //
  // Rounded to the whole hour and no finer. The figure is a least-squares slope over seven daily
  // points gated at R² >= 0.7; it supports "about fourteen hours", never "14.4".
  const eta = (n) => {
    if (n > horizon) return `>${horizon} วัน`
    if (n >= 1) return `${Number(n).toFixed(1)} วัน`
    const hours = Math.round(n * 24)
    return hours < 1 ? 'ไม่ถึง 1 ชั่วโมง' : `${hours} ชั่วโมง`
  }
  const target = isDrying ? 'ถึงเกณฑ์ AWD' : 'ถึงเกณฑ์น้ำท่วม'

  const noRainColor = STATUS_COLOR_MAP.yellow
  const withRainColor = STATUS_COLOR_MAP.green

  // `target` rides with the value rather than sitting above the pair, so each box reads as one
  // phrase: "14 ชั่วโมง ถึงเกณฑ์ AWD". It is attached only where the value is a duration — appended
  // to "ไม่เสี่ยงขาดน้ำ" or to the "—" of a failed forecast it would read as nonsense.
  const left = isDrying
    ? (forecast.daysToAwdNoRain == null
        ? { value: '—' }
        : { value: eta(forecast.daysToAwdNoRain), target })
    : { value: 'ไม่เสี่ยงขาดน้ำ' }

  let right
  if (forecast.projected.length === 0) {
    right = { value: '—', sub: 'ดึงพยากรณ์ไม่สำเร็จ' }
  } else {
    const d = isDrying ? forecast.daysToAwdWithRain : forecast.daysToFloodWithRain
    right = { value: d == null ? `>${horizon} วัน` : eta(d), target }
  }

  // drainRateCmPerDay is negative while drying and positive while flooding (see the phase comment
  // in forecast.js). The arrow carries the direction a clause used to spell out — the same ↑/↓/→
  // vocabulary ClimateInsightCard already uses.
  const rate = `${isDrying ? '↓' : '↑'} ${Math.abs(forecast.drainRateCmPerDay).toFixed(2)} ซม./วัน`

  return (
    <div className="mt-3 pt-3 border-t" style={{ borderColor: `${color}30` }}>
      {/* White boxes, not tinted ones. The card's own background is now an advisory status tint,
          so a translucent tint inside it would composite over five different colours — the same
          reason the AWD scale sits on white. */}
      <div className="flex gap-2.5">
        <div className="flex-1 rounded-2xl bg-white p-3" style={{ borderLeft: `3px solid ${noRainColor}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">ไม่มีฝน</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: noRainColor }}>
            {left.value}
            {left.target && <span className="text-2xs font-bold text-on-surf-var ml-1.5">{left.target}</span>}
          </div>
        </div>
        <div className="flex-1 rounded-2xl bg-white p-3" style={{ borderLeft: `3px solid ${withRainColor}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">มีฝน</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: withRainColor }}>
            {right.value}
            {right.target && <span className="text-2xs font-bold text-on-surf-var ml-1.5">{right.target}</span>}
          </div>
          {right.sub && <div className="text-2xs text-on-surf-var mt-0.5">{right.sub}</div>}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2 mt-2">
        <div className="text-2xs font-bold text-on-surf-var">{rate}</div>
        <div className="text-2xs text-on-surf-var">{forecast.disclaimer}</div>
      </div>
    </div>
  )
}

const thaiDate = (iso) => {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

// Logging a pump is the one destructive thing a farmer can do from this screen: computeForecast
// drops every chart day before the event, which routinely leaves fewer than the three days the fit
// needs, and the forecast goes dark until enough new readings accumulate. It shipped for months
// with no way to take it back. The undo is what makes the button safe to put somewhere reachable —
// the backend offers it for as long as the event is still inside the window the fit reads, and
// deliberately not on a countdown, because an undo that expires while the farmer walks back from
// the field is an undo for the wrong person.
function PumpLog({ plotId, pump, detectedRise, prominent, color, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  // Held locally so the control answers the tap immediately, without waiting for the poll that
  // follows. `null` means "no local opinion — use the server's".
  const [optimisticLogged, setOptimisticLogged] = useState(null)

  const logged = optimisticLogged ?? pump?.loggedToday ?? false
  const undoId = pump?.undoablePumpId ?? null

  const run = async (fn, optimistic) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await fn()
      setOptimisticLogged(optimistic)
      onChange?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3 pt-3 md:mt-0 md:pt-0 border-t md:border-t-0" style={{ borderColor: `${color}30` }}>
      {/* Stated as something that already happened, not as a question. The forecast has been
          corrected either way, so this explains why the number moved rather than demanding an
          answer before it can work. Confirming turns the system's guess into the farmer's own
          record, which is what the T-VER water-management log needs. */}
      {detectedRise?.date && !logged && (
        <div className="rounded-2xl p-3 mb-2.5" style={{ background: `${WATER}14`, borderLeft: `3px solid ${WATER}` }}>
          <div className="text-sm text-on-surface leading-relaxed">
            {thaiDate(detectedRise.date)} น้ำขึ้น {detectedRise.riseCm} ซม. แต่ฝนตกแค่ {detectedRise.rainMm} มม.
          </div>
          <button
            type="button"
            onClick={() => run(() => logPumpEvent(plotId, detectedRise.date), false)}
            disabled={busy}
            className="text-2xs font-bold mt-2 min-h-[44px] underline disabled:opacity-60 bg-transparent border-none px-0 py-2"
            style={{ color: WATER_STRONG }}
          >
            ยืนยันว่าสูบน้ำวันนั้น
          </button>
        </div>
      )}

      {logged ? (
        <div className="flex items-center flex-wrap gap-x-2">
          <span className="text-sm font-semibold text-on-surface">
            <span style={{ color: STATUS_COLOR_MAP.green }}>✓</span> บันทึกแล้ววันนี้
          </span>
          {undoId && (
            <button
              type="button"
              onClick={() => run(() => deletePumpEvent(plotId, undoId), false)}
              disabled={busy}
              className="text-2xs font-bold min-h-[44px] underline disabled:opacity-60 bg-transparent border-none px-0 py-2"
              style={{ color: WATER_STRONG }}
            >
              {busy ? 'กำลังยกเลิก…' : 'ยกเลิก'}
            </button>
          )}
        </div>
      ) : prominent ? (
        <>
          <button
            type="button"
            onClick={() => run(() => logPumpEvent(plotId, null), true)}
            disabled={busy}
            className="w-full rounded-2xl min-h-[48px] py-3 text-sm font-extrabold text-white transition-opacity disabled:opacity-60"
            style={{ background: WATER_STRONG }}
          >
            {busy ? 'กำลังบันทึก…' : 'วันนี้สูบน้ำ'}
          </button>
          <div className="text-2xs text-on-surf-var mt-2 leading-tight">สูบน้ำเข้า/ออก · ไม่ต้องกรอกปริมาณ</div>
        </>
      ) : (
        // Quiet form. Same action, same target size, a fraction of the visual weight — this is
        // what it looks like on the ~115 days of the season when nothing is asking for it.
        <button
          type="button"
          onClick={() => run(() => logPumpEvent(plotId, null), true)}
          disabled={busy}
          className="text-2xs font-bold min-h-[44px] underline disabled:opacity-60 bg-transparent border-none px-0 py-2"
          style={{ color: WATER_STRONG }}
        >
          {busy ? 'กำลังบันทึก…' : 'วันนี้สูบน้ำ'}
        </button>
      )}

      {error && <div className="text-2xs mt-2 leading-tight" style={{ color: STATUS_COLOR_MAP.red }}>{error}</div>}
    </div>
  )
}
