# Climate Data Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fulfill TOR 5.1.4-1/2/3 by adding a `climate` field to the mock-server's dashboard endpoint (Open-Meteo rainfall/temperature merged with existing water-level telemetry + a rule-based trend/impact narrative), and rendering it on the farmer dashboard as paired rain bars on the existing 7-day chart plus a new insight card.

**Architecture:** Two new pure-ish backend modules (`weatherClient.js` for the Open-Meteo fetch+cache, `climate.js` for merging and rule-based classification) plug into the existing `GET /:plotId/dashboard` route in `plots.js`. The frontend gets a new optional `rainData` prop on the existing `ChartSection` component and one new `ClimateInsightCard` component in `ScreenS6.jsx`.

**Tech Stack:** Node 18+ built-in `fetch` (no new dependency), `node:test`/`node:assert/strict` (mock-server's existing test runner), React/Tailwind (frontend, no test framework — manual browser verification per this project's established pattern).

## Global Constraints

- Climate data is supplementary only — never feeds `totalCreditTco2e` or any credit-calculation input. Always ships with `isSupplementaryOnly: true` and a disclaimer string.
- No hardcoded thresholds in frontend code — trend/impact classification happens entirely server-side.
- Trend/impact template strings must be copied verbatim from `docs/update_open_meteo.md` §5 — do not rephrase during implementation.
- 7-day window, historical only (`forecast_days=0` on the Open-Meteo call) — no forecast-looking text.
- `RISE_THRESHOLD_CM = 2.0`, `HEAVY_RAIN_MM = 10.0`, `DRY_RAIN_MM = 1.0` — exact constants, from `docs/update_open_meteo.md` §5.
- Cache TTL for Open-Meteo responses: 6 hours, keyed by `` `${lat.toFixed(2)},${lon.toFixed(2)}:${todayDateStr}` ``.
- Full reference spec: `docs/superpowers/specs/2026-08-01-climate-data-integration-design.md` and `docs/update_open_meteo.md`.

---

### Task 1: `weatherClient.js` — Open-Meteo fetch + cache

**Files:**
- Create: `test/mock-server/src/weatherClient.js`

**Interfaces:**
- Produces: `export async function getDailyWeather({ latitude, longitude })` → resolves to `{ time: string[], precipitationSum: (number|null)[], temperatureMean: (number|null)[] } | null` (`null` on any failure — timeout, non-200, network error).

