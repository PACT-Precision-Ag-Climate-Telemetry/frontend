import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import BottomNav from '../components/ui/BottomNav.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { getDashboard, getAwdCycles, getDevices } from '../api/client.js'
import ErrorState from '../components/ui/ErrorState.jsx'
import DeviceMap from '../components/DeviceMap.jsx'
import AppShell from '../components/layout/AppShell.jsx'

const NAV_ITEMS = (navigate) => [
  { key: 'dashboard', label: 'หน้าหลัก', onClick: () => navigate('/select-plot') },
  { key: 'milestones', label: 'การเจริญเติบโต', onClick: () => navigate('/milestones') },
  { key: 'my-plots', label: 'แปลงของฉัน', onClick: () => navigate('/my-plots') },
]

const WATER_CATEGORY_LABELS = {
  multiple_drainage: 'เปียกสลับแห้ง (หลายครั้ง)',
  single_drainage: 'เปียกสลับแห้ง (ครั้งเดียว)',
  continuous_flooding: 'น้ำขังตลอด',
}

// Semantic meaning behind each key (backend sends these color-key strings directly, e.g.
// `awd.statusColor`, so the keys themselves stay green/yellow/orange/red/gray — but every card
// pulls its badge color AND its background tint from the SAME key here, which is what keeps
// them paired instead of mismatched):
//   green  = success / ปกติ, no action needed
//   yellow = caution / เฝ้าระวัง, approaching a threshold
//   orange = warning / ต้องดำเนินการ, action needed now
//   red    = danger / วิกฤต, most severe
//   gray   = neutral / ไม่ทราบสถานะ, insufficient data
const STATUS_COLOR_MAP = { green: '#1a7a45', yellow: '#f59e0b', orange: '#e65100', red: '#c0392b', gray: '#707973' }
const STATUS_BG_MAP = { green: '#e2f5eb', yellow: '#fff3cd', orange: '#fff3e0', red: '#ffebee', gray: '#f0f0f0' }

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

