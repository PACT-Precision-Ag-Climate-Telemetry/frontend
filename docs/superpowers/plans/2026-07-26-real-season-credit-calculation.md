# Real Season Credit Calculation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hardcoded `totalCreditTco2e: 0` in the plot dashboard with a real, computed value —
detecting actual AWD drainage cycles from telemetry, comparing them against the farmer's baseline, and
freezing the final number when the farmer records a "harvest" milestone.

**Architecture:** A new pure function (`classifySeason`) turns a season's telemetry history into a single
season-level water-management category (continuous flooding / single drainage / multiple drainage), the
same way the farmer's baseline is classified. A second pure function (`computeSeasonEr`, extending the
existing `credit.js`) turns Baseline category + Project category + nitrogen input into
`ER = (Baseline − Project − N2O) × (1 − Ud)`. A thin orchestration layer (`seasonCredit.js`) wires these
into two places: the dashboard route (recomputes live, every request, until the season ends) and the
harvest-milestone route (computes once, then freezes the result on `Season`).

**Tech Stack:** Node.js (`test/mock-server`), Express 5, Prisma 6 + SQLite, `node:test` for unit tests,
React (`frontend/src`).

## Global Constraints

- `ch4_ppm`/`co2_ppm` must NEVER feed into credit calculation — only water-level-derived category does (CLAUDE.md rule 1).
- AWD threshold values (`floodMax=5, soilSurface=0, awdTarget=-15, criticalDry=-20`) must live in exactly one
  place in the backend and never be duplicated/hardcoded a second time (CLAUDE.md rule 2, and this plan's
  own Task 3 fixes a pre-existing duplication).
- Sign convention: `water_level_cm = sensor_offset_cm − measured_distance_cm`. Positive = flooded, negative
  = below surface (AWD zone).
- Season-level category classification (not per-cycle, not time-weighted): 0 closed drainage cycles →
  `continuous_flooding`; 1 → `single_drainage`; 2+ → `multiple_drainage`.
- A "drainage cycle" opens when 2 consecutive telemetry readings are both `< awdTarget (-15cm)`, and closes
  when 2 consecutive readings are both `>= soilSurface (0cm)`. An opened-but-never-closed cycle at the time
  of computation does not count.
- Formula constants: `EC_B=0.1952`, `GWP_CH4=27`, `UD=0.15`, `GWP_N2O=273`, `EF1=0.003`,
  `FERTILIZER_N_PERCENT=0.46`. `GWP_CH4`, `GWP_N2O`, and `EF1` are unverified IPCC/AR6 defaults — must be
  flagged as such in code comments, not presented as TGO-confirmed values.
- Season finalization trigger: recording a milestone with `milestoneType === 'harvest'` computes the ER
  once and freezes it into `Season.finalCreditTco2e`/`finalizedAt`/`status='completed'`. Calling it again
  afterward must be a no-op (idempotent).
- Before a season is finalized, `dashboard.totalCreditTco2e` is recomputed fresh on every request (stateless
  — no incremental/cached state between requests) from telemetry gathered so far.
- This is an **internal approximation**, not TGO-submission-grade — full spec at
  `docs/superpowers/specs/2026-07-26-real-season-credit-calculation-design.md`.

---

### Task 1: Add `Season` fields for nitrogen input and frozen credit

**Files:**
- Modify: `test/mock-server/prisma/schema.prisma`

**Interfaces:**
- Produces: `Season.fertilizerNKgPerRai: Float?`, `Season.finalCreditTco2e: Float?`,
  `Season.finalizedAt: DateTime?` — consumed by Tasks 4 and 5.

- [ ] **Step 1: Add the three fields to the `Season` model**

In `test/mock-server/prisma/schema.prisma`, find the `Season` model and change it from:

```prisma
model Season {
  id                   String   @id @default(cuid())
  plotId               String
  seasonName           String
  seedDate             DateTime @default(now())
  status               String   @default("active")
  currentAwdPhase      String   @default("wetting")
  currentWaterLevelCm  Float    @default(0)
  createdAt            DateTime @default(now())
  plot                 Plot     @relation(fields: [plotId], references: [id])
}
```

to:

