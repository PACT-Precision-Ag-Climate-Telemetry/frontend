export const SFW = { continuous_flooding: 1.00, single_drainage: 0.71, multiple_drainage: 0.55 }
export const SFP = {
  flood_gt_30d: 2.41,
  no_flood_lt_180d_or_short: 1.00,
  no_flood_gt_180d: 0.89,
  no_flood_gt_365d_or_rotation: 0.59,
}
export const CFOA = {
  none: 0,
  plow_under_lt_30d: 1.00,
  plow_under_gt_30d: 0.19,
  green_manure: 0.45,
  farm_manure: 0.21,
  compost: 0.17,
}
export const EC_B = 0.1952 // kgCH4/rai/day
// Conservativeness Factor — T-VER-P-METH-13-08 p.25 ("กำหนดให้มีค่าเท่ากับ 0.89"), sourced there to
// UNFCCC/FCCC/SBSTA/2015/L.13 Table 1 (Rice Cultivation). It pushes the BASELINE below
// business-as-usual so credits cannot be overstated, and the asymmetry is the whole point: p.13
// applies it to baseline soil CH4, p.20's project-side equation has no equivalent term. Applying
// it to both, or to neither, silently restores the over-crediting it exists to prevent.
export const CF = 0.89
export const GWP_CH4 = 27 // IPCC AR6 default; teammate/我们 must confirm the อบก.-announced value later
export const UD = 0.15 // uncertainty deduction (15%)
export const GWP_N2O = 273 // IPCC AR6 default — ยังไม่ยืนยันกับ TGO
export const EF1 = 0.003 // kgN2O-N/kgN, IPCC 2019 Refinement (นาข้าว) — ยังไม่ยืนยันกับ TGO
export const FERTILIZER_N_PERCENT = 0.46 // สมมติฐานปุ๋ยยูเรีย 46-0-0
// Nominal season length, used wherever a figure has to be quoted before the season has actually
// run (the pre-registration estimate, and the dashboard's full-season projection). Still the
// hardcoded placeholder for the methodology's real L_s — see docs/REFERENCES.md — so anything
// derived from it has to be presented to the farmer as a projection, never as an entitlement.
export const DEFAULT_SEASON_DAYS = 120

export function computeSfo(organicMaterialKey, roaKgPerRai = 0) {
  const cfoa = CFOA[organicMaterialKey] ?? 0
  if (cfoa === 0) return 1
  return Math.pow(1 + roaKgPerRai * 0.00625 * cfoa, 0.59)
}

export function computeCreditEstimate({ areaRai, waterMgmtKey, preSeasonWaterKey, organicMaterialKey, roaKgPerRai = 0 }) {
  const sfw = SFW[waterMgmtKey] ?? SFW.continuous_flooding
  const sfp = SFP[preSeasonWaterKey] ?? SFP.no_flood_lt_180d_or_short
  // roaKgPerRai (organic material application rate) is passed through from the caller —
  // the mock schema has no dedicated field for this, so callers reuse
  // plot.fertilizerAmountKgPerRai as a proxy. Known simplification, not a hidden bug.
  const sfo = computeSfo(organicMaterialKey, roaKgPerRai)
  const seasonDays = DEFAULT_SEASON_DAYS
  const efCh4 = EC_B * sfw * sfp * sfo // kgCH4/rai/day
  const totalCh4Kg = efCh4 * areaRai * seasonDays
  const tco2ePerSeason = (totalCh4Kg * GWP_CH4) / 1000
  return {
    // CF is applied to the credit figure but deliberately NOT to the two emission figures. It is
    // a crediting-side conservativeness adjustment, so folding it into a number labelled
    // "estimated emissions" would understate the physical estimate by 11%. Multiplying the credit
    // here is arithmetically identical to applying CF to the baseline first, since this credit is
    // proportional to that baseline.
    estimatedTco2ePerYear: Number((tco2ePerSeason * 2).toFixed(2)),
    estimatedTco2ePerSeason: Number(tco2ePerSeason.toFixed(2)),
    carbonCreditsPerSeason: Number((tco2ePerSeason * CF * (1 - UD)).toFixed(2)),
    details: { waterManagementCategory: waterMgmtKey, sfw, sfp, sfo: Number(sfo.toFixed(2)), cf: CF },
    isRoughEstimate: true,
    disclaimer: 'ค่าประมาณเบื้องต้นจากข้อมูลการจัดการน้ำที่ผ่านมา ยังไม่หักลบการปล่อยจริงจากฤดูปัจจุบันหรือปุ๋ยไนโตรเจน (N2O) ตัวเลขจริงจะคำนวณเมื่อสิ้นสุดฤดูกาล',
  }
}

export function computeN2oTco2e(fertilizerNKgPerRai, areaRai) {
  const nKg = (fertilizerNKgPerRai ?? 0) * FERTILIZER_N_PERCENT * areaRai
  const n2oKg = nKg * EF1 * (44 / 28)
  return (n2oKg * GWP_N2O) / 1000
}

export function computeSeasonEr({
  areaRai,
  baselineWaterMgmtKey,
  projectWaterMgmtKey,
  preSeasonWaterKey,
  organicMaterialKey,
  roaKgPerRai = 0,
  actualSeasonDays,
  fertilizerNKgPerRai = 0,
}) {
  const sfp = SFP[preSeasonWaterKey] ?? SFP.no_flood_lt_180d_or_short
  const sfo = computeSfo(organicMaterialKey, roaKgPerRai)
  const baselineSfw = SFW[baselineWaterMgmtKey] ?? SFW.continuous_flooding
  const projectSfw = SFW[projectWaterMgmtKey] ?? SFW.continuous_flooding

  // CF multiplies the baseline and nothing else — see the constant's note. Without it this line
  // over-credits by 32% against a continuously-flooded baseline and 95% against a single-drainage
  // one, because the whole gap between baseline and project is what becomes the credit.
  const baselineTco2e = (EC_B * baselineSfw * sfp * sfo * areaRai * actualSeasonDays * GWP_CH4 * CF) / 1000
  const projectTco2e = (EC_B * projectSfw * sfp * sfo * areaRai * actualSeasonDays * GWP_CH4) / 1000
  const n2oTco2e = computeN2oTco2e(fertilizerNKgPerRai, areaRai)
  const totalCreditTco2e = (baselineTco2e - projectTco2e - n2oTco2e) * (1 - UD)

  return {
    // Clamped at zero. Before CF this only went negative if N2O outweighed the CH4 saving; now a
    // project that fails to beat business-as-usual by more than 11% lands here routinely, which
    // is CF working as intended. A credit still cannot be negative, and the dashboard reads this
    // field straight through. The unclamped components stay below so the arithmetic is auditable.
    totalCreditTco2e: Number(Math.max(0, totalCreditTco2e).toFixed(2)),
    baselineTco2e: Number(baselineTco2e.toFixed(2)),
    projectTco2e: Number(projectTco2e.toFixed(2)),
    n2oTco2e: Number(n2oTco2e.toFixed(2)),
    details: { baselineSfw, projectSfw, sfp, sfo: Number(sfo.toFixed(2)), cf: CF },
  }
}
