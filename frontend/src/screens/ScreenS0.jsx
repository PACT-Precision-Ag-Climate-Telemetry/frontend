export default function ScreenS0({ goTo, animClass }) {
  return (
    <div className={`absolute inset-0 flex flex-col overflow-hidden bg-surface ${animClass}`}>
      <div className="scroll-area">
        <div className="bg-gradient-to-br from-primary-cont to-primary px-6 pt-8 pb-12 relative overflow-hidden shrink-0">
          <div className="absolute right-[-30px] bottom-[-30px] w-[180px] h-[180px] rounded-full bg-white/[0.06]" />
          <div className="absolute right-5 top-[-20px] w-[100px] h-[100px] rounded-[50px] bg-sec-cont/15" />
          <div className="inline-flex items-center gap-1.5 bg-white/15 rounded-[20px] px-3 py-1 text-xs font-bold text-white/90 mb-3">
            Premium T-VER (T-VER-P-METH-13-08) Carbon Credit
          </div>
          <div className="text-[28px] font-extrabold text-white leading-tight mb-2">
            ยินดีต้อนรับ<br />สู่ AgriCarbon
          </div>
          <div className="text-sm text-white/80 leading-relaxed">
            ระบบบันทึกและรับรองคาร์บอนเครดิต<br />
            จากการทำนาเปียกสลับแห้ง (AWD)<br />
            สามชุก สุพรรณบุรี
          </div>
        </div>

        <div className="content">
          <div className="h-1" />
          <div className="sec-head">ขั้นตอนการใช้งาน</div>
          <div className="card" style={{ padding: '14px' }}>
            <div className="flex flex-col">
              <StepRow num="1" label="ลงทะเบียนข้อมูลแปลงนา" sub="ทำครั้งเดียว ไม่ต้องกรอกซ้ำ" />
              <StepRow num="2" label="บันทึกข้อมูลเตรียมนา" sub="แค่ 3 คำถาม ก่อนลงเมล็ด" />
              <StepRow num="3" label="รับคาร์บอนเครดิต" sub="IoT sensor บันทึกให้อัตโนมัติ" last />
            </div>
          </div>

          <div className="tip">
            <div>
              <div className="text-[13px] font-extrabold text-on-surface mb-1">IoT Sensor พร้อมทำงานแล้ว</div>
              <div className="text-xs text-on-surf-var leading-relaxed">
                เครื่องวัดก๊าซ CH₄ และ CO₂ ในแปลงนาของท่านกำลังทำงานอยู่ ท่านแค่บันทึกข้อมูลที่เครื่องวัดไม่ได้เท่านั้น
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button className="btn" onClick={() => goTo('s1', 'next')}>
          เริ่มลงทะเบียน &nbsp;→
        </button>
      </div>
    </div>
  )
}

function StepRow({ num, label, sub, last }) {
  return (
    <div className={`flex gap-3.5 py-2.5 ${last ? '' : 'border-b border-surf-var'}`}>
      <div className="w-9 h-9 rounded-[18px] bg-primary flex items-center justify-center text-base font-extrabold text-white shrink-0">
        {num}
      </div>
      <div>
        <div className="text-sm font-extrabold text-on-surface">{label}</div>
        <div className="text-xs text-on-surf-var mt-0.5">{sub}</div>
      </div>
    </div>
  )
}