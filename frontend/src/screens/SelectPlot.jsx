import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import AppShell from '../components/layout/AppShell.jsx'

const NAV_ITEMS = (navigate) => [
  { key: 'dashboard', label: 'หน้าหลัก', onClick: () => navigate('/select-plot') },
  { key: 'milestones', label: 'การเจริญเติบโต', onClick: () => navigate('/milestones') },
  { key: 'my-plots', label: 'แปลงของฉัน', onClick: () => navigate('/my-plots') },
]

export default function SelectPlot() {
  const navigate = useNavigate()
  const { plots, loading, setCurrentPlotId, refreshPlots } = useAuth()

  const handleSelect = (plotId) => {
    setCurrentPlotId(plotId)
    navigate(`/dashboard/${plotId}`)
  }

  if (loading) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" brandTitle="AgriCarbon" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <div className="flex items-center justify-center h-40 text-on-surf-var text-sm">กำลังโหลด...</div>
        </div>
      </AppShell>
    )
  }

  if (!plots || plots.length === 0) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" brandTitle="AgriCarbon" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <ErrorState message="ไม่พบแปลงนาของท่าน" onRetry={refreshPlots} />
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" brandTitle="AgriCarbon" showMobileNav={false}>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
        <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50 md:hidden" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="text-lg font-extrabold text-primary">AgriCarbon</div>
          <div className="text-xs font-bold text-on-surf-var">เลือกแปลงนา</div>
        </div>
        <div className="scroll-area">
          <div className="p-4 md:p-0 md:max-w-3xl md:w-full md:mx-auto md:pt-8">
            <div className="text-base font-extrabold text-on-surface mb-1">เลือกแปลงนาของท่าน</div>
            <div className="text-xs text-on-surf-var mb-4">ท่านมี {plots.length} แปลงนา กรุณาเลือกแปลงที่ต้องการดู</div>
            {plots.map((plot) => (
              <button key={plot.id} onClick={() => handleSelect(plot.id)}
                className="w-full bg-white rounded-[20px] p-4 mb-3 flex items-center gap-3.5 cursor-pointer text-left transition-all active:scale-[0.98]"
                style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
                <div className="w-[52px] h-[52px] rounded-[26px] bg-primary-light flex items-center justify-center text-xl shrink-0">🌾</div>
                <div className="flex-1">
                  <div className="text-base font-extrabold text-on-surface">{plot.plotName}</div>
                  <div className="text-xs text-on-surf-var mt-0.5">{plot.areaRai} ไร่ • {plot.riceVariety}</div>
                </div>
                <div className="text-xl text-on-surf-var">→</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  )
}
