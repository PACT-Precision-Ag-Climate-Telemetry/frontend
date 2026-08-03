# Water-Level Forecast Module Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Project a plot's water level three days forward from its own measured drainage rate plus the Open-Meteo rain forecast, and report how many days remain until the AWD threshold — both with and without rain.

**Architecture:** A new pure module (`mock-server/src/forecast.js`) does least-squares fitting and day-by-day forward simulation on data the dashboard route already assembles. A thin async wrapper fetches weather through the existing client. The result is exposed as a new `forecast` field on the dashboard endpoint and rendered as a new card plus a dashed tail on the existing 7-day chart. The rule-based advisory is untouched.

**Tech Stack:** Node 20+, Express 5, Prisma 6 + SQLite, `node:test` for unit tests, React 18 + Tailwind. No new dependencies.

Design spec: `docs/superpowers/specs/2026-08-03-water-level-forecast-design.md`

## Global Constraints

1. The forecast must never enter a credit calculation. It ships with `isSupplementaryOnly: true` and a disclaimer, exactly as `climate` and `gas` already do.
2. `advisory.js` and `AdvisoryCard`'s **content** must not change. The only edit to `AdvisoryCard.jsx` in this plan is one CSS class (`h-full` → `flex-1`).
3. `daysToAwdNoRain` must be computed and returned even when the Open-Meteo fetch fails. It must not depend on any external service.
4. Thresholds come from `getThresholds()`. No threshold literals in frontend code.
5. `null` in a `daysToXxx` field means "not reached within the horizon" — a normal outcome, distinct from `0`. UI must render the two differently.
6. Forecast horizon is exactly 3 days.
7. Thai user-facing strings are given verbatim in each task. Use them exactly; do not paraphrase.
8. In the stepping formula, the slope `b` keeps its own sign: `level[d] = level[d−1] + rainCm[d] + b`. Never write `− Math.abs(b)` — that is correct only while drying and would make a flooding field project downwards.

---

## File Structure

| File | Responsibility |
|---|---|
| `mock-server/prisma/schema.prisma` | add `rainEffectivenessK` to `ThresholdConfig` |
| `mock-server/src/thresholds.js` | expose and validate `rainEffectivenessK` |
| `mock-server/src/routes/admin.js` | accept `rainEffectivenessK` on PUT |
| `frontend/src/screens/AdminDashboard.jsx` | one form field + one validation line |
| `mock-server/src/forecast.js` | **new** — `linearFit`, `projectWaterLevel`, `computeForecast` |
| `mock-server/src/forecast.test.js` | **new** — 7 cases over the pure functions |
| `mock-server/src/weatherClient.js` | `forecast_days=0` → `forecast_days=3` |
| `mock-server/src/routes/plots.js` | call `computeForecast`, add `forecast` to the response |
| `frontend/src/components/dashboard/ForecastCard.jsx` | **new** — the two figures |
| `frontend/src/components/dashboard/AdvisoryCard.jsx` | one class change |
| `frontend/src/components/dashboard/ChartSection.jsx` | optional `forecastData` prop |
| `frontend/src/screens/ScreenS6.jsx` | wire the card and the chart tail |

---

## Task 1: Make `k` operator-adjustable

**Files:**
- Modify: `mock-server/prisma/schema.prisma` (the `ThresholdConfig` model)
- Modify: `mock-server/src/thresholds.js`
- Modify: `mock-server/src/routes/admin.js:57-72`
- Modify: `frontend/src/screens/AdminDashboard.jsx:145-159`

**Interfaces:**
- Produces: `getThresholds()` gains a `rainEffectivenessK: number` property (default `0.8`). Task 3 reads it as `thresholds.rainEffectivenessK`.

- [ ] **Step 1: Add the column to the Prisma schema**

In `mock-server/prisma/schema.prisma`, change the `ThresholdConfig` model from:

```prisma
model ThresholdConfig {
  id              String   @id @default("singleton")
  floodMax        Float
  soilSurface     Float
  awdTarget       Float
  criticalDry     Float
  prepareBufferCm Float    @default(5)
  updatedAt       DateTime @updatedAt
}
```

to:

```prisma
model ThresholdConfig {
  id                 String   @id @default("singleton")
  floodMax           Float
  soilSurface        Float
  awdTarget          Float
  criticalDry        Float
  prepareBufferCm    Float    @default(5)
  rainEffectivenessK Float    @default(0.8)
  updatedAt          DateTime @updatedAt
}
```

- [ ] **Step 2: Generate and apply the migration**

Run from `mock-server/`:

```bash
npx prisma migrate dev --name add_rain_effectiveness_k
```

