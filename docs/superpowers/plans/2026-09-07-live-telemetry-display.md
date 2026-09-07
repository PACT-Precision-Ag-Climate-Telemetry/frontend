# Live Telemetry Display Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Display the latest real device readings on the farmer dashboard through an authenticated server-side proxy while keeping zero values visible and isolated from AWD and credit calculations.

**Architecture:** Add a focused telemetry HTTP client and a session-protected plot route to `mock-server`; the bearer token never reaches the browser. Add a pure frontend view-model plus a presentational panel, then poll the new route independently from the existing dashboard so an upstream failure cannot interrupt the credit, AWD, map, or historical panels.

**Tech Stack:** Node.js ESM, Express 5, Prisma, native `fetch`, `node:test`, React 18, Vite, Tailwind CSS.

**Spec:** `docs/superpowers/specs/2026-09-07-live-telemetry-display-design.md`

## Global Constraints

- Keep `PACT_TELEMETRY_API_TOKEN` server-side; never add a `VITE_` token, log it, return it, or commit a real value.
- Use `plot.deviceId` after verifying `farmerUserId`; never accept a device ID from the frontend and never hardcode `TES-MBO-7ovI` in application code.
- Preserve every upstream numeric value exactly, including zero.
- Treat zero sensor measurements as "waiting for sensor data" in the UI while still printing `0`.
- Do not derive water level when `waterDepth <= 0`.
- Do not write these readings into `Telemetry` or feed them into AWD, advisory, forecast, season finalization, or credit calculations.
- Keep CH4 and CO2 visibly marked supplementary-only.
- Keep Leaflet imports and the existing lazy boundaries unchanged.
- Live telemetry failure is non-fatal to the rest of the dashboard.

## File Structure

- Create `mock-server/src/liveTelemetryClient.js`: upstream HTTP/config boundary and sanitized errors.
- Create `mock-server/src/liveTelemetryClient.test.js`: client request, preservation, configuration, and failure tests.
- Create `mock-server/src/routes/liveTelemetry.js`: ownership-scoped Express route with injectable dependencies.
- Create `mock-server/src/routes/liveTelemetry.test.js`: route behavior using an ephemeral Express server.
- Modify `mock-server/src/server.js`: mount the new route under `/v1/user/plots`.
- Modify `mock-server/.env.example`: document non-secret live API variables.
- Create `frontend/src/components/dashboard/liveTelemetryViewModel.js`: stable formatting, zero semantics, and water derivation.
- Create `frontend/src/components/dashboard/liveTelemetryViewModel.test.js`: frontend mapping tests using `node:test`.
- Create `frontend/src/components/dashboard/LiveTelemetryPanel.jsx`: presentational live sensor panel.
- Modify `frontend/src/api/client.js`: expose `getLiveTelemetry(plotId)`.
- Modify `frontend/src/screens/ScreenS6.jsx`: independent live state, polling, refresh, and panel placement.
- Modify `frontend/package.json`: include the new pure-function test in `npm test`.

---

### Task 1: Server-side live telemetry client

**Files:**
- Create: `mock-server/src/liveTelemetryClient.js`
- Create: `mock-server/src/liveTelemetryClient.test.js`
- Modify: `mock-server/.env.example`

**Interfaces:**
- Consumes: `PACT_TELEMETRY_API_BASE_URL`, `PACT_TELEMETRY_API_TOKEN`, native `fetch`.
- Produces: `fetchLatestTelemetry({ deviceId, baseUrl?, token?, fetchImpl?, timeoutMs? }) -> Promise<{ deviceId, reading }>`.
- Produces: `LiveTelemetryError` with numeric `status` restricted to `502` or `503`.

- [ ] **Step 1: Write failing client tests**

Create `mock-server/src/liveTelemetryClient.test.js`:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchLatestTelemetry, LiveTelemetryError } from './liveTelemetryClient.js'

const READING = {
  id: 'reading-1',
  deviceId: 'TES-MBO-7ovI',
  temperature: 33.53,
  humidity: 57.08,
  pressure: 0,
  methane: 0,
  methaneRaw: 0,
  carbonDioxide: 439,
  waterOffset: 150,
  waterDepth: 0,
  soilMoisture: 0,
  soilMoistureRaw: 752,
  batteryPercentage: 100,
  batteryVoltage: 13190,
  status: 2,
  error: 0,
  createdAt: '2026-09-07T07:09:27.000Z',
}