```prisma
model Season {
  id                   String    @id @default(cuid())
  plotId               String
  seasonName           String
  seedDate             DateTime  @default(now())
  status               String    @default("active")
  currentAwdPhase      String    @default("wetting")
  currentWaterLevelCm  Float     @default(0)
  fertilizerNKgPerRai  Float?
  finalCreditTco2e     Float?
  finalizedAt          DateTime?
  createdAt            DateTime  @default(now())
  plot                 Plot      @relation(fields: [plotId], references: [id])
}
```

- [ ] **Step 2: Generate and apply the migration**

Run from `test/mock-server`:
```bash
npx prisma migrate dev --name add_season_credit_fields
```
Expected: a new folder appears under `prisma/migrations/` named
`<timestamp>_add_season_credit_fields`, and the command reports the migration applied successfully with
no errors. This also regenerates the Prisma client with the new fields.

- [ ] **Step 3: Verify existing tests still pass**

Run: `npm test` (from `test/mock-server`)
Expected: all existing tests in `credit.test.js` still pass (this step only changes the schema, no logic yet).

- [ ] **Step 4: Commit**

```bash
git add test/mock-server/prisma/schema.prisma test/mock-server/prisma/migrations/
git commit -m "Add fertilizerNKgPerRai, finalCreditTco2e, finalizedAt to Season"
```

---

### Task 2: Add N2O formula and `computeSeasonEr` to `credit.js`

**Files:**
- Modify: `test/mock-server/src/credit.js`
- Modify: `test/mock-server/src/credit.test.js`

**Interfaces:**
- Consumes: nothing new (extends existing `SFW`, `SFP`, `computeSfo`, `EC_B` already in this file).
- Produces: `GWP_CH4`, `UD`, `GWP_N2O`, `EF1`, `FERTILIZER_N_PERCENT` (exported constants),
  `computeN2oTco2e(fertilizerNKgPerRai, areaRai): number`,
  `computeSeasonEr({ areaRai, baselineWaterMgmtKey, projectWaterMgmtKey, preSeasonWaterKey,
  organicMaterialKey, roaKgPerRai, actualSeasonDays, fertilizerNKgPerRai }): { totalCreditTco2e,
  baselineTco2e, projectTco2e, n2oTco2e, details: { baselineSfw, projectSfw, sfp, sfo } }` — consumed by
  Task 4's `seasonCredit.js`.

- [ ] **Step 1: Write the failing tests**

Add to the top of `test/mock-server/src/credit.test.js`, changing the import line from:
```js
import { computeSfo, computeCreditEstimate, SFW, SFP } from './credit.js'
```
to:
```js
import { computeSfo, computeCreditEstimate, computeN2oTco2e, computeSeasonEr, SFW, SFP } from './credit.js'
```

Then append these two new `describe` blocks at the end of the file:

```js
describe('computeN2oTco2e', () => {
  test('returns 0 when fertilizerNKgPerRai is 0 or undefined', () => {
    assert.equal(computeN2oTco2e(0, 5), 0)
    assert.equal(computeN2oTco2e(undefined, 5), 0)
  })

  test('computes the expected value for a known input', () => {
    assert.equal(Number(computeN2oTco2e(37.5, 5).toFixed(2)), 0.11)
  })
})

describe('computeSeasonEr', () => {
  test('pins the full end-to-end value for a known input', () => {
    const result = computeSeasonEr({
      areaRai: 5,
      baselineWaterMgmtKey: 'continuous_flooding',
      projectWaterMgmtKey: 'multiple_drainage',
      preSeasonWaterKey: 'flood_gt_30d',
      organicMaterialKey: 'farm_manure',
      roaKgPerRai: 300,
      actualSeasonDays: 100,
      fertilizerNKgPerRai: 37.5,
    })
    assert.equal(result.details.baselineSfw, 1.00)
    assert.equal(result.details.projectSfw, 0.55)
    assert.equal(result.details.sfp, 2.41)
    assert.equal(result.details.sfo, 1.22)
    assert.equal(result.baselineTco2e, 7.73)
    assert.equal(result.projectTco2e, 4.25)
    assert.equal(result.n2oTco2e, 0.11)
    assert.equal(result.totalCreditTco2e, 2.86)
  })

  test('falls back to SFW.continuous_flooding for unrecognized category keys, giving zero credit when baseline equals project', () => {
    const result = computeSeasonEr({
      areaRai: 5,
      baselineWaterMgmtKey: 'not_a_real_key',
      projectWaterMgmtKey: 'not_a_real_key',
      preSeasonWaterKey: 'flood_gt_30d',
      organicMaterialKey: 'none',
      actualSeasonDays: 100,
    })
    assert.equal(result.details.baselineSfw, SFW.continuous_flooding)
    assert.equal(result.details.projectSfw, SFW.continuous_flooding)
    assert.equal(result.totalCreditTco2e, 0)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test` (from `test/mock-server`)