Expected: a new directory under `prisma/migrations/`, and no errors.

- [ ] **Step 3: Expose and validate the value in thresholds.js**

In `mock-server/src/thresholds.js`, add the default constant next to the existing one:

```js
const DEFAULT_PREPARE_BUFFER_CM = 5
const DEFAULT_RAIN_EFFECTIVENESS_K = 0.8
```

Change `getThresholds()` to:

```js
export async function getThresholds() {
  const row = await prisma.thresholdConfig.findUnique({ where: { id: SINGLETON_ID } })
  if (!row) {
    return {
      ...DEFAULT_THRESHOLDS_CM,
      prepareBufferCm: DEFAULT_PREPARE_BUFFER_CM,
      rainEffectivenessK: DEFAULT_RAIN_EFFECTIVENESS_K,
    }
  }
  return {
    floodMax: row.floodMax,
    soilSurface: row.soilSurface,
    awdTarget: row.awdTarget,
    criticalDry: row.criticalDry,
    prepareBufferCm: row.prepareBufferCm,
    rainEffectivenessK: row.rainEffectivenessK,
  }
}
```

In `updateThresholds()`, add this check after the existing `prepareBufferCm` check. Note it is a
separate range check — it has nothing to do with the ordering rule above it:

```js
  if (!(next.rainEffectivenessK > 0 && next.rainEffectivenessK <= 1)) {
    throw new Error('ค่า k (สัดส่วนฝนที่กลายเป็นน้ำขัง) ต้องอยู่ระหว่าง 0 ถึง 1')
  }
```

- [ ] **Step 4: Accept the field on the admin PUT route**

In `mock-server/src/routes/admin.js`, in the `router.put('/thresholds', ...)` handler, change the destructuring line and add one patch line:

```js
  const { floodMax, soilSurface, awdTarget, criticalDry, prepareBufferCm, rainEffectivenessK } = req.body
```

```js
  if (rainEffectivenessK != null) patch.rainEffectivenessK = Number(rainEffectivenessK)
```

- [ ] **Step 5: Add the field to the admin form**

In `frontend/src/screens/AdminDashboard.jsx`, append to `THRESHOLD_FIELDS`:

```js
  { key: 'rainEffectivenessK', label: 'สัดส่วนฝนที่กลายเป็นน้ำขัง (k)', hint: '0–1 · FAO ระบุช่วง 0.5–0.8 สำหรับนาข้าว · ขึ้นกับความสูงคันนา' },
```

and add to `validateThresholds`, before the `return null`:

```js
  if (!(v.rainEffectivenessK > 0 && v.rainEffectivenessK <= 1)) return 'ค่า k ต้องอยู่ระหว่าง 0 ถึง 1'
```

- [ ] **Step 6: Verify nothing regressed**

Run from `mock-server/`:

```bash
npm test
```

Expected: 32 tests pass, 0 fail.

Run from `frontend/`:

```bash
npx vite build
```

Expected: build succeeds.

- [ ] **Step 7: Verify the value round-trips**

With the server running (`npm run dev` in `mock-server/`), log in as an admin in the browser, open `/admin`, and confirm the new "สัดส่วนฝนที่กลายเป็นน้ำขัง (k)" field shows `0.8`. Change it to `0.6`, save, reload the page, and confirm it still reads `0.6`. Then set it back to `0.8`.

Also confirm the validation fires: enter `1.5` and save — the form must show "ค่า k ต้องอยู่ระหว่าง 0 ถึง 1" and not send the request.

- [ ] **Step 8: Commit**

```bash
git add mock-server/prisma/schema.prisma mock-server/prisma/migrations/ mock-server/src/thresholds.js mock-server/src/routes/admin.js frontend/src/screens/AdminDashboard.jsx
git commit -m "feat: make the rain-effectiveness coefficient k operator-adjustable"
```

---

## Task 2: Forecast maths — `linearFit` and `projectWaterLevel`

**Files:**
- Create: `mock-server/src/forecast.js`
- Test: `mock-server/src/forecast.test.js`

**Interfaces:**
- Consumes: nothing at runtime. `k` and thresholds arrive as plain arguments.
- Produces:
  - `linearFit(levels: number[]) → { slope: number, rSquared: number }`
  - `projectWaterLevel({ phaseDays, forecastRainMm, thresholds, k }) → forecastObject`
    - `phaseDays`: `{ label: string, waterLevelCm: number }[]`, oldest first
    - `forecastRainMm`: `number[] | null`, up to 3 entries, oldest first
    - `thresholds`: `{ awdTarget, soilSurface, floodMax }` (extra keys ignored)
  - Task 3 wraps both.