test('requests one latest reading with the bearer token and preserves zeros', async () => {
  let captured
  const fetchImpl = async (url, options) => {
    captured = { url: String(url), options }
    return new Response(JSON.stringify({
      deviceId: READING.deviceId,
      limit: 1,
      offset: 0,
      order: 'desc',
      count: 1,
      readings: [READING],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  const result = await fetchLatestTelemetry({
    deviceId: READING.deviceId,
    baseUrl: 'https://api.pact.in.th',
    token: 'test-token',
    fetchImpl,
  })

  const url = new URL(captured.url)
  assert.equal(url.pathname, '/telemetry/devices/TES-MBO-7ovI')
  assert.equal(url.searchParams.get('limit'), '1')
  assert.equal(captured.options.headers.Authorization, 'Bearer test-token')
  assert.equal(result.reading.waterDepth, 0)
  assert.equal(result.reading.methane, 0)
  assert.deepEqual(result, { deviceId: READING.deviceId, reading: READING })
})

test('fails closed when live telemetry configuration is missing', async () => {
  let called = false
  await assert.rejects(
    fetchLatestTelemetry({
      deviceId: READING.deviceId,
      baseUrl: '',
      token: '',
      fetchImpl: async () => { called = true },
    }),
    (error) => error instanceof LiveTelemetryError && error.status === 503,
  )
  assert.equal(called, false)
})

test('converts upstream failure and malformed data to a sanitized 502', async () => {
  for (const fetchImpl of [
    async () => new Response('upstream secret detail', { status: 500 }),
    async () => new Response(JSON.stringify({ readings: [] }), { status: 200 }),
  ]) {
    await assert.rejects(
      fetchLatestTelemetry({
        deviceId: READING.deviceId,
        baseUrl: 'https://api.pact.in.th',
        token: 'must-not-escape',
        fetchImpl,
      }),
      (error) => {
        assert.equal(error instanceof LiveTelemetryError, true)
        assert.equal(error.status, 502)
        assert.equal(error.message.includes('must-not-escape'), false)
        assert.equal(error.message.includes('upstream secret detail'), false)
        return true
      },
    )
  }
})
```

- [ ] **Step 2: Run the tests and verify RED**

Run: `node --test src/liveTelemetryClient.test.js`

Working directory: `mock-server`

Expected: FAIL because `liveTelemetryClient.js` does not exist.

- [ ] **Step 3: Implement the minimal client**

Create `mock-server/src/liveTelemetryClient.js`:

```js
const DEFAULT_TIMEOUT_MS = 5000

export class LiveTelemetryError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'LiveTelemetryError'
    this.status = status
  }
}

export async function fetchLatestTelemetry({
  deviceId,
  baseUrl = process.env.PACT_TELEMETRY_API_BASE_URL,
  token = process.env.PACT_TELEMETRY_API_TOKEN,
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (!baseUrl || !token) {
    throw new LiveTelemetryError('Live telemetry is not configured', 503)
  }

  const url = new URL(
    `/telemetry/devices/${encodeURIComponent(deviceId)}`,
    `${baseUrl.replace(/\/$/, '')}/`,
  )
  url.searchParams.set('limit', '1')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
    if (!response.ok) throw new LiveTelemetryError('Live telemetry upstream request failed', 502)

    const body = await response.json()
    if (!Array.isArray(body.readings) || !body.readings[0]) {
      throw new LiveTelemetryError('Live telemetry reading is unavailable', 502)
    }
    return { deviceId: body.deviceId ?? deviceId, reading: body.readings[0] }
  } catch (error) {
    if (error instanceof LiveTelemetryError) throw error
    throw new LiveTelemetryError('Live telemetry upstream request failed', 502)
  } finally {
    clearTimeout(timer)
  }
}
```

Append placeholders—not secrets—to `mock-server/.env.example`:

```dotenv

# Real telemetry API. Keep the token in .env only; never expose it through a VITE_ variable.
PACT_TELEMETRY_API_BASE_URL=https://api.pact.in.th
PACT_TELEMETRY_API_TOKEN=
```

- [ ] **Step 4: Run the client tests and full backend suite**

Run: `npm test`

Working directory: `mock-server`

Expected: all tests PASS with no token or upstream response body printed.

- [ ] **Step 5: Commit Task 1**

```bash
git add mock-server/src/liveTelemetryClient.js mock-server/src/liveTelemetryClient.test.js mock-server/.env.example
git commit -m "feat(api): add live telemetry client"
```

---

### Task 2: Ownership-scoped live telemetry route

**Files:**
- Create: `mock-server/src/routes/liveTelemetry.js`
- Create: `mock-server/src/routes/liveTelemetry.test.js`
- Modify: `mock-server/src/server.js:7-20`

**Interfaces:**
- Consumes: `fetchLatestTelemetry({ deviceId })` from Task 1, Prisma `plot.findFirst`, and `requireSession`.
- Produces: `createLiveTelemetryRouter({ prismaClient?, fetchLatest?, sessionMiddleware? })`.
- Produces: `GET /v1/user/plots/:plotId/live-telemetry -> { data: { deviceId, reading } }`.

- [ ] **Step 1: Write failing route tests**

Create `mock-server/src/routes/liveTelemetry.test.js` with an ephemeral server so the real Express
request/response behavior is exercised:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createLiveTelemetryRouter } from './liveTelemetry.js'
import { LiveTelemetryError } from '../liveTelemetryClient.js'

async function withServer(dependencies, run) {
  const app = express()
  app.use('/v1/user/plots', createLiveTelemetryRouter({
    ...dependencies,
    sessionMiddleware: (req, _res, next) => { req.userId = 'user-1'; next() },
  }))
  const server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  try {
    const { port } = server.address()
    await run(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

test('loads telemetry for the signed-in farmer plot device', async () => {
  let requestedDeviceId
  await withServer({
    prismaClient: {
      plot: { findFirst: async () => ({ deviceId: 'TES-MBO-7ovI' }) },
    },
    fetchLatest: async ({ deviceId }) => {
      requestedDeviceId = deviceId
      return { deviceId, reading: { waterDepth: 0 } }
    },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/user/plots/plot-1/live-telemetry`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      data: { deviceId: 'TES-MBO-7ovI', reading: { waterDepth: 0 } },
    })
    assert.equal(requestedDeviceId, 'TES-MBO-7ovI')
  })
})

