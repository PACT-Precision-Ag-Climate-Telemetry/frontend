import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import BottomNav from '../components/ui/BottomNav.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { getDashboard, getAwdCycles, getDevices, getLiveTelemetry } from '../api/client.js'
import ErrorState from '../components/ui/ErrorState.jsx'
import DeviceMap from '../components/DeviceMap.jsx'
import AppShell from '../components/layout/AppShell.jsx'
import { STATUS_COLOR_MAP, STATUS_BG_MAP, WATER } from '../components/dashboard/statusColors.js'
import CreditCard from '../components/dashboard/CreditCard.jsx'
import IrrigationCard from '../components/dashboard/IrrigationCard.jsx'
import AwdCard from '../components/dashboard/AwdCard.jsx'
import LiveTelemetryPanel from '../components/dashboard/LiveTelemetryPanel.jsx'
import ChartSection from '../components/dashboard/ChartSection.jsx'
import AwdCycleHistory from '../components/dashboard/AwdCycleHistory.jsx'
import AlertsList from '../components/dashboard/AlertsList.jsx'
import ClimateInsightCard from '../components/dashboard/ClimateInsightCard.jsx'
import { buildGasChartTabs } from '../components/dashboard/dashboardChartTabs.js'
import { BRAND_NAME } from '../brand.js'