- [ ] **Step 1: Write the failing tests**

Create `mock-server/src/forecast.test.js`:

```js
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { linearFit, projectWaterLevel } from './forecast.js'

const THRESHOLDS = { awdTarget: -15, soilSurface: 0, floodMax: 5 }

// The dataset used throughout the TOR presentation deck. Keeping the tests on exactly these
// numbers is deliberate: `npm test` then doubles as live acceptance evidence.
const DECK_LEVELS = [2.0, -0.8, -3.7, -6.5, -9.4]
const daysOf = (levels) => levels.map((v, i) => ({ label: `08-0${i + 1}`, waterLevelCm: v }))

describe('linearFit', () => {
  test('recovers the deck slope of -2.85 cm/day', () => {
    const { slope, rSquared } = linearFit(DECK_LEVELS)
    assert.ok(Math.abs(slope - -2.85) < 1e-9, `slope was ${slope}`)
    assert.ok(rSquared > 0.99, `rSquared was ${rSquared}`)
  })

  test('a flat series has no usable trend', () => {
    const { slope, rSquared } = linearFit([-5, -5, -5, -5])
    assert.equal(slope, 0)
    assert.equal(rSquared, 0)
  })
})

describe('projectWaterLevel', () => {
  test('reproduces the deck projection exactly', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf(DECK_LEVELS),
      forecastRainMm: [0, 35, 2],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, true)
    assert.equal(r.phase, 'drying')
    assert.equal(r.drainRateCmPerDay, -2.85)
    assert.equal(r.daysToAwdNoRain, 2.0)
    assert.equal(r.daysToAwdWithRain, null)
    assert.deepEqual(r.projected.map((p) => p.levelCm), [-12.25, -12.3, -14.99])
    assert.deepEqual(r.projected.map((p) => p.rainCm), [0, 2.8, 0.16])
    assert.equal(r.isSupplementaryOnly, true)
  })

  test('still reports the no-rain figure when weather is unavailable', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf(DECK_LEVELS),
      forecastRainMm: null,
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, true)
    assert.equal(r.daysToAwdNoRain, 2.0)
    assert.deepEqual(r.projected, [])
    assert.equal(r.daysToAwdWithRain, null)
    assert.equal(r.daysToFloodWithRain, null)
  })

  test('refuses to forecast on fewer than 3 days in the phase', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([-2.0, -5.0]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, false)
    assert.equal(r.reasonText, 'มีข้อมูลในช่วงปัจจุบันน้อยกว่า 3 วัน')
  })

  test('refuses to forecast when the level is not moving linearly', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([-2, -12, -3, -14, -4]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.dataAvailable, false)
    assert.equal(r.reasonText, 'ระดับน้ำไม่ได้เปลี่ยนแปลงเป็นแนวโน้มชัดเจนพอ')
  })

  test('a rising phase projects upward and reports no AWD figure', () => {
    const r = projectWaterLevel({
      phaseDays: daysOf([0.5, 1.6, 2.7, 3.8]),
      forecastRainMm: [0, 0, 0],
      thresholds: THRESHOLDS,
      k: 0.8,
    })
    assert.equal(r.phase, 'flooding')
    assert.equal(r.daysToAwdNoRain, null)
    // Guards the sign of the stepping formula: with `- Math.abs(b)` these would fall instead,
    // and every other assertion in this test would still pass.
    const levels = r.projected.map((p) => p.levelCm)
    assert.ok(levels[0] > 3.8, `first projected level was ${levels[0]}`)
    assert.ok(levels[1] > levels[0] && levels[2] > levels[1], `levels were ${levels}`)
    assert.equal(r.daysToFloodWithRain, 2)
  })

  test('changing k changes the projection', () => {
    const args = { phaseDays: daysOf(DECK_LEVELS), forecastRainMm: [0, 35, 2], thresholds: THRESHOLDS }
    const low = projectWaterLevel({ ...args, k: 0.5 })
    const high = projectWaterLevel({ ...args, k: 0.8 })
    assert.equal(low.rainEffectivenessK, 0.5)
    assert.equal(high.rainEffectivenessK, 0.8)
    assert.ok(
      low.projected[1].levelCm < high.projected[1].levelCm,
      `k=0.5 gave ${low.projected[1].levelCm}, k=0.8 gave ${high.projected[1].levelCm}`,
    )
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run from `mock-server/`:

```bash
node --test src/forecast.test.js
```

Expected: FAIL — `Cannot find module './forecast.js'`.

- [ ] **Step 3: Write the implementation**

Create `mock-server/src/forecast.js`:

```js
import { getDailyWeather } from './weatherClient.js'