test('does not contact upstream for an absent or unowned plot', async () => {
  let upstreamCalls = 0
  await withServer({
    prismaClient: { plot: { findFirst: async () => null } },
    fetchLatest: async () => { upstreamCalls += 1 },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/user/plots/not-mine/live-telemetry`)
    assert.equal(response.status, 404)
    assert.deepEqual(await response.json(), { message: 'ไม่พบข้อมูล telemetry ของแปลงนี้' })
  })
  assert.equal(upstreamCalls, 0)
})

test('maps configured client errors without leaking details', async () => {
  await withServer({
    prismaClient: {
      plot: { findFirst: async () => ({ deviceId: 'TES-MBO-7ovI' }) },
    },
    fetchLatest: async () => { throw new LiveTelemetryError('Live telemetry is not configured', 503) },
  }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/user/plots/plot-1/live-telemetry`)
    assert.equal(response.status, 503)
    assert.deepEqual(await response.json(), { message: 'Live telemetry is not configured' })
  })
})
```

- [ ] **Step 2: Run route tests and verify RED**

Run: `node --test src/routes/liveTelemetry.test.js`

Working directory: `mock-server`

Expected: FAIL because `routes/liveTelemetry.js` does not exist.

- [ ] **Step 3: Implement the injectable route**

Create `mock-server/src/routes/liveTelemetry.js`:

```js
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { fetchLatestTelemetry, LiveTelemetryError } from '../liveTelemetryClient.js'

export function createLiveTelemetryRouter({
  prismaClient = prisma,
  fetchLatest = fetchLatestTelemetry,
  sessionMiddleware = requireSession,
} = {}) {
  const router = Router()

  router.get('/:plotId/live-telemetry', sessionMiddleware, async (req, res, next) => {
    try {
      const plot = await prismaClient.plot.findFirst({
        where: { id: req.params.plotId, farmerUserId: req.userId },
        select: { deviceId: true },
      })
      if (!plot?.deviceId) {
        return res.status(404).json({ message: 'ไม่พบข้อมูล telemetry ของแปลงนี้' })
      }

      const data = await fetchLatest({ deviceId: plot.deviceId })
      return res.json({ data })
    } catch (error) {
      if (error instanceof LiveTelemetryError) {
        return res.status(error.status).json({ message: error.message })
      }
      return next(error)
    }
  })

  return router
}