Expected: FAIL — `computeN2oTco2e is not a function` / `computeSeasonEr is not a function` (not yet exported).

- [ ] **Step 3: Implement — replace the full contents of `credit.js`**

Replace the entire contents of `test/mock-server/src/credit.js` with:

```js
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
export const GWP_CH4 = 27 // IPCC AR6 default; teammate/我们 must confirm the อบก.-announced value later
export const UD = 0.15 // uncertainty deduction (15%)
export const GWP_N2O = 273 // IPCC AR6 default — ยังไม่ยืนยันกับ TGO
export const EF1 = 0.003 // kgN2O-N/kgN, IPCC 2019 Refinement (นาข้าว) — ยังไม่ยืนยันกับ TGO
export const FERTILIZER_N_PERCENT = 0.46 // สมมติฐานปุ๋ยยูเรีย 46-0-0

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
  const seasonDays = 120
  const efCh4 = EC_B * sfw * sfp * sfo // kgCH4/rai/day
  const totalCh4Kg = efCh4 * areaRai * seasonDays
  const tco2ePerSeason = (totalCh4Kg * GWP_CH4) / 1000
  return {
    estimatedTco2ePerYear: Number((tco2ePerSeason * 2).toFixed(2)),
    estimatedTco2ePerSeason: Number(tco2ePerSeason.toFixed(2)),
    carbonCreditsPerSeason: Number((tco2ePerSeason * (1 - UD)).toFixed(2)),
    details: { waterManagementCategory: waterMgmtKey, sfw, sfp, sfo: Number(sfo.toFixed(2)) },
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

  const baselineTco2e = (EC_B * baselineSfw * sfp * sfo * areaRai * actualSeasonDays * GWP_CH4) / 1000
  const projectTco2e = (EC_B * projectSfw * sfp * sfo * areaRai * actualSeasonDays * GWP_CH4) / 1000
  const n2oTco2e = computeN2oTco2e(fertilizerNKgPerRai, areaRai)
  const totalCreditTco2e = (baselineTco2e - projectTco2e - n2oTco2e) * (1 - UD)

  return {
    totalCreditTco2e: Number(totalCreditTco2e.toFixed(2)),
    baselineTco2e: Number(baselineTco2e.toFixed(2)),
    projectTco2e: Number(projectTco2e.toFixed(2)),
    n2oTco2e: Number(n2oTco2e.toFixed(2)),
    details: { baselineSfw, projectSfw, sfp, sfo: Number(sfo.toFixed(2)) },
  }
}
```

Note: `carbonCreditsPerSeason` now uses `(1 - UD)` instead of the literal `0.85` — same value, so the
existing pinned test for `computeCreditEstimate` (`carbonCreditsPerSeason: 4.33`) is unaffected.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test` (from `test/mock-server`)
Expected: PASS — all `computeCreditEstimate`/`computeSfo` tests unchanged, plus the new
`computeN2oTco2e`/`computeSeasonEr` tests pass.

- [ ] **Step 5: Commit**

```bash
git add test/mock-server/src/credit.js test/mock-server/src/credit.test.js
git commit -m "Add N2O formula and computeSeasonEr to credit.js"
```

---

### Task 3: AWD cycle detection (`awdCycles.js`)

**Files:**
- Create: `test/mock-server/src/awdCycles.js`
- Test: `test/mock-server/src/awdCycles.test.js`

**Interfaces:**
- Produces: `THRESHOLDS_CM: { floodMax, soilSurface, awdTarget, criticalDry }`,
  `classifySeason(telemetryRows, sensorOffsetCm, thresholdsCm): { category, cycles, closedCount }`
  where `telemetryRows` is `Array<{ waterLevel: number, createdAt: Date }>` (any order — the function sorts
  internally) and each entry of `cycles` is `{ startTime: Date, endTime: Date, minWaterLevelCm: number,
  maxWaterLevelCm: number }`. Consumed by Task 4's `seasonCredit.js` and Task 5's `plots.js` (for
  `THRESHOLDS_CM` only).

- [ ] **Step 1: Write the failing tests**

Create `test/mock-server/src/awdCycles.test.js`:

```js
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { classifySeason, THRESHOLDS_CM } from './awdCycles.js'