const HORIZON_DAYS = 3
const MIN_PHASE_DAYS = 3
const MIN_R_SQUARED = 0.7
const MM_PER_CM = 10

const DISCLAIMER =
  'ผลพยากรณ์เป็นข้อมูลประกอบการตัดสินใจ ไม่ใช่ค่าที่ใช้คำนวณคาร์บอนเครดิต'

const round1 = (n) => Number(n.toFixed(1))
const round2 = (n) => Number(n.toFixed(2))
const round3 = (n) => Number(n.toFixed(3))

// Least-squares fit of level against day index. Returns the slope in cm/day and the R² that
// the caller uses to decide whether extrapolating that slope is defensible at all.
export function linearFit(levels) {
  const n = levels.length
  if (n < 2) return { slope: 0, rSquared: 0 }

  const tMean = (n - 1) / 2
  const yMean = levels.reduce((sum, y) => sum + y, 0) / n

  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (i - tMean) * (levels[i] - yMean)
    den += (i - tMean) ** 2
  }
  if (den === 0) return { slope: 0, rSquared: 0 }
  const slope = num / den

  let ssRes = 0
  let ssTot = 0
  for (let i = 0; i < n; i++) {
    const fitted = yMean + slope * (i - tMean)
    ssRes += (levels[i] - fitted) ** 2
    ssTot += (levels[i] - yMean) ** 2
  }
  // A perfectly flat series has ssTot = 0 and no trend to speak of — report 0 rather than
  // dividing by zero and returning NaN, which would slip past a `< MIN_R_SQUARED` test.
  const rSquared = ssTot === 0 ? 0 : 1 - ssRes / ssTot

  return { slope, rSquared }
}