export default createLiveTelemetryRouter()
```

Modify `mock-server/src/server.js`:

```js
import liveTelemetryRouter from './routes/liveTelemetry.js'

// Mount the specific live adapter alongside the existing plot routes.
app.use('/v1/user/plots', liveTelemetryRouter)
app.use('/v1/user/plots', plotsRouter)
```

- [ ] **Step 4: Run route tests and full backend suite**

Run: `npm test`

Working directory: `mock-server`

Expected: route tests and all existing domain tests PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add mock-server/src/routes/liveTelemetry.js mock-server/src/routes/liveTelemetry.test.js mock-server/src/server.js
git commit -m "feat(api): proxy plot live telemetry"
```

---

### Task 3: Live telemetry view-model and panel

**Files:**
- Create: `frontend/src/components/dashboard/liveTelemetryViewModel.js`
- Create: `frontend/src/components/dashboard/liveTelemetryViewModel.test.js`
- Create: `frontend/src/components/dashboard/LiveTelemetryPanel.jsx`
- Modify: `frontend/package.json:6-10`

**Interfaces:**
- Consumes: raw `reading` object returned by Task 2.
- Produces: `sensorState(value) -> 'waiting' | 'reporting' | 'unavailable'`.
- Produces: `deriveWaterLevelCm(waterOffsetMm, waterDepthMm) -> number | null`.
- Produces: `formatBangkokTimestamp(iso) -> string`.
- Produces: `buildLiveTelemetryView(reading) -> { updatedAtLabel, waterLevelCm, cards }`.
- Produces: `<LiveTelemetryPanel data loading error onRefresh />`.

- [ ] **Step 1: Write failing view-model tests**

Create `frontend/src/components/dashboard/liveTelemetryViewModel.test.js`:

```js
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sensorState,
  deriveWaterLevelCm,
  formatBangkokTimestamp,
  buildLiveTelemetryView,
} from './liveTelemetryViewModel.js'

test('zero remains a visible waiting reading', () => {
  assert.equal(sensorState(0), 'waiting')
  const view = buildLiveTelemetryView({
    methane: 0,
    waterOffset: 150,
    waterDepth: 0,
    createdAt: '2026-09-07T07:09:27.000Z',
  })
  const methane = view.cards.find((card) => card.key === 'methane')
  assert.equal(methane.value, '0')
  assert.equal(methane.state, 'waiting')
})

test('non-zero sensor values report normally', () => {
  assert.equal(sensorState(439), 'reporting')
  assert.equal(sensorState(null), 'unavailable')
})

test('derives centimetres only from non-zero millimetre depth', () => {
  assert.equal(deriveWaterLevelCm(150, 342), -19.2)
  assert.equal(deriveWaterLevelCm(150, 0), null)
  assert.equal(deriveWaterLevelCm(null, 342), null)
})

test('formats upstream UTC time in Asia Bangkok time', () => {
  const label = formatBangkokTimestamp('2026-09-07T07:09:27.000Z')
  assert.match(label, /14:09/)
  assert.match(label, /07\/09\/2026/)
})
```

- [ ] **Step 2: Run frontend tests and verify RED**

Run: `node --test src/components/dashboard/liveTelemetryViewModel.test.js`

Working directory: `frontend`

Expected: FAIL because `liveTelemetryViewModel.js` does not exist.

- [ ] **Step 3: Implement the pure view-model**

Create `frontend/src/components/dashboard/liveTelemetryViewModel.js`. Use explicit null checks so
zero cannot disappear through truthiness:

```js
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)

export function sensorState(value) {
  if (!isNumber(value)) return 'unavailable'
  return value === 0 ? 'waiting' : 'reporting'
}

export function deriveWaterLevelCm(waterOffsetMm, waterDepthMm) {
  if (!isNumber(waterOffsetMm) || !isNumber(waterDepthMm) || waterDepthMm <= 0) return null
  return Number(((waterOffsetMm - waterDepthMm) / 10).toFixed(1))
}

export function formatBangkokTimestamp(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'ไม่ทราบเวลา'
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.day}/${values.month}/${values.year} ${values.hour}:${values.minute} น.`
}

function card(key, label, value, unit, extra = {}) {
  return {
    key,
    label,
    value: isNumber(value) ? String(value) : '—',
    unit,
    state: sensorState(value),
    ...extra,
  }
}

