import { useNavigate } from 'react-router-dom'

// โครงหน้าจอเปล่า — รายการแปลงเป็น placeholder เพื่อดู layout เท่านั้น
const PLACEHOLDER_PLOTS = [
  { id: 1, plot_name: 'แปลงนาของสมชาย', area_rai: 15, rice_variety: 'กข43', status: 'active' },
  { id: 2, plot_name: 'แปลงนาแปลงที่ 2', area_rai: 8, rice_variety: 'ขาวดอกมะลิ 105', status: 'active' },
]

export default function SelectPlot() {
  const navigate = useNavigate()
  const plots = PLACEHOLDER_PLOTS

  const handleSelect = (plotId) => {
    navigate(`/dashboard/${plotId}`)
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-[19px] font-extrabold text-primary">AgriCarbon</div>
        <div className="text-xs font-bold text-on-surf-var">เลือกแปลงนา</div>
      </div>

      <div className="scroll-area">
        <div className="p-4">
          <div className="text-base font-extrabold text-on-surface mb-1">เลือกแปลงนาของท่าน</div>
          <div className="text-xs text-on-surf-var mb-4">ท่านมี {plots.length} แปลงนา กรุณาเลือกแปลงที่ต้องการดู</div>

          {plots.map((plot) => (
            <button
              key={plot.id}
              onClick={() => handleSelect(plot.id)}
              className="w-full bg-white rounded-[20px] p-4 mb-3 flex items-center gap-3.5 cursor-pointer text-left transition-all active:scale-[0.98]"
              style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}
            >
              <div className="w-[52px] h-[52px] rounded-[26px] bg-primary-light flex items-center justify-center text-[22px] shrink-0">
                🌾
              </div>
              <div className="flex-1">
                <div className="text-base font-extrabold text-on-surface">{plot.plot_name}</div>
                <div className="text-xs text-on-surf-var mt-0.5">
                  {plot.area_rai} ไร่ • {plot.rice_variety}
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="live-dot" />
                  <span className="text-[11px] font-bold text-success">
                    {plot.status === 'active' ? 'กำลังดำเนินการ' : plot.status}
                  </span>
                </div>
              </div>
              <div className="text-xl text-on-surf-var">→</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