export function projectWaterLevel({ phaseDays, forecastRainMm, thresholds, k }) {
  if (phaseDays.length < MIN_PHASE_DAYS) {
    return { dataAvailable: false, reasonText: 'มีข้อมูลในช่วงปัจจุบันน้อยกว่า 3 วัน' }
  }

  const levels = phaseDays.map((d) => d.waterLevelCm)
  const fit = linearFit(levels)
  if (!(fit.rSquared >= MIN_R_SQUARED)) {
    return { dataAvailable: false, reasonText: 'ระดับน้ำไม่ได้เปลี่ยนแปลงเป็นแนวโน้มชัดเจนพอ' }
  }

  // Round the slope once, here, and use that rounded value everywhere below. The figure shown
  // to the farmer is then exactly the figure the arithmetic used, so anyone checking the
  // projection by hand from the dashboard gets the same answer we did.
  const b = round2(fit.slope)
  const current = levels[levels.length - 1]
  const phase = b < 0 ? 'drying' : 'flooding'

  // Deliberately independent of the weather service — this is the figure that must survive
  // Open-Meteo being down (Global Constraint 3).
  const daysToAwdNoRain =
    phase === 'drying' ? Math.max(0, round1((current - thresholds.awdTarget) / Math.abs(b))) : null

  const projected = []
  let daysToAwdWithRain = null
  let daysToFloodWithRain = null

  if (forecastRainMm && forecastRainMm.length > 0) {
    let level = current
    for (let day = 1; day <= HORIZON_DAYS; day++) {
      const rainMm = forecastRainMm[day - 1] ?? 0
      const rainCm = round2((rainMm * k) / MM_PER_CM)
      // `+ b`, not `- Math.abs(b)`: b is negative while drying and positive while flooding,
      // so this one line covers both directions (Global Constraint 8).
      level = round2(level + rainCm + b)
      projected.push({ day, rainCm, levelCm: level })
      if (daysToAwdWithRain === null && level <= thresholds.awdTarget) daysToAwdWithRain = day
      if (daysToFloodWithRain === null && level > thresholds.floodMax) daysToFloodWithRain = day
    }
  }

  return {
    dataAvailable: true,
    horizonDays: HORIZON_DAYS,
    phase,
    drainRateCmPerDay: b,
    rSquared: round3(fit.rSquared),
    rainEffectivenessK: k,
    daysToAwdNoRain,
    daysToAwdWithRain,
    daysToFloodWithRain,
    projected,
    isSupplementaryOnly: true,
    disclaimer: DISCLAIMER,
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run from `mock-server/`:

```bash
node --test src/forecast.test.js
```

Expected: 8 tests pass (2 under `linearFit`, 6 under `projectWaterLevel`), 0 fail. Output must be free of warnings.

- [ ] **Step 5: Run the whole suite**

```bash
npm test
```

Expected: 40 tests pass (32 existing + 8 new), 0 fail.

- [ ] **Step 6: Commit**

```bash
git add mock-server/src/forecast.js mock-server/src/forecast.test.js
git commit -m "feat: add water-level projection maths with tests"
```

---

## Task 3: Wire the forecast into the dashboard endpoint

**Files:**
- Modify: `mock-server/src/weatherClient.js:24`
- Modify: `mock-server/src/forecast.js` (append `computeForecast` and its helpers)
- Modify: `mock-server/src/routes/plots.js` (the `GET /:plotId/dashboard` handler)

**Interfaces:**
- Consumes: `projectWaterLevel` and the constants from Task 2; `getThresholds()`'s `rainEffectivenessK` from Task 1.
- Produces: `computeForecast({ device, chartDays, thresholds })` returning the same object shape as `projectWaterLevel`, plus a `forecast` field on the dashboard response that Tasks 4 and 5 render.

- [ ] **Step 1: Extend the Open-Meteo request to include forecast days**

In `mock-server/src/weatherClient.js`, change the URL line from:

```js
      `&daily=precipitation_sum,temperature_2m_mean&past_days=7&forecast_days=0&timezone=UTC`
```

to:

```js
      `&daily=precipitation_sum,temperature_2m_mean&past_days=7&forecast_days=3&timezone=UTC`
```

This is the whole change. Open-Meteo returns past and future days in one response, so there is no extra request and no extra cache entry. `climate.js` is unaffected: it keys every lookup by a `chartDays` label, and `chartDays` only ever holds days that have telemetry, so the added future entries land in its maps and are never read.

- [ ] **Step 2: Append the wrapper and helpers to forecast.js**

Add to the end of `mock-server/src/forecast.js`:

```js
// The current phase is the run of days on the same side of the soil surface as the newest
// reading. Regressing across a reflood mixes a falling run with a rising one and yields a slope
// near zero while the field is in fact draining fast.
export function currentPhaseDays(chartDays, soilSurface) {
  if (chartDays.length === 0) return []
  const newestIsBelow = chartDays[chartDays.length - 1].waterLevelCm < soilSurface
  const out = []
  for (let i = chartDays.length - 1; i >= 0; i--) {
    if ((chartDays[i].waterLevelCm < soilSurface) !== newestIsBelow) break
    out.unshift(chartDays[i])
  }
  return out
}

// Open-Meteo returns past_days=7 followed by forecast_days=3 in one flat array. Future days are
// the ones dated after today; ISO date strings compare correctly with `>`.
export function futureRainMm(weather) {
  const today = new Date().toISOString().slice(0, 10)
  const out = []
  weather.time.forEach((isoDate, i) => {
    if (isoDate > today) out.push(weather.precipitationSum[i])
  })
  return out.slice(0, HORIZON_DAYS)
}

export async function computeForecast({ device, chartDays, thresholds }) {
  if (!device || device.latitude == null || device.longitude == null) {
    return { dataAvailable: false, reasonText: 'ยังไม่ได้ผูกอุปกรณ์ IoT กับแปลงนี้' }
  }

  const weather = await getDailyWeather({ latitude: device.latitude, longitude: device.longitude })
  // An empty future array is treated the same as no weather at all. Passing `[]` through would
  // run the simulation with every day's rain defaulted to 0 and present the result as a
  // rain-inclusive forecast, which would be a lie.
  const future = weather ? futureRainMm(weather) : []

  return projectWaterLevel({
    phaseDays: currentPhaseDays(chartDays, thresholds.soilSurface),
    forecastRainMm: future.length > 0 ? future : null,
    thresholds,
    k: thresholds.rainEffectivenessK,
  })
}
```

- [ ] **Step 3: Add tests for the phase slicing**

Append to `mock-server/src/forecast.test.js`:

```js
import { currentPhaseDays } from './forecast.js'

describe('currentPhaseDays', () => {
  const day = (v) => ({ label: 'x', waterLevelCm: v })

  test('keeps only the run below the surface after a reflood', () => {
    const all = [day(-18), day(-20), day(3), day(1), day(-2), day(-6), day(-9)]
    const phase = currentPhaseDays(all, 0)
    assert.deepEqual(phase.map((d) => d.waterLevelCm), [-2, -6, -9])
  })

  test('keeps only the run above the surface while flooding', () => {
    const all = [day(-9), day(-4), day(1), day(3)]
    const phase = currentPhaseDays(all, 0)
    assert.deepEqual(phase.map((d) => d.waterLevelCm), [1, 3])
  })

  test('returns an empty array for no data', () => {
    assert.deepEqual(currentPhaseDays([], 0), [])
  })
})
```

Merge the new `import` into the existing one at the top of the file rather than adding a second import line:

```js
import { linearFit, projectWaterLevel, currentPhaseDays } from './forecast.js'
```

- [ ] **Step 4: Run the tests**

Run from `mock-server/`:

```bash
npm test
```

Expected: 43 tests pass (32 existing + 8 from Task 2 + 3 new), 0 fail.

- [ ] **Step 5: Call it from the dashboard route**

In `mock-server/src/routes/plots.js`, add to the imports beside the existing `computeClimateAnalysis` import:

```js
import { computeForecast } from '../forecast.js'
```

In the `GET /:plotId/dashboard` handler, immediately after the existing line:

```js
  const climate = await computeClimateAnalysis({ device, chartDays })
```

add:

```js
  const forecast = await computeForecast({ device, chartDays, thresholds })
```

Then in the `res.json({ data: { ... } })` object, add `forecast,` immediately after the existing `climate,` line.

- [ ] **Step 6: Verify the endpoint end to end**

Start the server (`npm run dev` in `mock-server/`) and, in a second terminal, drive a plot's water level into a clean drying run so a forecast is actually produced:

```bash
cd mock-server && npm run simulate -- --device=device-demo-0002 --interval=1000
```

Let it run through at least four ticks, stop it with Ctrl+C, then fetch the dashboard for that plot in the browser (log in, open the plot) and inspect the network response for `/dashboard`. Confirm the `forecast` field is present and that either `dataAvailable: true` with a `drainRateCmPerDay`, or `dataAvailable: false` with one of the three exact `reasonText` strings.

- [ ] **Step 7: Commit**

```bash
git add mock-server/src/weatherClient.js mock-server/src/forecast.js mock-server/src/forecast.test.js mock-server/src/routes/plots.js
git commit -m "feat: expose the water-level forecast on the dashboard endpoint"
```

---

## Task 4: `ForecastCard` on the dashboard

**Files:**
- Create: `frontend/src/components/dashboard/ForecastCard.jsx`
- Modify: `frontend/src/components/dashboard/AdvisoryCard.jsx` (one class)
- Modify: `frontend/src/screens/ScreenS6.jsx` (import, and the third grid column)

**Interfaces:**
- Consumes: the `forecast` field from Task 3.
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Create the card**

Create `frontend/src/components/dashboard/ForecastCard.jsx`:

```jsx
import { STATUS_COLOR_MAP } from './statusColors.js'

// Three render states, unlike ClimateInsightCard's two: a known reason for having no forecast is
// shown rather than swallowed, following the same principle as the advisory's insufficient-data
// handling — the system says why it has no answer instead of going blank.
export default function ForecastCard({ forecast }) {
  if (!forecast) return null

  const soil = STATUS_COLOR_MAP.yellow
  const water = STATUS_COLOR_MAP.green

  if (!forecast.dataAvailable) {
    if (!forecast.reasonText) return null
    return (
      <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
        <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2">พยากรณ์ระดับน้ำ</div>
        <div className="text-sm text-on-surf-var">{forecast.reasonText}</div>
      </div>
    )
  }

  const noRain =
    forecast.daysToAwdNoRain == null ? 'ไม่มีความเสี่ยงขาดน้ำ' : `${forecast.daysToAwdNoRain.toFixed(1)} วัน`
  const withRain =
    forecast.projected.length === 0
      ? 'ไม่มีข้อมูลพยากรณ์ฝน'
      : forecast.daysToAwdWithRain == null
        ? `${forecast.horizonDays} วันยังไม่ถึง`
        : `${forecast.daysToAwdWithRain} วัน`

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2.5">พยากรณ์ระดับน้ำ</div>

      <div className="flex gap-2.5">
        <div className="flex-1 rounded-2xl p-3" style={{ background: `${soil}14`, borderLeft: `3px solid ${soil}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">ถ้าฝนไม่ตก</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: soil }}>{noRain}</div>
          <div className="text-2xs text-on-surf-var mt-0.5">จะถึงเกณฑ์ AWD</div>
        </div>
        <div className="flex-1 rounded-2xl p-3" style={{ background: `${water}14`, borderLeft: `3px solid ${water}` }}>
          <div className="text-2xs font-bold text-on-surf-var mb-1">รวมพยากรณ์ฝน</div>
          <div className="text-lg font-extrabold leading-tight" style={{ color: water }}>{withRain}</div>
          <div className="text-2xs text-on-surf-var mt-0.5">อัตราลด {Math.abs(forecast.drainRateCmPerDay).toFixed(2)} ซม./วัน</div>
        </div>
      </div>

      <div className="text-2xs text-on-surf-var mt-2.5 leading-tight">{forecast.disclaimer}</div>
    </div>
  )
}
```

- [ ] **Step 2: Let the advisory card share its column**

In `frontend/src/components/dashboard/AdvisoryCard.jsx`, change the outer `div`'s className from:

```
"rounded-3xl p-5 mb-2.5 md:mb-0 h-full flex flex-col justify-between"
```

to:

```
"rounded-3xl p-5 mb-2.5 md:mb-0 flex-1 flex flex-col justify-between"
```

Nothing else in that file changes.

- [ ] **Step 3: Wire both into the third grid column**

In `frontend/src/screens/ScreenS6.jsx`, add the import beside the other dashboard imports:

```js
import ForecastCard from '../components/dashboard/ForecastCard.jsx'
```

Then replace this line:

```jsx
            <AdvisoryCard advisory={d.advisory} />