This module has no pure logic to unit-test in isolation (it's a thin I/O wrapper) and this codebase has no fetch-mocking convention — matching the existing precedent (`advisory.js`'s DB-touching code has no test file either; only pure functions like `awdCycles.js`'s `classifySeason` get `node:test` coverage). Verify this module manually in Task 3's step instead.

- [ ] **Step 1: Write the module**

```js
// test/mock-server/src/weatherClient.js
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 5000

const cache = new Map()

export async function getDailyWeather({ latitude, longitude }) {
  const todayDateStr = new Date().toISOString().slice(0, 10)
  const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)}:${todayDateStr}`
  const cached = cache.get(cacheKey)
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    `&daily=precipitation_sum,temperature_2m_mean&past_days=7&forecast_days=0&timezone=Asia%2FBangkok`

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`)
    const json = await res.json()
    const data = {
      time: json.daily.time,
      precipitationSum: json.daily.precipitation_sum,
      temperatureMean: json.daily.temperature_2m_mean,
    }
    cache.set(cacheKey, { data, fetchedAt: Date.now() })
    return data
  } catch (e) {
    console.warn('[weatherClient] Open-Meteo fetch failed:', e.message)
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add test/mock-server/src/weatherClient.js
git commit -m "feat: add Open-Meteo weather client with 6h cache"
```

---

### Task 2: `climate.js` — merge + rule-based trend/impact classification

**Files:**
- Create: `test/mock-server/src/climate.js`
- Test: `test/mock-server/src/climate.test.js`

**Interfaces:**
- Consumes: nothing from Task 1 directly in the pure function — `computeClimateAnalysis` (the async wrapper, added in this task) calls `getDailyWeather` from `./weatherClient.js` (Task 1).
- Produces:
  - `export function mergeAndAnalyzeClimate(chartDays, dailyWeather)` — pure, synchronous. `chartDays: { label: string, waterLevelCm: number }[]` (oldest → newest, `label` format `MM-DD`). `dailyWeather` is `weatherClient.js`'s return shape or `null`. Returns `{ dataAvailable: false }` or `{ chart7d, insight: {trend, trendText, impact, impactText, totalRainMm7d, avgTempC7d} | null, isSupplementaryOnly: true, disclaimer: string, dataAvailable: true }`.
  - `export async function computeClimateAnalysis({ device, chartDays })` — returns the same shape as `mergeAndAnalyzeClimate`, or `{ dataAvailable: false }` immediately if `!device?.latitude`. Later tasks (Task 3) call this one.

This is where nearly all the interesting logic lives — full TDD cycle.

- [ ] **Step 1: Write the failing tests**

```js
// test/mock-server/src/climate.test.js
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { mergeAndAnalyzeClimate } from './climate.js'

function weather(time, precip, temp) {
  return { time, precipitationSum: precip, temperatureMean: temp }
}

describe('mergeAndAnalyzeClimate', () => {
  test('null dailyWeather -> dataAvailable false', () => {
    const result = mergeAndAnalyzeClimate([{ label: '07-25', waterLevelCm: 5 }], null)
    assert.equal(result.dataAvailable, false)
  })

  test('falling trend + near-zero rain -> dry_period_decline', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 8.1 },
      { label: '07-26', waterLevelCm: 6.5 },
      { label: '07-27', waterLevelCm: 5.0 },
      { label: '07-28', waterLevelCm: 3.2 },
    ]
    const dailyWeather = weather(
      ['2026-07-25', '2026-07-26', '2026-07-27', '2026-07-28'],
      [0.0, 0.2, 0.0, 0.1],
      [29, 29.5, 30, 28.5],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.dataAvailable, true)
    assert.equal(result.insight.trend, 'falling')
    assert.equal(result.insight.impact, 'dry_period_decline')
    assert.equal(result.insight.trendText, 'ระดับน้ำมีแนวโน้มลดลงต่อเนื่อง 4 วัน (จาก 8.1 ซม. เหลือ 3.2 ซม.)')
    assert.equal(result.insight.totalRainMm7d, 0.3)
  })

  test('rising trend + heavy rain -> rain_driven_rise', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 1.0 },
      { label: '07-26', waterLevelCm: 3.0 },
      { label: '07-27', waterLevelCm: 6.5 },
    ]
    const dailyWeather = weather(
      ['2026-07-25', '2026-07-26', '2026-07-27'],
      [1.0, 8.0, 20.0],
      [28, 27, 26.5],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.insight.trend, 'rising')
    assert.equal(result.insight.impact, 'rain_driven_rise')
    assert.equal(result.insight.totalRainMm7d, 29.0)
  })

  test('stable trend + moderate rain -> no_clear_correlation', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 5.0 },
      { label: '07-26', waterLevelCm: 5.5 },
      { label: '07-27', waterLevelCm: 4.8 },
    ]
    const dailyWeather = weather(
      ['2026-07-25', '2026-07-26', '2026-07-27'],
      [3.0, 4.0, 2.0],
      [28, 28, 28],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.insight.trend, 'stable')
    assert.equal(result.insight.impact, 'no_clear_correlation')
  })

  test('a day with null precipitation is dropped from validDays but kept in chart7d with rainMm null', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 5.0 },
      { label: '07-26', waterLevelCm: 5.0 },
      { label: '07-27', waterLevelCm: 5.0 },
    ]
    const dailyWeather = weather(
      ['2026-07-25', '2026-07-26', '2026-07-27'],
      [1.0, null, 2.0],
      [28, 28, null],
    )
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.chart7d.length, 3)
    assert.equal(result.chart7d[1].rainMm, null)
    // day 2 (index 1) dropped from validDays for both trend/total calculations
    assert.equal(result.insight.totalRainMm7d, 3.0)
  })

  test('fewer than 2 valid merged days -> insight null but chart7d still returned', () => {
    const chartDays = [
      { label: '07-25', waterLevelCm: 5.0 },
      { label: '07-26', waterLevelCm: 5.0 },
    ]
    const dailyWeather = weather(['2026-07-25', '2026-07-26'], [1.0, null], [28, null])
    const result = mergeAndAnalyzeClimate(chartDays, dailyWeather)
    assert.equal(result.dataAvailable, true)
    assert.equal(result.insight, null)
    assert.equal(result.chart7d.length, 2)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd test/mock-server && node --test src/climate.test.js`
Expected: FAIL — `climate.js` does not exist yet (`Cannot find module './climate.js'`).

- [ ] **Step 3: Write the implementation**

```js
// test/mock-server/src/climate.js
import { getDailyWeather } from './weatherClient.js'

const RISE_THRESHOLD_CM = 2.0
const HEAVY_RAIN_MM = 10.0
const DRY_RAIN_MM = 1.0
const DISCLAIMER =
  'ข้อมูลภูมิอากาศจากภายนอก (Open-Meteo) ใช้เพื่อการวิเคราะห์แนวโน้มเท่านั้น ไม่ใช่ค่าที่ใช้คำนวณคาร์บอนเครดิต'

function fmt(n) {
  return Number(n.toFixed(1))
}

export function mergeAndAnalyzeClimate(chartDays, dailyWeather) {
  if (!dailyWeather) {
    return { dataAvailable: false }
  }

  const rainByDate = new Map()
  const tempByDate = new Map()
  dailyWeather.time.forEach((isoDate, i) => {
    const mmdd = isoDate.slice(5, 10)
    rainByDate.set(mmdd, dailyWeather.precipitationSum[i])
    tempByDate.set(mmdd, dailyWeather.temperatureMean[i])
  })

  const chart7d = chartDays.map((day) => {
    const rain = rainByDate.has(day.label) ? rainByDate.get(day.label) : null
    return { label: day.label, waterLevelCm: day.waterLevelCm, rainMm: rain }
  })

  const validDays = chartDays.filter((day) => {
    const rain = rainByDate.get(day.label)
    const temp = tempByDate.get(day.label)
    return rain != null && temp != null
  })

  if (validDays.length < 2) {
    return { chart7d, insight: null, isSupplementaryOnly: true, disclaimer: DISCLAIMER, dataAvailable: true }
  }

  const first = validDays[0]
  const last = validDays[validDays.length - 1]
  const delta = last.waterLevelCm - first.waterLevelCm

  let trend
  if (delta >= RISE_THRESHOLD_CM) trend = 'rising'
  else if (delta <= -RISE_THRESHOLD_CM) trend = 'falling'
  else trend = 'stable'

  let consecutiveDays = 1
  for (let i = validDays.length - 1; i >= 1; i--) {
    const curr = validDays[i].waterLevelCm
    const prev = validDays[i - 1].waterLevelCm
    if (trend === 'falling' && curr <= prev) consecutiveDays++
    else if (trend === 'rising' && curr >= prev) consecutiveDays++
    else break
  }

  const trendText =
    trend === 'rising'
      ? `ระดับน้ำมีแนวโน้มเพิ่มขึ้นต่อเนื่อง ${consecutiveDays} วัน (จาก ${fmt(first.waterLevelCm)} ซม. เป็น ${fmt(last.waterLevelCm)} ซม.)`
      : trend === 'falling'
        ? `ระดับน้ำมีแนวโน้มลดลงต่อเนื่อง ${consecutiveDays} วัน (จาก ${fmt(first.waterLevelCm)} ซม. เหลือ ${fmt(last.waterLevelCm)} ซม.)`
        : `ระดับน้ำค่อนข้างคงที่ในช่วง 7 วันที่ผ่านมา (${fmt(first.waterLevelCm)} ถึง ${fmt(last.waterLevelCm)} ซม.)`

  const totalRainMm7d = fmt(validDays.reduce((sum, day) => sum + rainByDate.get(day.label), 0))
  const avgTempC7d = fmt(validDays.reduce((sum, day) => sum + tempByDate.get(day.label), 0) / validDays.length)

  let impact
  if (totalRainMm7d >= HEAVY_RAIN_MM && trend === 'rising') impact = 'rain_driven_rise'
  else if (totalRainMm7d < DRY_RAIN_MM && trend === 'falling') impact = 'dry_period_decline'
  else impact = 'no_clear_correlation'

  const impactText =
    impact === 'rain_driven_rise'
      ? `ช่วง 7 วันที่ผ่านมามีฝนตกรวม ${totalRainMm7d} มม. สอดคล้องกับระดับน้ำที่เพิ่มขึ้น`
      : impact === 'dry_period_decline'
        ? `ช่วง 7 วันที่ผ่านมาแทบไม่มีฝนตก (รวม ${totalRainMm7d} มม.) สอดคล้องกับระดับน้ำที่ลดลงต่อเนื่อง`
        : `ปริมาณฝน (${totalRainMm7d} มม.) ในช่วงนี้ยังไม่มีความสัมพันธ์ชัดเจนกับการเปลี่ยนแปลงระดับน้ำ อาจเกิดจากปัจจัยอื่น เช่น การให้น้ำเข้าแปลงเอง`

  return {
    chart7d,
    insight: { trend, trendText, impact, impactText, totalRainMm7d, avgTempC7d },
    isSupplementaryOnly: true,
    disclaimer: DISCLAIMER,
    dataAvailable: true,
  }
}

export async function computeClimateAnalysis({ device, chartDays }) {
  if (!device?.latitude) {
    return { dataAvailable: false }
  }
  const dailyWeather = await getDailyWeather({ latitude: device.latitude, longitude: device.longitude })
  return mergeAndAnalyzeClimate(chartDays, dailyWeather)
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd test/mock-server && node --test src/climate.test.js`
Expected: PASS — all 6 tests green.

- [ ] **Step 5: Commit**

```bash
git add test/mock-server/src/climate.js test/mock-server/src/climate.test.js
git commit -m "feat: add climate trend/impact analysis with tests"
```

---

### Task 3: Wire `climate` into the dashboard route

**Files:**
- Modify: `test/mock-server/src/routes/plots.js:185-238` (the `GET /:plotId/dashboard` handler)

**Interfaces:**
- Consumes: `computeClimateAnalysis` from `./climate.js` (Task 2), exact signature `computeClimateAnalysis({ device, chartDays })`.

- [ ] **Step 1: Add the import**

At the top of `test/mock-server/src/routes/plots.js`, alongside the existing imports (after `import { computeAdvisory } from '../advisory.js'`):

```js
import { computeClimateAnalysis } from '../climate.js'
```

- [ ] **Step 2: Build `chartDays` and call `computeClimateAnalysis`**

In the `GET /:plotId/dashboard` handler, immediately after the existing block that builds `chartRows`/`toChart` (right after the line `const chartRows = Array.from(latestPerDay.values()).slice(0, 7)` and its neighboring `toChart` helper, before the `res.json({...})` call), add:

```js
const chartDays = [...chartRows].reverse().map((r) => ({
  label: r.createdAt.toISOString().slice(5, 10),
  waterLevelCm: device ? Number((device.sensorOffsetCm - r.waterLevel).toFixed(1)) : 0,
}))
const climate = await computeClimateAnalysis({ device, chartDays })
```

`[...chartRows].reverse()` matches the exact ordering `toChart` already produces for `chartWater7d` (oldest → newest) — this keeps the two arrays index-aligned by day.

- [ ] **Step 3: Add `climate` to the response**

In the same handler's `res.json({ data: { ... } })` object, add a `climate,` line alongside the existing `gas`, `soil`, `advisory` fields (order doesn't matter, but group it near `advisory` for readability):