const NAV_ITEMS = (navigate) => [
  { key: 'dashboard', label: 'หน้าหลัก', onClick: () => navigate('/select-plot') },
  { key: 'milestones', label: 'การเจริญเติบโต', onClick: () => navigate('/milestones') },
  { key: 'my-plots', label: 'แปลงของฉัน', onClick: () => navigate('/my-plots') },
]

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
  const [liveTelemetry, setLiveTelemetry] = useState(null)
  const [liveTelemetryError, setLiveTelemetryError] = useState(null)
  const [liveTelemetryLoading, setLiveTelemetryLoading] = useState(false)
  const liveRequestInFlight = useRef(false)
  const liveRequestId = useRef(0)
  const plotIdRef = useRef(plotId)
  plotIdRef.current = plotId

  const refreshLiveTelemetry = useCallback(async () => {
    const requestedPlotId = plotIdRef.current
    if (!requestedPlotId || liveRequestInFlight.current) return

    const requestId = ++liveRequestId.current
    liveRequestInFlight.current = true
    setLiveTelemetryLoading(true)
    try {
      const data = await getLiveTelemetry(requestedPlotId)
      if (requestId === liveRequestId.current && requestedPlotId === plotIdRef.current) {
        setLiveTelemetry(data)
        setLiveTelemetryError(null)
      }
    } catch (e) {
      if (requestId === liveRequestId.current && requestedPlotId === plotIdRef.current) {
        setLiveTelemetryError(e.message)
      }
    } finally {
      if (requestId === liveRequestId.current) {
        liveRequestInFlight.current = false
        setLiveTelemetryLoading(false)
      }
    }
  }, [])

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

  useEffect(() => {
    liveRequestId.current += 1
    liveRequestInFlight.current = false
    setLiveTelemetry(null)
    setLiveTelemetryError(null)

    if (!plotId) {
      setLiveTelemetryLoading(false)
      return undefined
    }

    refreshLiveTelemetry()
    const interval = setInterval(refreshLiveTelemetry, 60_000)
    return () => {
      clearInterval(interval)
      liveRequestId.current += 1
      liveRequestInFlight.current = false
    }
  }, [plotId, refreshLiveTelemetry])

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
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลดข้อมูล...</div>
        </div>
      </AppShell>
    )
  }
  if (error) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <ErrorState message={error} onRetry={() => { setError(null); setLoading(true); setRetryTick((t) => t + 1) }} />
        </div>
      </AppShell>
    )
  }
  if (!dash.awd?.thresholdsCm) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <div className="flex items-center justify-center h-full text-on-surf-var text-sm">ไม่มีข้อมูลเกณฑ์ AWD</div>
        </div>
      </AppShell>
    )
  }

  const d = dash
  const thresholds = { flood_max: d.awd.thresholdsCm.floodMax, soil_surface: d.awd.thresholdsCm.soilSurface, awd_target: d.awd.thresholdsCm.awdTarget, critical_dry: d.awd.thresholdsCm.criticalDry }

  const statusColor = STATUS_COLOR_MAP[d.awd.statusColor] || STATUS_COLOR_MAP.gray
  const statusBg = STATUS_BG_MAP[d.awd.statusColor] || STATUS_BG_MAP.gray
  const statusBorder = statusColor

  const awdForCard = {
    water_level_cm: d.awd.waterLevelCm,
    distance_to_awd_threshold_cm: d.awd.distanceToAwdThresholdCm,
    status_label: d.awd.statusLabel,
    status_color: d.awd.statusColor,
    water_level_data_quality: d.awd.waterLevelDataQuality,
  }
  const waterChart = (d.chartWater7d || []).map((p) => ({ label: p.label, value: p.value }))
  const gasChartTabs = buildGasChartTabs(d)
  const selectedGasChart = gasChartTabs.find((tab) => tab.key === chartTab)
  const forecastChart =
    d.forecast?.dataAvailable && d.forecast.projected.length > 0
      // "วัน" written out. It was abbreviated to "ว", which is not an abbreviation Thai actually uses —
      // it saved about 25px on an axis that thins its labels anyway and has room to spare.
      ? d.forecast.projected.map((p) => ({ label: `+${p.day} วัน`, value: p.levelCm }))
      : null
  const cyclesForHistory = (awdCycles || []).map((c) => ({
    id: c.id, cycle_number: c.cycleNumber, phase: c.phase, start_time: c.startTime, end_time: c.endTime,
    water_management_category: c.waterManagementCategory, sf_w_applied: c.sfWApplied, status: c.status,
    data_quality_coverage_pct: c.dataQualityCoveragePct,
  }))

  return (
    <AppShell navItems={NAV_ITEMS(navigate)} activeKey="dashboard" showMobileNav={false}>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50 md:hidden" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-lg font-extrabold text-primary">{BRAND_NAME}</div>
        <div className="flex items-center gap-1.5 bg-primary-light rounded-[20px] px-3 py-1"><span className="live-dot" /><span className="text-xs font-extrabold text-primary">LIVE</span></div>
        {/* The plot's name, not "AGC-" plus the last four characters of its cuid. That string was
            not an identifier the farmer had ever been shown anywhere else — it read as a serial
            number for a device they own one of. */}
        <div className="text-xs text-on-surf-var font-semibold truncate max-w-[35%] text-right">{d.plotName}</div>
      </div>

      <div className="scroll-area">
        {/* Near enough to edge-to-edge on a laptop: at 1440-1920 the cap never binds and the
            grid runs to a 28px gutter, which is what the dashboard was asked to look like. The
            cap is still there for ultra-wide, where an unbounded three-across grid would stretch
            each card past the width its content was laid out for. */}
        <div className="px-3.5 pb-4 md:max-w-[1600px] md:mx-auto md:px-7 md:pt-8 md:w-full">
          {plots.length > 1 && (
            <div className="flex gap-2 mt-3 mb-1 overflow-x-auto">
              {plots.filter((p) => p.deviceId).map((p) => (
                <button key={p.id} onClick={() => { setPlotId(p.id); navigate(`/dashboard/${p.id}`) }}
                  className="shrink-0 min-h-[44px] px-4 py-1.5 rounded-2xl text-xs font-bold cursor-pointer"
                  style={{ background: plotId === p.id ? '#0f5238' : '#e2f5eb', color: plotId === p.id ? 'white' : '#0f5238', border: plotId === p.id ? 'none' : '1px solid #0f5238' }}>
                  {p.plotName}
                </button>
              ))}
            </div>
          )}
          {/* Two rows on desktop, split by what each card answers rather than by how many fit.
              The top row is state — what this season has earned, and where the water is right
              now — so the two headline figures get half the width each and sit at the same eye
              level. The bottom row is what to do about it: the advice, the projection it rests
              on, and the pump log that corrects the projection. Three cards that are read
              together belong on one line together.

              The top row stretches its two cards to a common height; the bottom row does not.
              That is not inconsistency — it is the same rule applied to different content. Two
              headline figures side by side read as a pair, and a pair with mismatched bottom
              edges reads as broken. Stretching is only safe because both cards distribute their
              slack (the AWD reading centres itself, the credit card's footer anchors) rather than
              pooling it in one dead gap, which is what made the original 3-column stretch leave
              157px of empty green. The bottom row's three cards are independent answers of
              genuinely different lengths, so they stay at items-start. */}
          <div className="md:grid md:grid-cols-2 md:gap-3 md:items-stretch">
            <CreditCard
              credit={d.totalCreditTco2e}
              potential={d.potentialCreditTco2e}
              potentialSeasonDays={d.potentialSeasonDays}
              area={d.areaRai}
              disclaimer={d.creditIsInternalApproximation ? d.creditDisclaimer : null}
            />
            <div className="md:contents">
              <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1.5 md:hidden">SENSOR</div>
              <AwdCard awd={awdForCard} thresholds={thresholds} statusColor={statusColor} statusBg={statusBg} statusBorder={statusBorder} />
            </div>
          </div>

          {/* One card, full width. The pump log used to be a third card here; it now lives inside
              the irrigation card, which is where its subject already was. */}
          <div className="md:mt-3">
            <IrrigationCard
              advisory={d.advisory}
              forecast={d.forecast}
              plotId={plotId}
              pump={d.pump}
              onPumpChange={handleManualRefresh}
            />
          </div>

          {/* Desktop grid order (md:order-*) intentionally diverges from DOM/mobile order:
              mobile keeps the original stacked flow (map → sensors → chart → history), while
              desktop places the map and CH4/CO2/soil sensor row side by side at the same level,
              then the AWD history, then the 7-day chart spanning the full grid width at the
              bottom — per the requested desktop redesign. */}
          <div className="md:grid md:grid-cols-2 md:gap-3 md:items-stretch">
            <div className="md:order-1 md:flex md:h-full md:min-h-0 md:flex-col">
              {plotDevice && (
                <>
                  <button
                    onClick={() => setMapExpanded(!mapExpanded)}
                    className="w-full min-h-[44px] flex items-center justify-between text-xs font-extrabold text-primary tracking-[0.06em] my-2 bg-white rounded-[14px] px-4 py-2.5 md:hidden"
                    style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}
                  >
                    <span>ตำแหน่งแปลงนา</span>
                    <span className="text-on-surf-var">{mapExpanded ? '▲' : '▼'}</span>
                  </button>
                  <div className={`mb-2.5 md:flex md:min-h-0 md:flex-1 md:flex-col ${mapExpanded ? '' : 'hidden md:flex'}`}>
                    <div className="hidden md:block text-xs font-extrabold text-primary tracking-[0.06em] mb-2">ตำแหน่งแปลงนา</div>
                    <div className="h-[260px] md:min-h-0 md:flex-1">
                      <DeviceMap
                        devices={[{ ...plotDevice, plotName: d.plotName }]}
                        height="100%"
                        zoom={d.boundary ? 16 : 15}
                        boundaryGeoJson={d.boundary?.geoJson ?? null}
                      />
                    </div>
                    {/* Shown once, under the map, and only while there is nothing drawn. The
                        dashboard is the screen a farmer opens daily, so it is where they will see
                        this — but drawing happens on แปลงของฉัน, and the prompt says so rather
                        than opening an editor in the middle of the morning water check. */}
                    {!d.boundary && (
                      <button
                        onClick={() => navigate('/my-plots')}
                        className="w-full min-h-[44px] mt-2 text-2xs text-left text-on-surf-var"
                      >
                        ยังไม่ได้วาดขอบเขตแปลง — <span className="font-extrabold text-primary underline underline-offset-4">วาดที่แปลงของฉัน</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="md:order-2">
              <button
                onClick={() => setSensorExpanded(!sensorExpanded)}
                className="w-full min-h-[44px] flex items-center justify-between text-xs font-extrabold text-primary tracking-[0.06em] my-2 bg-white rounded-[14px] px-4 py-2.5 md:hidden"
                style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}
              >
                <span>ข้อมูลสดจากอุปกรณ์</span>
                <span className="text-on-surf-var">{sensorExpanded ? '▲' : '▼'}</span>
              </button>
              <div className={sensorExpanded ? '' : 'hidden md:block'}>
                <div className="hidden md:block text-xs font-extrabold text-primary tracking-[0.06em] mb-2">ข้อมูลสดจากอุปกรณ์</div>
                <LiveTelemetryPanel
                  data={liveTelemetry}
                  loading={liveTelemetryLoading}
                  error={liveTelemetryError}
                  onRefresh={refreshLiveTelemetry}
                />
              </div>
            </div>

            <div className="md:order-3 md:col-span-2">
              <AwdCycleHistory cycles={cyclesForHistory} />
              {d.alerts?.length > 0 && <AlertsList alerts={d.alerts.map((a) => ({ id: a.id, severity: a.severity, message: a.message, created_at: a.createdAt }))} />}
              <ClimateInsightCard climate={d.climate} />
            </div>

            <div className="md:order-4 md:col-span-2">
              {(gasChartTabs.some((tab) => tab.data.length > 0) || waterChart.length > 0) && (
                <>
                  <div className="flex gap-2 my-1.5">
                    <button
                      onClick={() => setChartTab('water')}
                      className="flex-1 min-h-[44px] py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer"
                      style={{ background: chartTab === 'water' ? '#0f5238' : '#e2f5eb', color: chartTab === 'water' ? 'white' : '#0f5238' }}
                    >ระดับน้ำ 7 วัน</button>
                    {gasChartTabs.map((tab) => (
                      <button
                        key={tab.key}
                        onClick={() => setChartTab(tab.key)}
                        className="flex-1 min-h-[44px] py-1.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer"
                        style={{ background: chartTab === tab.key ? '#0f5238' : '#e2f5eb', color: chartTab === tab.key ? 'white' : '#0f5238' }}
                      >{tab.label}</button>
                    ))}
                  </div>
                  {chartTab === 'water' && waterChart.length > 0 && (
                    <ChartSection
                      variant="line"
                      data={waterChart}
                      color={WATER}
                      showThresholdLines
                      thresholds={thresholds}
                      rainData={d.climate?.dataAvailable ? (d.climate.chart7d || []).map((p) => ({ label: p.label, value: p.rainMm })) : null}
                      forecastData={forecastChart}
                    />
                  )}
                  {selectedGasChart?.data.length > 0 && (
                    <ChartSection variant="line" unit="ppm" data={selectedGasChart.data} color={selectedGasChart.color} />
                  )}
                </>
              )}
            </div>
          </div>

          {lastRefresh && (
            <div className="flex items-center justify-center gap-2 mt-2">
              <span className="text-2xs text-on-surf-var opacity-50">{lastRefresh.toLocaleTimeString("th")}</span>
              <button onClick={handleManualRefresh} disabled={refreshing} className="text-2xs font-bold text-primary min-h-[44px] px-4 py-1 rounded-2xl bg-primary-light disabled:opacity-50">{refreshing ? '...' : '↻ รีเฟรช'}</button>
            </div>
          )}
        </div>
      </div>

      <BottomNav active="dashboard" />
      </div>
    </AppShell>
  )
}