```

with:

```jsx
            <div className="flex flex-col gap-2.5 h-full">
              <AdvisoryCard advisory={d.advisory} />
              <ForecastCard forecast={d.forecast} />
            </div>
```

The row above stays `md:grid-cols-3` — no fourth column, so `CreditCard`'s large figure keeps its width.

- [ ] **Step 4: Build**

Run from `frontend/`:

```bash
npx vite build
```

Expected: build succeeds.

- [ ] **Step 5: Verify visually at both widths**

This is the riskiest change in the plan: the top row uses `md:items-stretch`, its alignment has been adjusted in past commits, and there is no frontend test to catch a regression.

With both servers running, open a plot dashboard and check:

1. At desktop width — the three top cards still line up, bottoms level, and the advisory and forecast cards stack inside the third column without overflowing it.
2. At mobile width (narrow the window under 700px) — the cards stack in the usual single-column flow with no clipped content.
3. Both forecast states — one where `dataAvailable` is `true` (drive it with `npm run simulate` as in Task 3) and one where it is `false` (a plot whose device has fewer than three days of readings), confirming the reason text renders instead of a blank card.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/dashboard/ForecastCard.jsx frontend/src/components/dashboard/AdvisoryCard.jsx frontend/src/screens/ScreenS6.jsx
git commit -m "feat: show the water-level forecast beside the irrigation advisory"
```

