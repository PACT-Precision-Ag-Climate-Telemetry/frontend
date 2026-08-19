// frontend/src/components/layout/WizardShell.jsx
import { BRAND_NAME } from '../../brand.js'

const STEPS = [
  { key: 'farmer', label: 'ข้อมูลเกษตรกร' },
  { key: 'history', label: 'ประวัติทำนา' },
  { key: 'plot', label: 'แปลงนา' },
  { key: 'prep', label: 'เตรียมนา' },
  { key: 'confirm', label: 'ยืนยัน' },
]

export default function WizardShell({ currentStep, allDone = false, children }) {
  const stepIndex = STEPS.findIndex((s) => s.key === currentStep)

  return (
    <div className="relative w-full md:flex" style={{ minHeight: '100dvh' }}>
      <div className="hidden md:flex md:w-[380px] md:shrink-0 md:flex-col bg-primary text-white p-8">
        <div className="text-xl font-extrabold">{BRAND_NAME}</div>
        <div className="text-sm opacity-70 mt-1">เข้าร่วมโครงการคาร์บอนเครดิต</div>
        {currentStep && (
          <div className="flex flex-col gap-2.5 mt-10">
            {STEPS.map((s, i) => {
              const done = allDone || i < stepIndex
              const active = !allDone && i === stepIndex
              return (
                <div
                  key={s.key}
                  className="text-sm"
                  style={{
                    opacity: done || active ? 1 : 0.45,
                    fontWeight: active ? 800 : 600,
                    color: active ? '#a8e7c5' : 'white',
                  }}
                >
                  {done ? `✓ ${s.label}` : s.label}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* `relative` + explicit min-height gives this the containing block each screen's own
          `absolute inset-0` root div needs — without it, that positioning would resolve against
          this whole flex row (including the left panel) instead of just this column. */}
      <div
        className="relative w-full md:flex-1 md:flex md:justify-center md:items-start md:overflow-y-auto"
        style={{ minHeight: '100dvh' }}
      >
        <div className="w-full md:max-w-xl md:my-10">
          {children}
        </div>
      </div>
    </div>
  )
}
