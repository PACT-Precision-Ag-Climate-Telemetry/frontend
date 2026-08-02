export const THRESHOLDS_CM = { floodMax: 5, soilSurface: 0, awdTarget: -15, criticalDry: -20 }

// Classifies an entire season into one water-management category (continuous_flooding /
// single_drainage / multiple_drainage) by counting fully-closed AWD drainage cycles in the
// telemetry. Mirrors how the farmer's baseline is a single season-level category, per IPCC Tier 1
// (SFw is a season-level factor, not averaged per-cycle).
export function classifySeason(telemetryRows, sensorOffsetCm, thresholdsCm) {
  const rows = [...telemetryRows].sort((a, b) => a.createdAt - b.createdAt)
  const levels = rows.map((r) => sensorOffsetCm - r.waterLevel)

  const cycles = []
  let openCycle = null

  for (let i = 1; i < rows.length; i++) {
    const prev = levels[i - 1]
    const curr = levels[i]

    if (!openCycle && curr < thresholdsCm.awdTarget && prev < thresholdsCm.awdTarget) {
      // 2 consecutive readings below the AWD threshold — opens a drainage cycle. Requiring 2
      // (not 1) filters a lone noisy sensor reading from being counted as real drainage.
      openCycle = {
        startTime: rows[i - 1].createdAt,
        minWaterLevelCm: Math.min(prev, curr),
        maxWaterLevelCm: Math.max(prev, curr),
      }
    } else if (openCycle && curr >= thresholdsCm.soilSurface && prev >= thresholdsCm.soilSurface) {
      // Symmetric debounce on reflooding.
      openCycle.endTime = rows[i - 1].createdAt
      cycles.push(openCycle)
      openCycle = null
    } else if (openCycle) {
      openCycle.minWaterLevelCm = Math.min(openCycle.minWaterLevelCm, curr)
      openCycle.maxWaterLevelCm = Math.max(openCycle.maxWaterLevelCm, curr)
    }
  }

  const closedCount = cycles.length
  const category =
    closedCount === 0 ? 'continuous_flooding'
    : closedCount === 1 ? 'single_drainage'
    : 'multiple_drainage'

  return { category, cycles, closedCount }
}
