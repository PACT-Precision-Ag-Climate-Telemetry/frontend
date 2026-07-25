export default function StepBar({ currentStep }) {
  const steps = [
    { key: 'farmer', label: 'ข้อมูลเกษตรกร' },
    { key: 'history', label: 'ประวัติทำนา' },
    { key: 'plot', label: 'แปลงนา' },
    { key: 'prep', label: 'เตรียมนา' },
    { key: 'confirm', label: 'ยืนยัน' },
  ]
  const stepIndex = steps.findIndex((s) => s.key === currentStep)
  const fillWidths = { farmer: '5%', history: '27%', plot: '50%', prep: '73%', confirm: '95%' }

  return (
    <div className="step-bar">
      <div className="step-labels">
        {steps.map((s, i) => (
          <div
            key={s.key}
            className={`step-label ${i === stepIndex ? 'active' : ''} ${i < stepIndex ? 'done' : ''}`}
          >
            {i < stepIndex ? `✓ ${s.label}` : s.label}
          </div>
        ))}
      </div>
      <div className="step-track">
        <div className="step-fill" style={{ width: fillWidths[currentStep] || '0%' }} />
      </div>
    </div>
  )
}