---

## Task 5: Forecast tail on the 7-day water chart

**Files:**
- Modify: `frontend/src/components/dashboard/ChartSection.jsx`
- Modify: `frontend/src/screens/ScreenS6.jsx` (the water-tab `ChartSection` call)

**Interfaces:**
- Consumes: the `forecast.projected` array from Task 3.
- Produces: nothing.

- [ ] **Step 1: Accept and render the forecast bars**

In `frontend/src/components/dashboard/ChartSection.jsx`, add `forecastData` to the props:

```jsx
export default function ChartSection({ title, data, maxV, color, showThresholdLines, thresholds, rainData, forecastData }) {
```

Inside the bar row, immediately after the closing `})}` of the existing `data.map(...)` and still inside the `flex items-end h-[72px]` div, add the divider and the forecast bars:

```jsx
            {forecastData?.length > 0 && (
              <div className="self-stretch border-l border-dashed border-on-surf-var opacity-40 mx-0.5" />
            )}
            {forecastData?.map((f, i) => {
              const h = Math.max(4, Math.round((Math.abs(f.value) / absMax) * maxH))
              const isNegative = f.value < 0
              return (
                <div key={`f${i}`} className="flex-1 flex flex-col items-center gap-1">
                  <div className="text-2xs font-bold text-on-surf-var opacity-60">{f.value.toFixed(1)}</div>
                  <div className="w-full flex items-end justify-center">
                    <div
                      className="flex-1 rounded-t-md border-2 border-dashed"
                      style={{ height: `${h}px`, background: 'transparent', borderColor: isNegative ? '#ef4444' : color }}
                    />
                  </div>
                </div>
              )
            })}
```

In the label row below the chart, add matching labels after the existing `data.map(...)`:

```jsx
          {forecastData?.length > 0 && <div className="w-px" />}
          {forecastData?.map((f, i) => (
            <div key={`fl${i}`} className="flex-1 text-center text-2xs font-semibold text-on-surf-var opacity-60">{f.label}</div>
          ))}
```

Finally extend the legend so the outline bars are explained. Change the legend's render condition from `{rainData && (` to `{(rainData || forecastData?.length > 0) && (`, and add inside it, after the existing rain swatch and label:

```jsx
            {forecastData?.length > 0 && (
              <>
                <div className="w-2.5 h-2.5 rounded-sm ml-2 border-2 border-dashed" style={{ borderColor: color }} />
                <span className="text-2xs text-on-surf-var">พยากรณ์</span>
              </>
            )}
```