export default function ScreenS6({ showToast }) {
  const navigate = useNavigate()
  const { plotId: paramPlotId } = useParams()
  const { plots: authPlots } = useAuth()
  const [plotId, setPlotId] = useState(paramPlotId || null)
  const [plots, setPlots] = useState([])
  const [dash, setDash] = useState(null)
  const [awdCycles, setAwdCycles] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastRefresh, setLastRefresh] = useState(null)
  const [error, setError] = useState(null)
  const [retryTick, setRetryTick] = useState(0)
  const [sensorExpanded, setSensorExpanded] = useState(false)
  const [chartTab, setChartTab] = useState('water')
  const [mapExpanded, setMapExpanded] = useState(false)
  const [plotDevice, setPlotDevice] = useState(null)
  const plotIdRef = useRef(plotId)
  plotIdRef.current = plotId

  useEffect(() => { if (paramPlotId) setPlotId(paramPlotId) }, [paramPlotId])
  useEffect(() => { if (authPlots?.length) setPlots(authPlots) }, [authPlots])

  useEffect(() => {
    if (!plotId) return
    let cancelled = false

    async function fetchDashboard(isInitial) {
      if (isInitial) setLoading(true); else setRefreshing(true)
      try {
        const data = await getDashboard(plotIdRef.current)
        if (!cancelled) { setDash(data); setLastRefresh(new Date()) }
      } catch (e) {
        if (isInitial && !cancelled) setError(e.message)
      } finally {
        if (!cancelled) { if (isInitial) setLoading(false); else setRefreshing(false) }
      }
    }

    async function fetchAwdCycles() {
      try {
        const cycles = await getAwdCycles(plotIdRef.current)
        if (!cancelled) setAwdCycles(cycles)
      } catch { /* non-fatal */ }
    }

    fetchDashboard(true)
    fetchAwdCycles()
    const interval = setInterval(() => { fetchDashboard(false); fetchAwdCycles() }, 5000)
    return () => { cancelled = true; clearInterval(interval) }
  }, [plotId, retryTick])

  useEffect(() => {
    if (!plotId) return
    let cancelled = false
    async function fetchDeviceLocation() {
      const currentPlot = plots.find((p) => p.id === plotId)
      if (!currentPlot?.deviceId) { if (!cancelled) setPlotDevice(null); return }
      try {
        const list = await getDevices()
        const match = list.find((d) => d.id === currentPlot.deviceId)
        if (!cancelled) setPlotDevice(match || null)
      } catch { /* non-fatal — map section just stays hidden */ }
    }
    fetchDeviceLocation()
    return () => { cancelled = true }
  }, [plotId, plots])

  const handleManualRefresh = async () => {
    if (!plotId) return
    setRefreshing(true)
    try {
      const data = await getDashboard(plotId)
      setDash(data)
      setLastRefresh(new Date())
    } catch (e) {
      showToast(e.message)
    } finally {
      setRefreshing(false)
    }
  }

  if (loading) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" brandTitle="AgriCarbon" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลดข้อมูล...</div>
        </div>
      </AppShell>
    )
  }
  if (error) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" brandTitle="AgriCarbon" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <ErrorState message={error} onRetry={() => { setError(null); setLoading(true); setRetryTick((t) => t + 1) }} />
        </div>
      </AppShell>
    )
  }
  if (!dash.awd?.thresholdsCm) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" brandTitle="AgriCarbon" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <div className="flex items-center justify-center h-full text-on-surf-var text-sm">ไม่มีข้อมูลเกณฑ์ AWD</div>
        </div>
      </AppShell>
    )
  }

  const d = dash
  const thresholds = { flood_max: d.awd.thresholdsCm.floodMax, soil_surface: d.awd.thresholdsCm.soilSurface, awd_target: d.awd.thresholdsCm.awdTarget, critical_dry: d.awd.thresholdsCm.criticalDry }

  const statusColor = STATUS_COLOR_MAP[d.awd.statusColor] || '#707973'
  const statusBg = STATUS_BG_MAP[d.awd.statusColor] || '#f0f0f0'
  const statusBorder = statusColor

  const awdForCard = {
    water_level_cm: d.awd.waterLevelCm,
    distance_to_awd_threshold_cm: d.awd.distanceToAwdThresholdCm,
    status_label: d.awd.statusLabel,
    status_color: d.awd.statusColor,
    water_level_data_quality: d.awd.waterLevelDataQuality,
  }
  const gasForGrid = { ch4_ppm: d.gas.ch4Ppm, co2_ppm: d.gas.co2Ppm, is_supplementary_only: d.gas.isSupplementaryOnly, disclaimer: d.gas.disclaimer }
  const soilForGrid = { moisture_pct: d.soil.moisturePct, status: d.soil.status }
  const waterChart = (d.chartWater7d || []).map((p) => ({ label: p.label, value: p.value }))
  const gasChart = (d.chartGas7d || []).map((p) => ({ label: p.label, value: p.value }))
  const cyclesForHistory = (awdCycles || []).map((c) => ({
    id: c.id, cycle_number: c.cycleNumber, phase: c.phase, start_time: c.startTime, end_time: c.endTime,
    water_management_category: c.waterManagementCategory, sf_w_applied: c.sfWApplied, status: c.status,
    data_quality_coverage_pct: c.dataQualityCoveragePct,
  }))

  return (
    <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" brandTitle="AgriCarbon" showMobileNav={false}>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50 md:hidden" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-lg font-extrabold text-primary">AgriCarbon</div>
        <div className="flex items-center gap-1.5 bg-primary-light rounded-[20px] px-3 py-1"><span className="live-dot" /><span className="text-xs font-extrabold text-primary">LIVE</span></div>
        <div className="text-xs text-on-surf-var font-semibold">AGC-{String(d.plotId).slice(-4)}</div>
      </div>

      <div className="scroll-area">
        <div className="px-3.5 pb-4 md:max-w-6xl md:mx-auto md:pt-8 md:w-full">
          {plots.length > 1 && (
            <div className="flex gap-2 mt-3 mb-1 overflow-x-auto">
              {plots.filter((p) => p.deviceId).map((p) => (
                <button key={p.id} onClick={() => { setPlotId(p.id); navigate(`/dashboard/${p.id}`) }}
                  className="shrink-0 px-3 py-1.5 rounded-2xl text-xs font-bold cursor-pointer"
                  style={{ background: plotId === p.id ? '#0f5238' : '#e2f5eb', color: plotId === p.id ? 'white' : '#0f5238', border: plotId === p.id ? 'none' : '1px solid #0f5238' }}>
                  {p.plotName}
                </button>
              ))}
            </div>
          )}
          <div className="md:grid md:grid-cols-3 md:gap-3 md:items-stretch">
            <CreditCard
              credit={d.totalCreditTco2e}
              area={d.areaRai}
              disclaimer={d.creditIsInternalApproximation ? d.creditDisclaimer : null}
            />
            <div className="md:contents">
              <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1.5 md:hidden">SENSOR</div>
              <AwdCard awd={awdForCard} thresholds={thresholds} statusColor={statusColor} statusBg={statusBg} statusBorder={statusBorder} />
            </div>
            <AdvisoryCard advisory={d.advisory} />
          </div>

          {/* Desktop grid order (md:order-*) intentionally diverges from DOM/mobile order:
              mobile keeps the original stacked flow (map → sensors → chart → history), while
              desktop places the map and CH4/CO2/soil sensor row side by side at the same level,
              then the AWD history, then the 7-day chart spanning the full grid width at the
              bottom — per the requested desktop redesign. */}
          <div className="md:grid md:grid-cols-2 md:gap-3 md:items-start">
            <div className="md:order-1">
              {plotDevice && (
                <>
                  <button
                    onClick={() => setMapExpanded(!mapExpanded)}
                    className="w-full flex items-center justify-between text-xs font-extrabold text-primary tracking-[0.06em] my-2 bg-white rounded-[14px] px-4 py-2.5 md:hidden"
                    style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}
                  >
                    <span>ตำแหน่งแปลงนา</span>
                    <span className="text-on-surf-var">{mapExpanded ? '▲' : '▼'}</span>
                  </button>
                  <div className={`mb-2.5 ${mapExpanded ? '' : 'hidden md:block'}`}>
                    <div className="hidden md:block text-xs font-extrabold text-primary tracking-[0.06em] mb-2">ตำแหน่งแปลงนา</div>
                    <DeviceMap devices={[{ ...plotDevice, plotName: d.plotName }]} height="260px" zoom={15} />
                  </div>
                </>
              )}
            </div>

            <div className="md:order-2">
              <button
                onClick={() => setSensorExpanded(!sensorExpanded)}
                className="w-full flex items-center justify-between text-xs font-extrabold text-primary tracking-[0.06em] my-2 bg-white rounded-[14px] px-4 py-2.5 md:hidden"
                style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}
              >
                <span>เซนเซอร์เสริม (CH₄ · CO₂ · ความชื้น)</span>
                <span className="text-on-surf-var">{sensorExpanded ? '▲' : '▼'}</span>
              </button>
              <div className={sensorExpanded ? '' : 'hidden md:block'}>
                <div className="hidden md:block text-xs font-extrabold text-primary tracking-[0.06em] mb-2">เซนเซอร์เสริม (CH₄ · CO₂ · ความชื้น)</div>
                <SensorGrid gas={gasForGrid} soil={soilForGrid} />
              </div>
            </div>

            <div className="md:order-3 md:col-span-2">
              <AwdCycleHistory cycles={cyclesForHistory} />
              {d.alerts?.length > 0 && <AlertsList alerts={d.alerts.map((a) => ({ id: a.id, severity: a.severity, message: a.message, created_at: a.createdAt }))} />}
              <ClimateInsightCard climate={d.climate} />
            </div>

            <div className="md:order-4 md:col-span-2">
              {(gasChart.length > 0 || waterChart.length > 0) && (
                <>
                  <div className="flex gap-2 my-1.5">
                    <button
                      onClick={() => setChartTab('water')}
                      className="flex-1 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer"
                      style={{ background: chartTab === 'water' ? '#0f5238' : '#e2f5eb', color: chartTab === 'water' ? 'white' : '#0f5238' }}
                    >ระดับน้ำ 7 วัน</button>
                    <button
                      onClick={() => setChartTab('gas')}
                      className="flex-1 py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer"
                      style={{ background: chartTab === 'gas' ? '#0f5238' : '#e2f5eb', color: chartTab === 'gas' ? 'white' : '#0f5238' }}
                    >CH₄ 7 วัน</button>
                  </div>
                  {chartTab === 'water' && waterChart.length > 0 && (
                    <ChartSection
                      data={waterChart}
                      maxV={Math.max(...waterChart.map((p) => Math.abs(p.value)), 1)}
                      color="#0ea5e9"
                      showThresholdLines
                      thresholds={thresholds}
                      rainData={d.climate?.dataAvailable ? (d.climate.chart7d || []).map((p) => ({ label: p.label, value: p.rainMm })) : null}
                    />
                  )}
                  {chartTab === 'gas' && gasChart.length > 0 && (
                    <ChartSection data={gasChart} maxV={Math.max(...gasChart.map((p) => p.value), 1)} color="#2d6a4f" />
                  )}
                </>
              )}
            </div>
          </div>

          {lastRefresh && (
            <div className="flex items-center justify-center gap-2 mt-2">
              <span className="text-2xs text-on-surf-var opacity-50">อัปเดตล่าสุด: {lastRefresh.toLocaleTimeString('th')}</span>
              <button onClick={handleManualRefresh} disabled={refreshing} className="text-2xs font-bold text-primary px-2 py-1 rounded-lg bg-primary-light disabled:opacity-50">{refreshing ? '...' : '↻ รีเฟรช'}</button>
            </div>
          )}
        </div>
      </div>

      <BottomNav active="dashboard" />
      </div>
    </AppShell>
  )
}