```js
      advisory,
      climate,
      gas: {
```

- [ ] **Step 4: Manually verify Task 1 + this wiring together**

Start the mock server (`cd test/mock-server && npm run dev`) and hit the dashboard endpoint for a plot that has a linked device with real-world `latitude`/`longitude` (check `prisma/seed.js` or an existing dev plot for one). Confirm the response now includes a `climate` object, and that `climate.dataAvailable` is `true` with a populated `chart7d`/`insight` when the device has valid coordinates — this is the first real (non-mocked) call to Open-Meteo, exercising Task 1's fetch/cache logic end-to-end.

Expected: `climate.chart7d` has entries with non-null `rainMm` for real days, and `climate.insight.trendText`/`impactText` are non-empty Thai strings matching the templates from Task 2.

- [ ] **Step 5: Run the full mock-server test suite**

Run: `cd test/mock-server && npm test`
Expected: PASS — no regressions in existing route/logic tests.

- [ ] **Step 6: Commit**

```bash
git add test/mock-server/src/routes/plots.js
git commit -m "feat: expose climate analysis on the dashboard endpoint"
```

---

### Task 4: `ChartSection` — paired rain bars

**Files:**
- Modify: `frontend/src/screens/ScreenS6.jsx:511-567` (the `ChartSection` function component)

