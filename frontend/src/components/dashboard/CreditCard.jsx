const BAHT_PER_TCO2E = 500

// The season's target sits under the running total because the running total alone is misleading
// for most of the season: it starts at 0 and cannot move until the first drainage cycle closes, so
// the biggest number on the farmer's screen reads "this earns nothing" for weeks with nothing to
// say whether that is normal. The bar shows the same two numbers as a proportion — a farmer three
// weeks in wants to know whether they are on course, which is a question about the gap, not about
// either figure on its own.
export default function CreditCard({ credit, potential, potentialSeasonDays, area, disclaimer }) {
  const baht = Math.round(credit * BAHT_PER_TCO2E)
  // Hidden rather than shown as 100% when there is no headroom left to project. That happens on a
  // plot whose baseline is already AWD, where the honest answer is that this season earns nothing
  // extra — a full bar would say the opposite.
  const showTarget = typeof potential === 'number' && potential > credit
  const pct = showTarget ? Math.min(100, (credit / potential) * 100) : 0

  return (
    // h-full so the row's two cards match; justify-between so if this is ever the shorter of the
    // pair (a plot whose baseline is already AWD hides the target block) the slack lands as
    // breathing room above the footer rather than as a hole in the middle of the figure.
    <div className="rounded-3xl p-5 my-3.5 md:my-0 relative overflow-hidden h-full flex flex-col justify-between" style={{ background: 'linear-gradient(135deg, #1a6b47, #0f5238)' }}>
      <div>
        <div className="text-xs font-extrabold text-white/80 tracking-[0.08em] mb-1.5">คาร์บอนเครดิต สะสม</div>
        <div className="text-5xl font-extrabold text-white leading-none">{credit.toFixed(1)}</div>
        <div className="text-sm text-white/85 mb-3.5">tCO₂e</div>

        {showTarget && (
          <div className="mt-4">
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full rounded-full bg-sec-cont transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>
            {/* "เป้าหมาย" is doing the work a whole sentence used to do. The previous copy read
                "ถ้าทำ AWD ครบทั้งฤดู (120 วัน) แปลงนี้จะได้ประมาณ … " followed by "เป็นเป้าหมาย
                ไม่ใช่ยอดที่ได้แล้ว" — twenty words to say a number is a target, when the word
                target says it. The projection is still labelled as one, which is what matters:
                it rests on a nominal season length that is still a placeholder for the
                methodology's real L_s (see docs/REFERENCES.md) and must never read as owed. */}
            <div className="text-2xs text-white/85 mt-2 leading-snug">
              เป้าหมายทั้งฤดู {potentialSeasonDays} วัน
            </div>
            <div className="text-sm font-extrabold text-sec-cont leading-snug">
              {potential.toFixed(1)} tCO₂e · {(potential * BAHT_PER_TCO2E).toLocaleString()} บาท
            </div>
          </div>
        )}
      </div>

      <div className="mt-4">
        <div className="h-px bg-white/15 mb-3.5" />
        <div className="flex justify-between">
          <div className="text-center">
            <div className="text-md font-extrabold text-sec-cont">{baht.toLocaleString()}</div>
            <div className="text-2xs text-white/75 mt-0.5">บาท</div>
          </div>
          <div className="w-px bg-white/15" />
          <div className="text-center">
            <div className="text-md font-extrabold text-white">{area}</div>
            <div className="text-2xs text-white/75 mt-0.5">ไร่</div>
          </div>
          <div className="w-px bg-white/15" />
          <div className="text-center">
            <div className="text-md font-extrabold text-on-primary-cont">Premium T-VER</div>
            <div className="text-2xs text-white/75 mt-0.5">มาตรฐาน</div>
          </div>
        </div>
        {disclaimer && (
          <div className="text-2xs text-white/75 mt-3 leading-tight">{disclaimer}</div>
        )}
      </div>
    </div>
  )
}