function CreditCard({ credit, area, disclaimer }) {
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

function AdvisoryCard({ advisory }) {
  const [expanded, setExpanded] = useState(false)
  if (!advisory) return null

  const colorKey = ADVISORY_COLOR_KEY[advisory.action] || 'gray'
  const color = STATUS_COLOR_MAP[colorKey]
  const bg = STATUS_BG_MAP[colorKey]
  const label = ADVISORY_LABELS[advisory.action] || advisory.action

  return (
    <div className="rounded-3xl p-5 mb-2.5 md:mb-0 h-full flex flex-col justify-between" style={{ background: bg, border: `2px solid ${color}`, boxShadow: `0 4px 20px ${color}20` }}>
      <div>
        <div className="text-xs font-extrabold tracking-[0.06em] mb-2" style={{ color }}>คำแนะนำการให้น้ำ</div>
        <div className="inline-block rounded-2xl px-4 py-1.5 mb-2" style={{ backgroundColor: color }}>
          <div className="text-sm font-extrabold text-white">{label}</div>
        </div>
        <div className="text-sm text-on-surface leading-relaxed">{advisory.reasonText}</div>
      </div>

      {advisory.variablesUsed?.length > 0 && (
        <div>
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-2xs font-bold mt-2 underline cursor-pointer bg-transparent border-none p-0"
            style={{ color }}
          >
            {expanded ? 'ซ่อนเหตุผล ▲' : 'ดูเหตุผล ▼'}
          </button>
          {expanded && (
            <div className="mt-2 pt-2 border-t" style={{ borderColor: `${color}30` }}>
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

function AwdCard({ awd, thresholds, statusColor, statusBg, statusBorder }) {
  const wl = awd.water_level_cm
  const { flood_max, soil_surface, awd_target, critical_dry } = thresholds
  const rangeMin = critical_dry
  const rangeMax = flood_max
  const rangeSpan = rangeMax - rangeMin

  const pct = Math.max(0, Math.min(100, ((rangeMax - wl) / rangeSpan) * 100))
  const marker0Pct = Math.max(0, Math.min(100, ((rangeMax - soil_surface) / rangeSpan) * 100))
  const markerAwdPct = Math.max(0, Math.min(100, ((rangeMax - awd_target) / rangeSpan) * 100))

  return (
    <div className="rounded-3xl p-5 mb-2.5 md:mb-0 h-full flex flex-col justify-between" style={{ background: statusBg, border: `2px solid ${statusBorder}`, boxShadow: `0 4px 20px ${statusBorder}20` }}>
      <div className="flex justify-between items-start mb-3.5">
        <div>
          <div className="text-xs font-extrabold tracking-[0.06em] mb-1" style={{ color: statusColor }}>ระดับน้ำ AWD</div>
          <div className="flex items-baseline gap-1.5">
            <div className="text-4xl md:text-3xl font-extrabold text-primary leading-none">{wl.toFixed(1)}</div>
            <div className="text-md font-bold text-on-surf-var">ซม.</div>
          </div>
          {awd.distance_to_awd_threshold_cm != null && (
            <div className="text-2xs text-on-surf-var mt-1">
              อีก {awd.distance_to_awd_threshold_cm.toFixed(1)} ซม. ถึงเกณฑ์ AWD
            </div>
          )}
        </div>
        <div className="rounded-2xl px-4 py-1.5 mt-1 shrink-0 max-w-[45%] text-right" style={{ backgroundColor: statusColor }}>
          <div className="text-sm font-extrabold text-white">{awd.status_label}</div>
        </div>
      </div>
      <div>
      <div className="relative h-2.5 bg-surf-var rounded-[5px] mt-1">
        <div
          className="absolute h-full"
          style={{ left: `${marker0Pct}%`, transform: 'translateX(-50%)', width: '2px', backgroundColor: '#707973', opacity: 0.6 }}
          title="ผิวดิน"
        />
        <div
          className="absolute h-full"
          style={{ left: `${markerAwdPct}%`, transform: 'translateX(-50%)', width: '2px', backgroundColor: '#c0392b', opacity: 0.7 }}
          title="เกณฑ์ AWD"
        />
        <div
          className="absolute h-full rounded-[3px]"
          style={{ left: `${pct}%`, transform: 'translateX(-50%)', width: '4px', backgroundColor: statusColor, boxShadow: `0 0 0 3px white` }}
        />
      </div>
      <div className="flex justify-between text-2xs font-semibold mt-1.5">
        <span style={{ color: '#707973' }}>│ ผิวดิน (0)</span>
        <span style={{ color: '#c0392b' }}>│ เกณฑ์ AWD ({awd_target})</span>
      </div>
      {awd.water_level_data_quality === 'unconfirmed' && (
        <div className="text-2xs text-on-surf-var mt-2 flex items-center gap-1">
          <span>⚠</span>
          <span>ข้อมูลระดับน้ำยังไม่ยืนยัน</span>
        </div>
      )}
      </div>
    </div>
  )
}

function SensorGrid({ gas, soil }) {
  const supplementary = gas?.is_supplementary_only === true
  const sensors = [
    {
      label: 'มีเทน CH₄',
      value: gas.ch4_ppm?.toFixed(1) || '0',
      unit: 'ppm',
      barColor: '#f59e0b',
      barPct: Math.min(100, (gas.ch4_ppm || 0) * 10),
      status: 'ปกติ',
      statusColor: '#f59e0b',
      supplementary,
    },
    {
      label: 'CO₂',
      value: gas.co2_ppm?.toFixed(0) || '0',
      unit: 'ppm',
      barColor: '#0f5238',
      barPct: Math.min(100, ((gas.co2_ppm || 420) - 380) / 3),
      status: 'ปกติ',
      statusColor: '#1a7a45',
      supplementary,
    },
    {
      label: 'ความชื้น',
      value: soil.moisture_pct?.toFixed(0) || '0',
      unit: '%VWC',
      barColor: '#2d6a4f',
      barPct: soil.moisture_pct || 50,
      status: soil.status === 'normal' ? 'ปกติ' : 'เตือน',
      statusColor: soil.status === 'normal' ? '#1a7a45' : '#e65100',
      supplementary: false,
    },
  ]
  return (
    <div className="grid grid-cols-3 gap-2.5 mb-2.5">
      {sensors.map((s) => (
        <div key={s.label} className="bg-white rounded-[20px] p-3.5 relative" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
          {s.supplementary && (
            <div
              className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-warn-bg border border-warn-border flex items-center justify-center text-2xs font-bold text-[#e65100] cursor-help"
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
            <div className="text-2xs text-[#e65100] font-bold mt-0.5 leading-tight">
              ข้อมูลเสริม
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function ChartSection({ title, data, maxV, color, showThresholdLines, thresholds, rainData }) {
  const maxH = 72
  const absMax = maxV || 1
  const rainMax = rainData ? Math.max(...rainData.map((r) => r.value ?? 0), 1) : 1

  let marker0Top = null
  let markerAwdTop = null
  if (showThresholdLines && thresholds) {
    const hasNegative = data.some(d => d.value < 0)
    if (hasNegative) {
      marker0Top = maxH / 2
      markerAwdTop = maxH / 2 + (Math.abs(thresholds.awd_target) / absMax) * (maxH / 2)
    }
  }

  return (
    <>
      {title && <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1">{title}</div>}
      <div className="bg-white rounded-[20px] p-4 pb-2.5 mb-2.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
        <div className="relative">
          {showThresholdLines && marker0Top != null && (
            <div
              className="absolute left-0 right-0 border-t border-dashed border-[#707973] opacity-50 pointer-events-none"
              style={{ top: `${marker0Top}px` }}
            >
              <span className="absolute -top-3.5 right-0 text-2xs text-[#707973] font-bold bg-white px-1">ผิวดิน</span>
            </div>
          )}
          {showThresholdLines && markerAwdTop != null && (
            <div
              className="absolute left-0 right-0 border-t border-dashed border-[#c0392b] opacity-60 pointer-events-none"
              style={{ top: `${markerAwdTop}px` }}
            >
              <span className="absolute -top-3.5 right-0 text-2xs text-[#c0392b] font-bold bg-white px-1">เกณฑ์ AWD</span>
            </div>
          )}
          <div className="flex items-end h-[72px] gap-[3px] border-b-[1.5px] border-surf-var">
            {data.map((d, i) => {
              const h = Math.max(4, Math.round((Math.abs(d.value) / absMax) * maxH))
              const isNegative = d.value < 0
              const rainValue = rainData?.[i]?.value
              const rainH = rainValue != null ? Math.max(2, Math.round((rainValue / rainMax) * maxH)) : 0
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div className="text-2xs font-bold text-on-surf-var">{typeof d.value === 'number' ? d.value.toFixed(1) : d.value}</div>
                  <div className="w-full flex items-end justify-center gap-0.5">
                    <div className="flex-1 rounded-t-md" style={{ height: `${h}px`, background: isNegative ? '#ef4444' : color }} />
                    {rainData && (
                      <div
                        className="w-1/3 rounded-t-md"
                        style={{ height: rainValue != null ? `${rainH}px` : '0px', background: '#93c5fd' }}
                        title={rainValue != null ? `ฝน ${rainValue.toFixed(1)} มม.` : 'ไม่มีข้อมูลฝนวันนี้'}
                      />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <div className="flex gap-[3px] mt-1">
          {data.map((d, i) => (
            <div key={i} className="flex-1 text-center text-2xs font-semibold text-on-surf-var">{d.label}</div>
          ))}
        </div>
        {rainData && (
          <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-surf-var">
            <div className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
            <span className="text-2xs text-on-surf-var">ระดับน้ำ (ซม.)</span>
            <div className="w-2.5 h-2.5 rounded-sm ml-2" style={{ background: '#93c5fd' }} />
            <span className="text-2xs text-on-surf-var">ฝน (มม.)</span>
          </div>
        )}
      </div>
    </>
  )
}

function AwdCycleHistory({ cycles }) {
  const [expanded, setExpanded] = useState(false)

  if (!cycles || cycles.length === 0) return null

  const formatDate = (iso) => {
    if (!iso) return 'ปัจจุบัน'
    const d = new Date(iso)
    return d.toLocaleDateString('th', { day: 'numeric', month: 'short' })
  }

  return (
    <>
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between text-xs font-extrabold text-primary tracking-[0.06em] my-2 bg-white rounded-[14px] px-4 py-2.5 md:hidden"
        style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}
      >
        <span>ประวัติรอบ AWD</span>
        <span className="text-on-surf-var">{expanded ? '▲' : '▼'}</span>
      </button>
      <div className="hidden md:block text-xs font-extrabold text-primary tracking-[0.06em] mb-2">ประวัติรอบ AWD</div>

      <div className={expanded ? '' : 'hidden md:block'}>
        <div className="bg-white rounded-[20px] p-4 mb-2.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
          {cycles.map((cycle) => {
            const isCompleted = cycle.status === 'completed'
            const categoryLabel = cycle.water_management_category
              ? WATER_CATEGORY_LABELS[cycle.water_management_category] || cycle.water_management_category
              : 'กำลังดำเนินการ'
            const badgeColor = isCompleted && cycle.sf_w_applied != null ? '#1a7a45' : '#707973'
            const badgeBg = isCompleted && cycle.sf_w_applied != null ? '#d4f0e0' : '#f0f0f0'

            return (
              <div key={cycle.id} className="py-2.5 border-b border-surf-var last:border-b-0">
                <div className="flex items-center justify-between mb-1">
                  <div className="text-sm font-extrabold text-on-surface">
                    รอบที่ {cycle.cycle_number} · {formatDate(cycle.start_time)} - {formatDate(cycle.end_time)}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="text-xs text-on-surf-var">
                    {categoryLabel}
                    {cycle.sf_w_applied != null && ` · SFw ${cycle.sf_w_applied}`}
                    {cycle.data_quality_coverage_pct != null && ` · ข้อมูลไม่ยืนยัน ${cycle.data_quality_coverage_pct}%`}
                  </div>
                  <div
                    className="rounded-xl px-2 py-0.5 text-2xs font-extrabold flex items-center gap-1"
                    style={{ background: badgeBg, color: badgeColor }}
                  >
                    {!isCompleted && <span>⚠</span>}
                    {isCompleted ? 'ยืนยันแล้ว' : 'รอข้อมูล'}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}

function AlertsList({ alerts }) {
  if (!alerts || alerts.length === 0) return null
  return (
    <>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1">การแจ้งเตือน</div>
      {alerts.map((a) => (
        <div key={a.id} className="bg-white rounded-[14px] p-3 mb-2 flex items-center gap-3" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
          <div className="w-2 h-2 rounded-full shrink-0" style={{ background: a.severity === 'critical' ? '#e65100' : '#f59e0b' }} />
          <div className="flex-1 text-xs text-on-surf-var">{a.message}</div>
          <div className="text-2xs text-on-surf-var">{new Date(a.created_at).toLocaleDateString('th')}</div>
        </div>
      ))}
    </>
  )
}

function ClimateInsightCard({ climate }) {
  if (!climate?.dataAvailable) return null
  const insight = climate.insight

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2">ภูมิอากาศ</div>
      {insight ? (
        <>
          <div className="text-sm text-on-surface leading-relaxed">{insight.trendText}</div>
          {insight.soilTrendText && (
            <div className="text-sm text-on-surface leading-relaxed mt-1">{insight.soilTrendText}</div>
          )}
          <div className="h-px bg-surf-var my-2.5" />
          <div className="text-sm text-on-surface leading-relaxed">{insight.impactText}</div>
          <div className="flex gap-4 mt-3 pt-3 border-t border-surf-var">
            <div className="text-center">
              <div className="text-md font-extrabold text-primary">{insight.totalRainMm7d.toFixed(1)}</div>
              <div className="text-2xs text-on-surf-var mt-0.5">มม. ฝนสะสม 7 วัน</div>
            </div>
            <div className="text-center">
              <div className="text-md font-extrabold text-primary">{insight.avgTempC7d.toFixed(1)}</div>
              <div className="text-2xs text-on-surf-var mt-0.5">°C เฉลี่ย 7 วัน</div>
            </div>
          </div>
        </>
      ) : (
        <div className="text-sm text-on-surf-var">ข้อมูลยังไม่พอสำหรับวิเคราะห์แนวโน้ม</div>
      )}
      <div className="text-2xs text-on-surf-var mt-2 leading-tight">{climate.disclaimer}</div>
    </div>
  )
}
