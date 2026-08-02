export default function CreditCard({ credit, area, disclaimer }) {
  const baht = Math.round(credit * 500)
  return (
    <div className="rounded-3xl p-5 my-3.5 md:my-0 relative overflow-hidden h-full flex flex-col justify-between" style={{ background: 'linear-gradient(135deg, #1a6b47, #0f5238)' }}>
      <div>
        <div className="text-xs font-extrabold text-white/70 tracking-[0.08em] mb-1.5">คาร์บอนเครดิต สะสม</div>
        <div className="text-5xl md:text-3xl font-extrabold text-white leading-none">{credit.toFixed(1)}</div>
        <div className="text-sm text-white/80 mb-3.5">tCO₂e</div>
      </div>
      <div>
        <div className="h-px bg-white/15 mb-3.5" />
        <div className="flex justify-between">
          <div className="text-center">
            <div className="text-md font-extrabold text-sec-cont">{baht.toLocaleString()}</div>
            <div className="text-2xs text-white/60 mt-0.5">บาท</div>
          </div>
          <div className="w-px bg-white/15" />
          <div className="text-center">
            <div className="text-md font-extrabold text-white">{area}</div>
            <div className="text-2xs text-white/60 mt-0.5">ไร่</div>
          </div>
          <div className="w-px bg-white/15" />
          <div className="text-center">
            <div className="text-md font-extrabold text-on-primary-cont">Premium T-VER</div>
            <div className="text-2xs text-white/60 mt-0.5">มาตรฐาน</div>
          </div>
        </div>
        {disclaimer && (
          <div className="text-2xs text-white/60 mt-3 leading-tight">{disclaimer}</div>
        )}
      </div>
    </div>
  )
}