- [ ] **Step 2: Pass the data and widen the scale**

In `frontend/src/screens/ScreenS6.jsx`, add this beside the existing `waterChart` definition:

```js
  const forecastChart =
    d.forecast?.dataAvailable && d.forecast.projected.length > 0
      ? d.forecast.projected.map((p) => ({ label: `+${p.day}ว`, value: p.levelCm }))
      : null
```

Then change the water-tab `ChartSection` call so the scale covers both halves — without this the measured and projected bars are scaled differently and cannot be compared:

```jsx
                    <ChartSection
                      data={waterChart}
                      maxV={Math.max(
                        ...waterChart.map((p) => Math.abs(p.value)),
                        ...(forecastChart || []).map((p) => Math.abs(p.value)),
                        1,
                      )}
                      color="#0ea5e9"
                      showThresholdLines
                      thresholds={thresholds}
                      rainData={d.climate?.dataAvailable ? (d.climate.chart7d || []).map((p) => ({ label: p.label, value: p.rainMm })) : null}
                      forecastData={forecastChart}
                    />
```

The CH₄ tab's `ChartSection` call is left alone — it gets neither `rainData` nor `forecastData`.

- [ ] **Step 3: Build**

Run from `frontend/`:

```bash
npx vite build
```

Expected: build succeeds.

- [ ] **Step 4: Verify visually**

With a plot that has a live forecast (drive it with `npm run simulate` as in Task 3), open the dashboard on the "ระดับน้ำ 7 วัน" tab and confirm:

1. Three outline bars appear to the right of the solid measured bars, separated by a dashed vertical divider.
2. The threshold guide lines ("ผิวดิน", "เกณฑ์ AWD") sit at the same heights relative to both halves — proving the shared scale.
3. The legend shows three entries: water level, rain, forecast.
4. Switching to the CH₄ tab shows no forecast bars and no forecast legend entry.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/dashboard/ChartSection.jsx frontend/src/screens/ScreenS6.jsx
git commit -m "feat: extend the water chart with a dashed 3-day forecast tail"
```

---

## Self-Review Notes

Checked against the spec:

- **Global constraints 1–8** — 1 is satisfied by `isSupplementaryOnly`/`disclaimer` in Task 2's return object; 2 by Task 4 Step 2 touching only a class; 3 by Task 2's `daysToAwdNoRain` computation sitting before and outside the `forecastRainMm` branch, with a dedicated test; 4 by thresholds flowing from `getThresholds()` through Task 3; 5 by Task 4's `withRain` ternary distinguishing `null` from a number; 6 by `HORIZON_DAYS = 3`; 7 by every Thai string appearing verbatim; 8 by the `+ b` comment plus the rising-phase test's monotonicity assertion.
- **Spec's "no forecast" table** — all three `reasonText` values appear: the device one in Task 3's `computeForecast`, the other two in Task 2's `projectWaterLevel`, and all three are asserted or listed in a verification step.
- **Spec's error-handling table** — weather unreachable (Task 2 test 2 plus Task 3's `future.length > 0` guard), missing individual day (`?? 0`), no coordinates (Task 3), zero slope (`linearFit`'s `ssTot === 0` guard returning `rSquared: 0`, which fails the gate), telemetry gap (documented behaviour, no code needed).
- **Spec's 7 test cases** — all present in Task 2, plus a flat-series case for `linearFit` and three for `currentPhaseDays` in Task 3, for 11 new tests total (8 + 3).
- **Test values hand-verified.** Every asserted number in Task 2 was computed against the implementation before this plan was committed: slope `-2.85` exactly, projected levels `[-12.25, -12.3, -14.99]`, rain `[0, 2.8, 0.16]`, `daysToAwdNoRain` 2.0, the non-linear fixture's R² of 0.029 (below the 0.7 gate), the rising fixture's levels `[4.9, 6, 7.1]` with `daysToFloodWithRain` 2, and k=0.5 yielding `-13.35` against k=0.8's `-12.3`.
- **Type consistency** — `phaseDays` is `{ label, waterLevelCm }[]` in Task 2's interface block, Task 2's test helper, Task 3's `currentPhaseDays`, and `plots.js`'s existing `chartDays`. `forecastRainMm` is `number[] | null` in both the interface and `computeForecast`. `projected[].levelCm` is read under that name in Tasks 4 and 5.
- **Rounding** — `-12.3` is what `Number((-12.30).toFixed(2))` yields, so the test asserts `-12.3`, not `-12.30`. The spec's JSON example writes `-12.30`; they are the same number.