export function buildLiveTelemetryView(reading) {
  const waterLevelCm = deriveWaterLevelCm(reading.waterOffset, reading.waterDepth)
  return {
    updatedAtLabel: formatBangkokTimestamp(reading.createdAt),
    waterLevelCm,
    cards: [
      card('waterDepth', 'ระยะน้ำ', reading.waterDepth, 'mm', {
        detail: `ระยะติดตั้ง ${isNumber(reading.waterOffset) ? reading.waterOffset : '—'} mm`,
        derived: waterLevelCm == null ? null : `${waterLevelCm.toFixed(1)} cm จากผิวดิน`,
      }),
      card('temperature', 'อุณหภูมิอากาศ', reading.temperature, '°C'),
      card('humidity', 'ความชื้นอากาศ', reading.humidity, '%'),
      card('pressure', 'ความดันอากาศ', reading.pressure, 'hPa'),
      card('methane', 'มีเทน CH₄', reading.methane, 'ppm', { supplementary: true }),
      card('carbonDioxide', 'คาร์บอนไดออกไซด์ CO₂', reading.carbonDioxide, 'ppm', { supplementary: true }),
      card('soilMoisture', 'ความชื้นดิน', reading.soilMoisture, '%', {
        detail: isNumber(reading.soilMoistureRaw) ? `raw ${reading.soilMoistureRaw}` : null,
      }),
      card('batteryPercentage', 'แบตเตอรี่', reading.batteryPercentage, '%', {
        detail: isNumber(reading.batteryVoltage) ? `${reading.batteryVoltage} mV` : null,
      }),
    ],
    deviceStatus: reading.status,
    deviceError: reading.error,
  }
}
```

Update `frontend/package.json` so both pure test files run:

```json
"test": "node --test src/components/dashboard/dashboardChartTabs.test.js src/components/dashboard/liveTelemetryViewModel.test.js"
```

- [ ] **Step 4: Run frontend tests and verify GREEN**

Run: `npm test`

Working directory: `frontend`

Expected: existing chart-tab tests and new live telemetry tests PASS.

- [ ] **Step 5: Build the presentational panel**

Create `frontend/src/components/dashboard/LiveTelemetryPanel.jsx`. It must:

- call `buildLiveTelemetryView(data.reading)` only when a reading exists;
- always render `0` for waiting measurements;
- show a neutral gray dot and `รอข้อมูลจากเซนเซอร์` for `waiting`;
- show a green dot and `กำลังส่งข้อมูล` for `reporting`;
- show the upstream error in a compact non-fatal panel with a retry button;
- label CH4 and CO2 `ข้อมูลเสริม · ไม่ใช้คำนวณเครดิต`;
- display raw `status` and `error` in the footer without interpreting the codes;
- use a responsive `grid-cols-2 lg:grid-cols-4` grid and the existing PACT colors/classes;
- avoid animation libraries or new dependencies.

Use this component contract:

```jsx
export default function LiveTelemetryPanel({ data, loading, error, onRefresh })
```

The refresh button must be a real `<button type="button">`, have a minimum 44 px touch target,
and disable while `loading`.

- [ ] **Step 6: Run tests and frontend build**

Run: `npm test`

Run: `npm run build`

Working directory: `frontend`

Expected: both commands PASS and Vite reports no new dependency or Leaflet movement into the main chunk.

- [ ] **Step 7: Commit Task 3**

```bash
git add frontend/src/components/dashboard/liveTelemetryViewModel.js frontend/src/components/dashboard/liveTelemetryViewModel.test.js frontend/src/components/dashboard/LiveTelemetryPanel.jsx frontend/package.json
git commit -m "feat(ui): add live telemetry sensor panel"
```

---

### Task 4: Dashboard data flow and independent polling

**Files:**
- Modify: `frontend/src/api/client.js:29-70`
- Modify: `frontend/src/screens/ScreenS6.jsx:1-305`

**Interfaces:**
- Consumes: `GET /user/plots/:plotId/live-telemetry` from Task 2.
- Consumes: `<LiveTelemetryPanel data loading error onRefresh />` from Task 3.
- Produces: `getLiveTelemetry(plotId) -> Promise<{ deviceId, reading }>`.

- [ ] **Step 1: Add the frontend API function**

Add to the plot exports in `frontend/src/api/client.js`:

```js
export const getLiveTelemetry = (plotId) =>
  request('GET', `/user/plots/${plotId}/live-telemetry`)
