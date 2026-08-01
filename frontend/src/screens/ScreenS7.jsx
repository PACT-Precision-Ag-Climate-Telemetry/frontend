import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomNav from '../components/ui/BottomNav.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { getDashboard, getMilestones, recordMilestone } from '../api/client.js'
import ErrorState from '../components/ui/ErrorState.jsx'
import AppShell from '../components/layout/AppShell.jsx'

const NAV_ITEMS = (navigate) => [
  { key: 'dashboard', label: 'หน้าหลัก', onClick: () => navigate('/select-plot') },
  { key: 'milestones', label: 'การเจริญเติบโต', onClick: () => navigate('/milestones') },
  { key: 'my-plots', label: 'แปลงของฉัน', onClick: () => navigate('/my-plots') },
]

export default function ScreenS7({ showToast }) {
  const navigate = useNavigate()
  const { currentPlotId, plots: authPlots } = useAuth()
  const [seasonId, setSeasonId] = useState(null)
  const [milestones, setMilestones] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [retryTick, setRetryTick] = useState(0)
  const seasonIdRef = useRef(seasonId)
  seasonIdRef.current = seasonId

  const milestoneDefs = [
    { type: 'seedling', label: 'ระยะกล้า', description: 'เริ่มงอก 7-10 วันหลังหว่าน', advice: 'รักษาระดับน้ำ 3-5 ซม.' },
    { type: 'tillering', label: 'ระยะแตกกอ', description: '20-30 วันหลังหว่าน', advice: 'เริ่ม AWD — ปล่อยแห้ง 1-2 ครั้ง' },
    { type: 'booting', label: 'ระยะตั้งท้อง', description: '45-55 วันหลังหว่าน', advice: 'ห้ามปล่อยแห้ง — ต้องมีน้ำ 3-5 ซม.' },
    { type: 'heading', label: 'ระยะออกรวง', description: '60-70 วันหลังหว่าน', advice: 'ห้ามปล่อยแห้ง — ต้องมีน้ำ 3-5 ซม.' },
    { type: 'harvest', label: 'ระยะเก็บเกี่ยว', description: '105-120 วันหลังหว่าน', advice: 'ระบายน้ำออก 2 สัปดาห์ก่อนเกี่ยว' },
  ]

  useEffect(() => {
    async function fetchData(isInitial) {
      if (isInitial) { setLoading(true); setError(null) } else { setRefreshing(true) }
      try {
        const pid = currentPlotId || authPlots?.[0]?.id
        if (!pid) {
          if (isInitial) setError('ไม่พบแปลงนา กรุณาเลือกแปลงนาก่อน')
          return
        }

        let sid = seasonIdRef.current
        if (!sid) {
          const dash = await getDashboard(pid).catch(() => null)
          if (dash?.seasonId) { sid = dash.seasonId; setSeasonId(sid) }
        }
        if (sid) setMilestones(await getMilestones(sid).catch(() => []))
      } catch (e) {
        if (isInitial) setError(e.message)
      } finally {
        if (isInitial) setLoading(false); else setRefreshing(false)
      }
    }
    fetchData(true)
    const interval = setInterval(() => fetchData(false), 5000)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryTick])

  const recordedTypes = new Set(milestones.map((m) => m.milestoneType))
  const nextMilestoneIndex = milestoneDefs.findIndex((d) => !recordedTypes.has(d.type))
  const nextMilestone = nextMilestoneIndex >= 0 ? milestoneDefs[nextMilestoneIndex] : null

  const handleRecord = async () => {
    if (!seasonId || !nextMilestone) return
    setSubmitting(true)
    try {
      const result = await recordMilestone(seasonId, { milestoneType: nextMilestone.type, recordedDate: new Date().toISOString() })
      setMilestones((prev) => [result, ...prev])
      showToast(`บันทึก${nextMilestone.label}แล้ว`)
    } catch (e) {
      showToast('บันทึกไม่สำเร็จ: ' + e.message)
    } finally {
      setSubmitting(false)
    }
  }

  const totalSteps = milestoneDefs.length
  const completedSteps = recordedTypes.size
  const progressPct = Math.round((completedSteps / totalSteps) * 100)

  if (loading) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="milestones" brandTitle="AgriCarbon" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลดข้อมูล...</div>
        </div>
      </AppShell>
    )
  }
  if (error) {
    return (
      <AppShell navItems={NAV_ITEMS(navigate)} activeKey="milestones" brandTitle="AgriCarbon" showMobileNav={false}>
        <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
          <ErrorState message={error} onRetry={() => { setError(null); setLoading(true); setRetryTick((t) => t + 1) }} />
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell navItems={NAV_ITEMS(navigate)} activeKey="milestones" brandTitle="AgriCarbon" showMobileNav={false}>
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface md:static md:h-auto">
        <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50 md:hidden" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
          <div className="text-lg font-extrabold text-primary">AgriCarbon</div>
          <div className="text-sm font-bold text-on-surf-var">นาปี 2569</div>
        </div>

        <div className="scroll-area">
          <div className="p-4 pb-4 md:max-w-2xl md:w-full md:mx-auto md:pt-8">
          {/* Progress bar */}
          <div className="bg-white rounded-[20px] p-5 mb-3.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
            <div className="text-sm font-extrabold text-on-surface mb-2">ความคืบหน้าฤดูกาล</div>
            <div className="relative h-2 bg-surf-var rounded-[3px] mb-2">
              <div className="absolute h-full bg-primary rounded-[3px] transition-all" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="text-xs font-bold text-on-surf-var">{completedSteps}/{totalSteps} ระยะ • {progressPct}%</div>
          </div>

          {/* Done milestones */}
          {milestones.map(m => {
            const def = milestoneDefs.find(d => d.type === m.milestoneType)
            if (!def) return null
            return (
              <div key={m.id} className="bg-white rounded-[20px] p-4 mb-2.5 flex items-center gap-3.5 opacity-70" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
                <div className="w-[52px] h-[52px] rounded-[26px] bg-primary flex items-center justify-center text-2xl shrink-0">✓</div>
                <div className="flex-1">
                  <div className="text-base font-extrabold text-on-surface">{def.label}</div>
                  <div className="text-xs text-success font-bold mt-0.5">✓ บันทึกแล้ว {new Date(m.recordedDate).toLocaleDateString('th')}</div>
                  <div className="text-xs text-on-surf-var mt-1">{def.advice}</div>
                </div>
              </div>
            )
          })}

          {/* Active milestone */}
          {nextMilestone && (
            <div className="bg-primary-light rounded-[20px] p-4 mb-2.5" style={{ border: '2px solid #0f5238', boxShadow: '0 4px 16px rgba(15,82,56,.15)' }}>
              <div className="flex items-center gap-3.5 mb-3.5">
                <div className="w-[52px] h-[52px] rounded-[26px] bg-sec-cont flex items-center justify-center text-2xl shrink-0 animate-pulse-slow">
                  {completedSteps + 1}
                </div>
                <div className="flex-1">
                  <div className="text-base font-extrabold text-on-surface">{nextMilestone.label}</div>
                  <div className="text-xs text-on-surf-var mt-0.5">{nextMilestone.description}</div>
                  <div className="text-xs text-on-surf-var mt-1">{nextMilestone.advice}</div>
                </div>
              </div>
              <button
                onClick={handleRecord}
                className="w-full h-[52px] rounded-[26px] border-none text-white text-base font-extrabold cursor-pointer flex items-center justify-center gap-2"
                style={{ background: '#0f5238', boxShadow: '0 4px 16px rgba(15,82,56,.3)' }}
              >
                กดเพื่อบันทึกวันนี้
              </button>
            </div>
          )}

          {/* Locked milestones */}
          {nextMilestone && milestoneDefs.slice(nextMilestoneIndex + 1).map((def) => (
            <div key={def.type} className="bg-white rounded-[20px] p-4 opacity-40 flex items-center gap-3.5 mb-2.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
              <div className="w-[52px] h-[52px] rounded-[26px] bg-surf-var flex items-center justify-center text-2xl shrink-0" />
              <div className="flex-1">
                <div className="text-base font-extrabold text-on-surface">{def.label}</div>
                <div className="text-xs text-on-surf-var mt-0.5">รอบันทึกขั้นตอนก่อนหน้า</div>
                <div className="text-xs text-on-surf-var mt-1">{def.advice}</div>
              </div>
            </div>
          ))}

          {completedSteps === totalSteps && (
            <div className="text-center py-4 text-success text-lg font-extrabold">
              🎉 ครบทุกระยะ — พร้อมเก็บเกี่ยว!
            </div>
          )}
          </div>
        </div>

        <BottomNav active="milestones" />
      </div>
    </AppShell>
  )
}