const SENSOR_OFFSET_CM = 15

function mkRows(cms) {
  return cms.map((cm, i) => ({ waterLevel: SENSOR_OFFSET_CM - cm, createdAt: new Date(i * 3600_000) }))
}

describe('classifySeason', () => {
  test('empty telemetry -> continuous_flooding, 0 closed cycles', () => {
    const result = classifySeason([], SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'continuous_flooding')
    assert.equal(result.closedCount, 0)
  })

  test('single reading -> continuous_flooding (not enough data to detect a cycle)', () => {
    const result = classifySeason(mkRows([5]), SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'continuous_flooding')
    assert.equal(result.closedCount, 0)
  })

  test('one full drain-and-reflood cycle -> single_drainage', () => {
    const result = classifySeason(mkRows([5, 5, -20, -20, 5, 5]), SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'single_drainage')
    assert.equal(result.closedCount, 1)
    assert.equal(result.cycles[0].minWaterLevelCm, -20)
  })

  test('two full drain-and-reflood cycles -> multiple_drainage', () => {
    const result = classifySeason(
      mkRows([5, 5, -20, -20, 5, 5, -20, -20, 5, 5]),
      SENSOR_OFFSET_CM,
      THRESHOLDS_CM,
    )
    assert.equal(result.category, 'multiple_drainage')
    assert.equal(result.closedCount, 2)
  })

  test('a cycle that opens but never closes by the end of the data is not counted', () => {
    const result = classifySeason(mkRows([5, 5, -20, -20]), SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'continuous_flooding')
    assert.equal(result.closedCount, 0)
  })

  test('a single low reading (not 2 consecutive) does not open a cycle — debounces sensor noise', () => {
    const result = classifySeason(mkRows([5, -20, 5, 5]), SENSOR_OFFSET_CM, THRESHOLDS_CM)
    assert.equal(result.category, 'continuous_flooding')
    assert.equal(result.closedCount, 0)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test` (from `test/mock-server`)
Expected: FAIL — `Cannot find module './awdCycles.js'`.

- [ ] **Step 3: Implement**

Create `test/mock-server/src/awdCycles.js`:

```js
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test` (from `test/mock-server`)
Expected: PASS — all 6 `classifySeason` tests pass.

- [ ] **Step 5: Commit**

```bash
git add test/mock-server/src/awdCycles.js test/mock-server/src/awdCycles.test.js
git commit -m "Add AWD drainage-cycle detection (classifySeason)"
```

---

### Task 4: Season finalization (`seasonCredit.js` + harvest trigger)

**Files:**
- Create: `test/mock-server/src/seasonCredit.js`
- Test: `test/mock-server/src/seasonCredit.test.js`
- Modify: `test/mock-server/src/routes/seasons.js`

**Interfaces:**
- Consumes: `classifySeason`, `THRESHOLDS_CM` from `./awdCycles.js` (Task 3); `computeSeasonEr` from
  `./credit.js` (Task 2); `prisma` from `./db.js`.
- Produces: `actualSeasonDaysSince(seedDate: Date): number`,
  `computeSeasonProject(plot, season): Promise<{ category, cycles, er }>` (no DB writes — read-only, used
  for the live dashboard number in Task 5),
  `finalizeSeason(plot, season): Promise<Season>` (persists `AwdCycle` rows + updates `Season`, idempotent —
  a no-op if `season.finalizedAt` is already set).

- [ ] **Step 1: Write the failing integration test**

Create `test/mock-server/src/seasonCredit.test.js`:

```js
import { test, describe, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from './db.js'
import { finalizeSeason, actualSeasonDaysSince } from './seasonCredit.js'
import { computeSeasonEr, SFW } from './credit.js'

describe('finalizeSeason', () => {
  let device, plot, season

  test('setup: seed a throwaway device/plot/season with one full AWD drainage cycle', async () => {
    device = await prisma.device.create({
      data: { modelName: 'test-model', version: '1.0', latitude: 0, longitude: 0, mcc: 0, mnc: 0 },
    })

    const seedDate = new Date(Date.now() - 6 * 3600_000) // 6 hours ago
    plot = await prisma.plot.create({
      data: {
        farmerUserId: 'test-user-seasoncredit',
        deviceId: device.id,
        plotName: 'test-plot', areaRai: 5, riceVariety: 'กข43',
        plantingMethod: 'transplant', waterSource: 'irr',
        baselineWaterMgmt: 'continuous_flooding',
        baselinePreSeasonWater: 'flood_gt_30d',
        baselineOrganicMaterial: 'farm_manure',
        fertilizerAmountKgPerRai: 300,
      },
    })
    season = await prisma.season.create({
      data: { plotId: plot.id, seasonName: 'test-season', seedDate, fertilizerNKgPerRai: 37.5 },
    })

    // waterLevelCm sequence: 5, 5, -20, -20, 5, 5 (one full drainage cycle), hourly from seedDate
    const cms = [5, 5, -20, -20, 5, 5]
    for (let i = 0; i < cms.length; i++) {
      await prisma.telemetry.create({
        data: {
          deviceId: device.id,
          waterLevel: device.sensorOffsetCm - cms[i],
          createdAt: new Date(seedDate.getTime() + i * 3600_000),
        },
      })
    }
  })

  test('finalizeSeason persists AwdCycle rows and freezes the season credit', async () => {
    await finalizeSeason(plot, season)

    const cycles = await prisma.awdCycle.findMany({ where: { seasonId: season.id } })
    assert.equal(cycles.length, 1)
    assert.equal(cycles[0].waterManagementCategory, 'single_drainage')
    assert.equal(cycles[0].sfWApplied, SFW.single_drainage)

    const updated = await prisma.season.findUnique({ where: { id: season.id } })
    assert.equal(updated.status, 'completed')
    assert.ok(updated.finalizedAt instanceof Date)

    const expectedDays = actualSeasonDaysSince(season.seedDate)
    const expected = computeSeasonEr({
      areaRai: plot.areaRai,
      baselineWaterMgmtKey: plot.baselineWaterMgmt,
      projectWaterMgmtKey: 'single_drainage',
      preSeasonWaterKey: plot.baselinePreSeasonWater,
      organicMaterialKey: plot.baselineOrganicMaterial,
      roaKgPerRai: plot.fertilizerAmountKgPerRai,
      actualSeasonDays: expectedDays,
      fertilizerNKgPerRai: season.fertilizerNKgPerRai,
    })
    assert.equal(updated.finalCreditTco2e, expected.totalCreditTco2e)
  })

  test('finalizeSeason is idempotent — calling again does not duplicate AwdCycle rows', async () => {
    const seasonAfterFirst = await prisma.season.findUnique({ where: { id: season.id } })
    await finalizeSeason(plot, seasonAfterFirst)
    const cycles = await prisma.awdCycle.findMany({ where: { seasonId: season.id } })
    assert.equal(cycles.length, 1)
  })

  after(async () => {
    await prisma.awdCycle.deleteMany({ where: { seasonId: season.id } })
    await prisma.telemetry.deleteMany({ where: { deviceId: device.id } })
    await prisma.season.delete({ where: { id: season.id } })
    await prisma.plot.delete({ where: { id: plot.id } })
    await prisma.device.delete({ where: { id: device.id } })
  })
})

describe('finalizeSeason with no linked device', () => {
  let plot, season

  test('a plot with deviceId=null falls back to continuous_flooding for Project', async () => {
    plot = await prisma.plot.create({
      data: {
        farmerUserId: 'test-user-seasoncredit-nodevice',
        plotName: 'test-plot-nodevice', areaRai: 5, riceVariety: 'กข43',
        plantingMethod: 'transplant', waterSource: 'irr',
        baselineWaterMgmt: 'multiple_drainage',
        baselinePreSeasonWater: 'flood_gt_30d',
        baselineOrganicMaterial: 'none',
      },
    })
    season = await prisma.season.create({
      data: { plotId: plot.id, seasonName: 'test-season-nodevice', seedDate: new Date(Date.now() - 6 * 3600_000) },
    })

    await finalizeSeason(plot, season)

    const cycles = await prisma.awdCycle.findMany({ where: { seasonId: season.id } })
    assert.equal(cycles.length, 0)

    const updated = await prisma.season.findUnique({ where: { id: season.id } })
    // baseline=multiple_drainage (SFw=0.55) vs project fallback=continuous_flooding (SFw=1.00):
    // project "emits more" than baseline claimed, so credit is negative — that is the expected,
    // conservative outcome for a plot with no device data to prove any AWD activity.
    assert.ok(updated.finalCreditTco2e < 0)
  })

  after(async () => {
    await prisma.season.delete({ where: { id: season.id } })
    await prisma.plot.delete({ where: { id: plot.id } })
  })
})
```

This is a real integration test against the dev database configured by `DATABASE_URL` (same DB Task 1's
migration applied to) — it seeds its own throwaway rows and deletes them in `after()`, so it does not
disturb `seed.js`'s demo data.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test` (from `test/mock-server`)
Expected: FAIL — `Cannot find module './seasonCredit.js'`.

- [ ] **Step 3: Implement `seasonCredit.js`**

Create `test/mock-server/src/seasonCredit.js`:

```js
import { prisma } from './db.js'
import { classifySeason, THRESHOLDS_CM } from './awdCycles.js'
import { computeSeasonEr } from './credit.js'

export function actualSeasonDaysSince(seedDate) {
  const ms = Date.now() - seedDate.getTime()
  return Math.max(1, Math.round(ms / 86400000))
}

// Read-only: computes the season's category and ER from telemetry so far, without persisting
// anything. Used by the dashboard route to show a live-updating number before the season ends.
export async function computeSeasonProject(plot, season) {
  const device = plot.deviceId ? await prisma.device.findUnique({ where: { id: plot.deviceId } }) : null

  let category = 'continuous_flooding'
  let cycles = []
  if (device) {
    const telemetryRows = await prisma.telemetry.findMany({
      where: { deviceId: plot.deviceId, createdAt: { gte: season.seedDate } },
      orderBy: { createdAt: 'asc' },
    })
    const result = classifySeason(telemetryRows, device.sensorOffsetCm, THRESHOLDS_CM)
    category = result.category
    cycles = result.cycles
  }

  const er = computeSeasonEr({
    areaRai: plot.areaRai,
    baselineWaterMgmtKey: plot.baselineWaterMgmt,
    projectWaterMgmtKey: category,
    preSeasonWaterKey: plot.baselinePreSeasonWater,
    organicMaterialKey: plot.baselineOrganicMaterial,
    roaKgPerRai: plot.fertilizerAmountKgPerRai ?? 0,
    actualSeasonDays: actualSeasonDaysSince(season.seedDate),
    fertilizerNKgPerRai: season.fertilizerNKgPerRai ?? 0,
  })

  return { category, cycles, er }
}

// Computes the season's final ER once and freezes it. A no-op if already finalized, so recording
// the harvest milestone twice does not double-count AwdCycle rows or recompute the frozen value.
export async function finalizeSeason(plot, season) {
  if (season.finalizedAt) return season

  const { category, cycles, er } = await computeSeasonProject(plot, season)

  await prisma.$transaction([
    ...cycles.map((c, i) =>
      prisma.awdCycle.create({
        data: {
          plotId: plot.id,
          seasonId: season.id,
          cycleNumber: i + 1,
          phase: 'drying',
          startTime: c.startTime,
          endTime: c.endTime,
          minWaterLevelCm: c.minWaterLevelCm,
          maxWaterLevelCm: c.maxWaterLevelCm,
          waterManagementCategory: category,
          sfWApplied: er.details.projectSfw,
          status: 'completed',
        },
      }),
    ),
    prisma.season.update({
      where: { id: season.id },
      data: {
        finalCreditTco2e: er.totalCreditTco2e,
        finalizedAt: new Date(),
        status: 'completed',
      },
    }),
  ])

  return { ...season, finalCreditTco2e: er.totalCreditTco2e, finalizedAt: new Date(), status: 'completed' }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test` (from `test/mock-server`)
Expected: PASS — all `finalizeSeason` tests pass (setup, finalize+assert, idempotent re-call, and the
no-device fallback case), plus all prior tests still pass.

- [ ] **Step 5: Wire the harvest trigger into `seasons.js`**

In `test/mock-server/src/routes/seasons.js`, add the import:

```js
import { finalizeSeason } from '../seasonCredit.js'
```

Then change the `POST /:seasonId/milestones/record` handler from:

```js
  const milestone = await prisma.milestone.create({
    data: {
      seasonId: req.params.seasonId,
      milestoneType: req.body.milestoneType,
      recordedDate: req.body.recordedDate ? new Date(req.body.recordedDate) : new Date(),
      co2Ppm: latest?.carbonDioxideLevel ?? null,
      ch4Ppm: latest?.methaneLevel ?? null,
      soilMoisturePct: latest?.soilMoistureLevel ?? null,
      waterLevelCm,
    },
  })
  res.status(201).json({ data: milestone })
```

to:

```js
  const milestone = await prisma.milestone.create({
    data: {
      seasonId: req.params.seasonId,
      milestoneType: req.body.milestoneType,
      recordedDate: req.body.recordedDate ? new Date(req.body.recordedDate) : new Date(),
      co2Ppm: latest?.carbonDioxideLevel ?? null,
      ch4Ppm: latest?.methaneLevel ?? null,
      soilMoisturePct: latest?.soilMoistureLevel ?? null,
      waterLevelCm,
    },
  })

  if (req.body.milestoneType === 'harvest' && plot) {
    await finalizeSeason(plot, season)
  }

  res.status(201).json({ data: milestone })
```

- [ ] **Step 6: Manual verification via curl**

With the mock server running (`npm run dev` from `test/mock-server`) and an authenticated session cookie
(register/login first, same as prior manual testing in this project):

```bash
curl -s -b cookies.txt -X POST http://localhost:4000/v1/user/seasons/<seasonId>/milestones/record \
  -H 'Content-Type: application/json' \
  -d '{"milestoneType":"harvest"}'
```

Expected: `201` response. Then check the season directly (e.g. via a one-off
`node -e "import('./src/db.js').then(({prisma}) => prisma.season.findUnique({where:{id:'<seasonId>'}}).then(console.log))"`
from `test/mock-server`) and confirm `finalCreditTco2e` is no longer `null` and `status` is `'completed'`.

- [ ] **Step 7: Commit**

```bash
git add test/mock-server/src/seasonCredit.js test/mock-server/src/seasonCredit.test.js test/mock-server/src/routes/seasons.js
git commit -m "Freeze real season credit on harvest milestone"
```

---

### Task 5: Wire live credit into the dashboard, accept nitrogen input on confirm

**Files:**
- Modify: `test/mock-server/src/routes/plots.js`

**Interfaces:**
- Consumes: `computeSeasonProject` from `../seasonCredit.js` (Task 4); `THRESHOLDS_CM` from
  `../awdCycles.js` (Task 3).
- Produces: `dashboard.totalCreditTco2e` now a real number instead of `0`; `POST /:plotId/confirm` accepts
  `fertilizerNKgPerRai` in its body.

- [ ] **Step 1: Add imports and remove the duplicated `THRESHOLDS_CM`**

At the top of `test/mock-server/src/routes/plots.js`, change:

```js
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { computeCreditEstimate, EC_B, SFW } from '../credit.js'
```

to:

```js
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { computeCreditEstimate, EC_B, SFW } from '../credit.js'
import { computeSeasonProject } from '../seasonCredit.js'
import { THRESHOLDS_CM } from '../awdCycles.js'
```

Then delete the locally-defined line further down in the file:

```js
const THRESHOLDS_CM = { floodMax: 5, soilSurface: 0, awdTarget: -15, criticalDry: -20 }
```

(`THRESHOLDS_CM` now comes from the import — this removes the pre-existing duplication between this
file and the classification algorithm in `awdCycles.js`, which must use the exact same thresholds.)

- [ ] **Step 2: Accept `fertilizerNKgPerRai` on confirm**

In the `POST /:plotId/confirm` handler, change:

```js
router.post('/:plotId/confirm', requireSession, async (req, res) => {
  const { deviceId, seasonName } = req.body
```

to:

```js
router.post('/:plotId/confirm', requireSession, async (req, res) => {
  const { deviceId, seasonName, fertilizerNKgPerRai } = req.body
```

And further down in the same handler, change:

```js
      return tx.season.create({
        data: { plotId: req.params.plotId, seasonName },
      })
```

to:

```js
      return tx.season.create({
        data: { plotId: req.params.plotId, seasonName, fertilizerNKgPerRai: fertilizerNKgPerRai ?? null },
      })
```

- [ ] **Step 3: Fix the dashboard's season lookup and wire in the real credit**

The dashboard route currently only finds a season with `status: 'active'` — after Task 4, a finalized
season's status becomes `'completed'`, so this query would stop finding it (breaking `seasonId`/
`seasonName`/credit display right after harvest). Change:

```js
  const season = await prisma.season.findFirst({
    where: { plotId: plot.id, status: 'active' },
    orderBy: { createdAt: 'desc' },
  })
```

to:

```js
  const season = await prisma.season.findFirst({
    where: { plotId: plot.id },
    orderBy: { createdAt: 'desc' },
  })
```

Then, still in the same handler, add the credit computation right after the `season` lookup (before the
`latest`/`device` telemetry block):

```js
  let totalCreditTco2e = 0
  if (season) {
    if (season.finalCreditTco2e != null) {
      totalCreditTco2e = season.finalCreditTco2e
    } else {
      const { er } = await computeSeasonProject(plot, season)
      totalCreditTco2e = er.totalCreditTco2e
    }
  }
```

Finally, in the `res.json({...})` response body, change:

```js
      totalCreditTco2e: 0,
```

to:

```js
      totalCreditTco2e,
```

- [ ] **Step 4: Run existing tests to confirm nothing broke**

Run: `npm test` (from `test/mock-server`)
Expected: PASS — `credit.test.js`, `awdCycles.test.js`, `seasonCredit.test.js` all still pass (this task
only touches route wiring, no shared logic changed).

- [ ] **Step 5: Manual verification via curl**

With the mock server running and a plot that has an active season and a linked device with some
telemetry:

```bash
curl -s -b cookies.txt http://localhost:4000/v1/user/plots/<plotId>/dashboard | grep -o '"totalCreditTco2e":[^,]*'
```

Expected: a number, not always `0` (unless the plot has genuinely had zero drainage cycles and identical
baseline/project categories, which is a valid — if boring — real result).

- [ ] **Step 6: Commit**

```bash
git add test/mock-server/src/routes/plots.js
git commit -m "Wire real season credit into dashboard, accept fertilizerNKgPerRai on confirm"
```

---

### Task 6: Send nitrogen input from the frontend

**Files:**
- Modify: `frontend/src/screens/ScreenS5.jsx`

**Interfaces:**
- Consumes: `state.fertilizerChemicalRange` (already collected by `ScreenS3.jsx`, one of:
  `'ไม่ใส่'`, `'น้อยกว่า 25 กก./ไร่'`, `'25–50 กก./ไร่'`, `'50–75 กก./ไร่'`, `'มากกว่า 75 กก./ไร่'`, or `''`
  if unset).
- Produces: `confirmPlot()` body now includes `fertilizerNKgPerRai`.

- [ ] **Step 1: Add the range-to-kg mapping and use it**

In `frontend/src/screens/ScreenS5.jsx`, add this constant near the top of the file (after the imports):

```js
const FERTILIZER_RANGE_TO_KG = {
  'ไม่ใส่': 0,
  'น้อยกว่า 25 กก./ไร่': 12.5,
  '25–50 กก./ไร่': 37.5,
  '50–75 กก./ไร่': 62.5,
  'มากกว่า 75 กก./ไร่': 87.5,
}
```

Then, inside `doConfirm`, change:

```js
      const result = await confirmPlot(plotId, { deviceId, seasonName: `นาปี 2569 - ${state.name}` })
```

to:

```js
      const fertilizerNKgPerRai = FERTILIZER_RANGE_TO_KG[state.fertilizerChemicalRange] ?? 0
      const result = await confirmPlot(plotId, {
        deviceId,
        seasonName: `นาปี 2569 - ${state.name}`,
        fertilizerNKgPerRai,
      })
```

- [ ] **Step 2: Build check**

Run: `npm run build` (from `frontend`)
Expected: builds cleanly, no errors.

- [ ] **Step 3: Manual verification**

Run through the registration flow in the browser (S1 → Baseline → S2 → S3 → S4 → S5), picking a
non-"ไม่ใส่" option for "ปุ๋ยเคมีไนโตรเจนที่ใช้ในฤดูนี้" in S3. On S5, check the network request to
`POST /v1/user/plots/:plotId/confirm` (via browser devtools) and confirm the request body includes
`"fertilizerNKgPerRai"` with the expected midpoint number (e.g. `37.5` for "25–50 กก./ไร่").

- [ ] **Step 4: Commit**

```bash
git add frontend/src/screens/ScreenS5.jsx
git commit -m "Send fertilizerNKgPerRai to confirmPlot from the dropdown selection"
```