```

- [ ] **Step 2: Add isolated live telemetry state to ScreenS6**

In `frontend/src/screens/ScreenS6.jsx`, import `getLiveTelemetry` and `LiveTelemetryPanel`, then add:

```js
const [liveTelemetry, setLiveTelemetry] = useState(null)
const [liveTelemetryError, setLiveTelemetryError] = useState(null)
const [liveTelemetryLoading, setLiveTelemetryLoading] = useState(false)
const liveRequestInFlight = useRef(false)
```

Create a stable refresh function that does not clear a previously successful reading when a later
poll fails:

```js
const refreshLiveTelemetry = async () => {
  if (!plotIdRef.current || liveRequestInFlight.current) return
  liveRequestInFlight.current = true
  setLiveTelemetryLoading(true)
  try {
    const data = await getLiveTelemetry(plotIdRef.current)
    setLiveTelemetry(data)
    setLiveTelemetryError(null)
  } catch (error) {
    setLiveTelemetryError(error.message)
  } finally {
    liveRequestInFlight.current = false
    setLiveTelemetryLoading(false)
  }
}
```

- [ ] **Step 3: Add the independent 60-second polling effect**

Add an effect keyed by `plotId`. Reset the reading when changing plots, load immediately, and
clean up the timer:

```js
useEffect(() => {
  if (!plotId) return
  setLiveTelemetry(null)
  setLiveTelemetryError(null)
  refreshLiveTelemetry()
  const interval = setInterval(refreshLiveTelemetry, 60_000)
  return () => clearInterval(interval)
}, [plotId])
```

If the React hooks lint/build reveals a stale closure, extract this flow to a small
`useLiveTelemetry(plotId)` hook with the same returned interface rather than suppressing a warning.

- [ ] **Step 4: Replace the legacy three-card sensor block**

Remove the `SensorGrid` import, `gasForGrid`, and `soilForGrid` variables from `ScreenS6.jsx`.
Keep `d.gas`, `d.soil`, and their historical chart data untouched because those remain part of the
existing dashboard contract.

In the existing sensor section, replace:

```jsx
<SensorGrid gas={gasForGrid} soil={soilForGrid} />
```

with:

```jsx
<LiveTelemetryPanel
  data={liveTelemetry}
  loading={liveTelemetryLoading}
  error={liveTelemetryError}
  onRefresh={refreshLiveTelemetry}
/>
```

Change the section headings from `เซนเซอร์เสริม` to `ข้อมูลสดจากอุปกรณ์`. Do not change the map,
Leaflet lazy imports, dashboard credit/AWD data, chart tabs, or five-second polling of the existing
mock dashboard endpoint.

- [ ] **Step 5: Run all automated verification**

Run: `npm test`

Working directory: `mock-server`

Expected: all backend tests PASS.

Run: `npm test`

Run: `npm run build`

Working directory: `frontend`

Expected: all frontend tests PASS and production build succeeds.

- [ ] **Step 6: Run a real API smoke test through the server adapter**

Start `mock-server` with `PACT_TELEMETRY_API_BASE_URL` and `PACT_TELEMETRY_API_TOKEN` supplied only
through the process environment. Sign in through the frontend and open a plot whose `deviceId` is
`TES-MBO-7ovI`.

Verify in browser developer tools:

- the browser requests only `/v1/user/plots/<plotId>/live-telemetry`;
- no `Authorization: Bearer` header or telemetry token appears in browser requests;
- the panel shows `waterOffset 150 mm` and `waterDepth 0 mm`;
- the panel does not show a derived `+15 cm` water level;
- zero sensor cards say `รอข้อมูลจากเซนเซอร์` while retaining the numeric `0`;
- temperature, humidity, and CO2 show their non-zero upstream values;
- disabling the upstream connection leaves credit, AWD, map, and history visible;
- CH4 and CO2 retain the supplementary-only disclaimer.

- [ ] **Step 7: Commit Task 4**

```bash
git add frontend/src/api/client.js frontend/src/screens/ScreenS6.jsx
git commit -m "feat(dashboard): display real device telemetry"
```

- [ ] **Step 8: Record final evidence**

Run: `git status --short`

Expected: no output.

Run: `git log -5 --oneline --decorate`

Expected: the four task commits appear after design commit `4c4fd51`, with checkpoint `77aa221`
remaining immediately before the design work.
