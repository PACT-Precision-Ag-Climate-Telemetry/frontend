import { prisma } from './db.js'
import { THRESHOLDS_CM as DEFAULT_THRESHOLDS_CM } from './awdCycles.js'

const SINGLETON_ID = 'singleton'
const DEFAULT_PREPARE_BUFFER_CM = 5
const DEFAULT_RAIN_EFFECTIVENESS_K = 0.8
// 10% is a starting guess, not a derived figure: it is wide enough to absorb the ordinary error of
// tracing a field with a fingertip on a phone, and narrow enough that a plot declared 15 rai and
// drawn at 12 gets noticed. Admin-editable precisely because field experience will move it.
const DEFAULT_BOUNDARY_DEVIATION_PCT = 10

// Live, admin-editable threshold config (docs/update_enpoints_tor.md #2). Falls back to the
// hardcoded IRRI-standard defaults (awdCycles.js) until an admin ever saves an override, so the
// dashboard/advisory logic works identically to before this existed.
export async function getThresholds() {
  const row = await prisma.thresholdConfig.findUnique({ where: { id: SINGLETON_ID } })
  if (!row) {
    return {
      ...DEFAULT_THRESHOLDS_CM,
      prepareBufferCm: DEFAULT_PREPARE_BUFFER_CM,
      rainEffectivenessK: DEFAULT_RAIN_EFFECTIVENESS_K,
      boundaryDeviationPct: DEFAULT_BOUNDARY_DEVIATION_PCT,
    }
  }
  return {
    floodMax: row.floodMax,
    soilSurface: row.soilSurface,
    awdTarget: row.awdTarget,
    criticalDry: row.criticalDry,
    prepareBufferCm: row.prepareBufferCm,
    rainEffectivenessK: row.rainEffectivenessK,
    boundaryDeviationPct: row.boundaryDeviationPct,
  }
}

export async function updateThresholds(patch) {
  const current = await getThresholds()
  const next = { ...current, ...patch }

  if (!(next.criticalDry < next.awdTarget && next.awdTarget < next.soilSurface && next.soilSurface < next.floodMax)) {
    throw new Error('ค่า threshold ไม่ถูกต้อง: ต้องเรียง criticalDry < awdTarget < soilSurface < floodMax')
  }
  if (!(next.prepareBufferCm > 0)) {
    throw new Error('prepareBufferCm ต้องมากกว่า 0')
  }
  if (!(next.rainEffectivenessK > 0 && next.rainEffectivenessK <= 1)) {
    throw new Error('ค่า k (สัดส่วนฝนที่กลายเป็นน้ำขัง) ต้องอยู่ระหว่าง 0 ถึง 1')
  }
  // Capped at 100 as well as floored above 0: a tolerance of "any difference is fine" is the same
  // as deleting the cross-check, and should be done by removing the warning, not by setting a
  // number so large it never fires.
  if (!(next.boundaryDeviationPct > 0 && next.boundaryDeviationPct <= 100)) {
    throw new Error('เกณฑ์ความต่างของพื้นที่ ต้องอยู่ระหว่าง 0 ถึง 100 เปอร์เซ็นต์')
  }

  await prisma.thresholdConfig.upsert({
    where: { id: SINGLETON_ID },
    create: { id: SINGLETON_ID, ...next },
    update: next,
  })
  return next
}