**Interfaces:**
- Consumes: new optional prop `rainData?: { label: string, value: number | null }[]` — same length/order as the existing `data` prop when provided.

- [ ] **Step 1: Add the `rainData` prop and paired-bar rendering**

Replace the `ChartSection` function (currently lines 511-567) with:

```jsx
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
```

The only additions vs. the current version: the `rainData` prop, `rainMax` computation, the rain bar `<div>` nested alongside the existing water bar inside a new `flex items-end justify-center gap-0.5` wrapper (was previously just the single bar div directly), and a small legend row shown only when `rainData` is provided (needed once there are two colors on the same chart).

- [ ] **Step 2: Commit**

```bash
git add frontend/src/screens/ScreenS6.jsx
git commit -m "feat: add optional paired rain bars to ChartSection"
```

---

### Task 5: `ClimateInsightCard` + wire into the dashboard layout

**Files:**
- Modify: `frontend/src/screens/ScreenS6.jsx`

**Interfaces:**
- Consumes: `d.climate` from the dashboard API response (Task 3's `climate` field), `ChartSection`'s `rainData` prop (Task 4).

- [ ] **Step 1: Add the `ClimateInsightCard` component**

Add this new function after `AlertsList` (end of file, after line 646):

```jsx
function ClimateInsightCard({ climate }) {
  if (!climate?.dataAvailable) return null
  const insight = climate.insight

  return (
    <div className="bg-white rounded-3xl p-5 mb-2.5 md:mb-0" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-xs font-extrabold text-primary tracking-[0.06em] mb-2">ภูมิอากาศ</div>
      {insight ? (
        <>
          <div className="text-sm text-on-surface leading-relaxed">{insight.trendText}</div>
          <div className="h-px bg-surf-var my-2.5" />
          <div className="text-sm text-on-surface leading-relaxed">{insight.impactText}</div>
          <div className="flex gap-4 mt-3 pt-3 border-t border-surf-var">
            <div className="text-center">
              <div className="text-md font-extrabold text-primary">{insight.totalRainMm7d}</div>
              <div className="text-2xs text-on-surf-var mt-0.5">มม. ฝนสะสม 7 วัน</div>
            </div>
            <div className="text-center">
              <div className="text-md font-extrabold text-primary">{insight.avgTempC7d}</div>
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
```

- [ ] **Step 2: Render it in the dashboard layout**

In the main `ScreenS6` component's JSX (currently lines 260-263), change:

```jsx
            <div className="md:order-3 md:col-span-2">
              <AwdCycleHistory cycles={cyclesForHistory} />
              {d.alerts?.length > 0 && <AlertsList alerts={d.alerts.map((a) => ({ id: a.id, severity: a.severity, message: a.message, created_at: a.createdAt }))} />}
            </div>
```

to:

```jsx
            <div className="md:order-3 md:col-span-2">
              <AwdCycleHistory cycles={cyclesForHistory} />
              {d.alerts?.length > 0 && <AlertsList alerts={d.alerts.map((a) => ({ id: a.id, severity: a.severity, message: a.message, created_at: a.createdAt }))} />}
              <ClimateInsightCard climate={d.climate} />
            </div>
```

- [ ] **Step 3: Pass `rainData` into the water-tab `ChartSection` call**

Currently (line 280-282):

```jsx
                  {chartTab === 'water' && waterChart.length > 0 && (
                    <ChartSection data={waterChart} maxV={Math.max(...waterChart.map((p) => Math.abs(p.value)), 1)} color="#0ea5e9" showThresholdLines thresholds={thresholds} />
                  )}
```

Change to:

```jsx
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
```

The gas/CH₄ tab's `ChartSection` call (2 lines below) is unchanged — no `rainData` prop passed there, so it keeps rendering single bars.

- [ ] **Step 4: Manual browser verification**

Start both servers (`cd test/mock-server && npm run dev`, `cd frontend && npm run dev`) and open a plot dashboard whose device has real coordinates (same plot used in Task 3's verification, so `climate.dataAvailable` is already confirmed `true`).

Check, at both mobile width (~375px) and desktop width (~1280px, use this project's iframe-scale technique from prior sessions if `resize_window` proves unreliable — see recent commits for the pattern):

- The "ระดับน้ำ 7 วัน" tab shows a light-blue rain bar next to each water-level bar, with the 2-color legend row beneath the chart.
- The "CH₄ 7 วัน" tab shows no rain bars (unaffected).
- The new "ภูมิอากาศ" card appears after the AWD cycle history, showing `trendText`/`impactText` and the rain/temp stat row.
- Temporarily point `plotId` at (or seed) a plot with no linked device — confirm the climate card doesn't render and the chart falls back to single bars, with no console errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/screens/ScreenS6.jsx
git commit -m "feat: add ClimateInsightCard and wire climate data into dashboard"
```
