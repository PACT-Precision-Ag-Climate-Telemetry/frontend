import { STATUS_COLOR_MAP } from './statusColors.js'

export default function SensorGrid({ gas, soil }) {
  const supplementary = gas?.is_supplementary_only === true
  const sensors = [
    {
      label: 'มีเทน CH₄',
      value: gas.ch4_ppm?.toFixed(1) || '0',
      unit: 'ppm',
      barColor: STATUS_COLOR_MAP.yellow,
      barPct: Math.min(100, (gas.ch4_ppm || 0) * 10),
      status: 'ปกติ',
      statusColor: STATUS_COLOR_MAP.yellow,
      supplementary,
    },
    {
      label: 'CO₂',
      value: gas.co2_ppm?.toFixed(0) || '0',
      unit: 'ppm',
      barColor: '#0f5238',
      barPct: Math.min(100, ((gas.co2_ppm || 420) - 380) / 3),
      status: 'ปกติ',
      statusColor: STATUS_COLOR_MAP.green,
      supplementary,
    },
    {
      label: 'ความชื้นดิน',
      value: soil.moisture_pct?.toFixed(0) || '0',
      // Was "%VWC" — volumetric water content, a soil-science unit that told a farmer nothing the
      // label above it had not already said, and that no other figure on this screen needed.
      unit: '%',
      barColor: '#2d6a4f',
      barPct: soil.moisture_pct || 50,
      status: soil.status === 'normal' ? 'ปกติ' : 'เตือน',
      statusColor: soil.status === 'normal' ? STATUS_COLOR_MAP.green : STATUS_COLOR_MAP.orange,
      supplementary: false,
    },
  ]
  return (
    <div className="grid grid-cols-3 gap-2.5 mb-2.5">
      {sensors.map((s) => (
        <div key={s.label} className="bg-white rounded-[20px] p-3.5 relative" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
          {s.supplementary && (
            <div
              className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-warn-bg border border-warn-border flex items-center justify-center text-2xs font-bold cursor-help"
              style={{ color: STATUS_COLOR_MAP.orange }}
              title={gas?.disclaimer || 'ข้อมูลเสริม ไม่ใช่ค่าที่ใช้คำนวณเครดิต'}
            >
              ⓘ
            </div>
          )}
          <div className="text-2xs font-bold text-on-surf-var mb-1">{s.label}</div>
          <div className="text-2xl font-extrabold text-on-surface leading-none">{s.value}</div>
          <div className="text-2xs text-on-surf-var mb-1.5">{s.unit}</div>
          <div className="h-[5px] bg-surf-var rounded-[3px] overflow-hidden">
            <div className="h-full rounded-[3px]" style={{ width: `${s.barPct}%`, background: s.barColor }} />
          </div>
          <div className="text-2xs font-bold mt-1" style={{ color: s.statusColor }}>{s.status}</div>
          {s.supplementary && (
            <div className="text-2xs font-bold mt-0.5 leading-tight" style={{ color: STATUS_COLOR_MAP.orange }}>
              ข้อมูลเสริม
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
