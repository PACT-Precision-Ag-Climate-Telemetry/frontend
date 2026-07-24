# AgriCarbon Real-API Integration — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the entire AgriCarbon frontend (Login, S1–S8, Admin) to real API calls per
`docs/CREDIT_API_CONTRACT.md` and the teammate's `API_ENDPOINTS.md`, and build a local mock
server (`test/mock-server/`) that implements both contracts so the app is fully testable before
the teammate's real backend exists.

**Architecture:** Mock server = Express + real `better-auth` package (not a hand-rolled
imitation) + Prisma/SQLite, so switching to the real backend later is a `.env` change, not a
rewrite. Frontend = `better-auth/react` client for auth, a thin `fetch` wrapper for `/v1/...`
credit-domain and device endpoints, a small `OnboardingContext` for the multi-step registration
draft, and per-screen wiring replacing the placeholder data introduced in the earlier UI-shell
reset.

**Tech Stack:** Node 20, Express 5, `better-auth`, Prisma + SQLite (mock only), React 18, Vite,
`better-auth/react` client, native `fetch`.

## Global Constraints

- No test framework exists anywhere in this project (frontend has none; mock server is new) —
  do NOT introduce Jest/Vitest as part of this plan. Verification per task = `npm run build`
  (frontend) or a manual `curl`/browser check (mock server), not automated tests. This is a
  deliberate scope decision, not an oversight.
- Auth identifier is **email**, not username — the teammate's `user`/`account` schema
  (`docs/database_schema.md`) has no username column. Existing Login.jsx labels ("ชื่อผู้ใช้")
  must change to "อีเมล".
- Google OAuth will **not** work against the mock server (no real Google client secret available
  locally) — the Google button stays in the UI but only works against a real backend. Document
  this, don't hide the button.
- `farmerUserId`/session user id comes from the Better Auth session on every request — never
  trust a client-supplied id.
- Never hardcode AWD thresholds, status colors, or credit numbers in frontend code — they come
  from `GET /v1/user/plots/:plotId/dashboard` (per `CLAUDE.md`).
- Field names over the wire are camelCase (matches `API_ENDPOINTS.md` convention).
- This project has no git repository — do not run `git init` or `git commit` as part of any
  step; skip the "Commit" step in each task and instead just confirm the change is saved.

---

# PART A — Mock server (`test/mock-server/`)

### Task 1: Scaffold mock server + real Better Auth (email/password)

**Files:**
- Create: `test/mock-server/package.json`
- Create: `test/mock-server/.env`
- Create: `test/mock-server/prisma/schema.prisma`
- Create: `test/mock-server/src/db.js`
- Create: `test/mock-server/src/auth.js`
- Create: `test/mock-server/src/server.js`

**Interfaces:**
- Produces: `prisma` client singleton exported from `src/db.js` as `export const prisma`
- Produces: `auth` (Better Auth instance) exported from `src/auth.js` as `export const auth`
- Produces: Express app listening on `PORT` (default 4000), auth mounted at `/api/auth/*`

- [ ] **Step 1: Init package and install dependencies**

```bash
mkdir -p test/mock-server/src test/mock-server/prisma
cd test/mock-server
npm init -y
npm pkg set type="module"
npm install express cors better-auth @prisma/client
npm install -D prisma
cd ../..
```

- [ ] **Step 2: Write `.env`**

```env
PORT=4000
DATABASE_URL="file:./mock.db"
BETTER_AUTH_SECRET=dev-only-mock-secret-do-not-use-in-prod
BETTER_AUTH_URL=http://localhost:4000
CORS_ORIGIN=http://localhost:5173
```

- [ ] **Step 3: Write minimal Prisma schema (SQLite datasource only — Better Auth models added next step)**

`test/mock-server/prisma/schema.prisma`:
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}
```

- [ ] **Step 4: Write `src/db.js`**

```js
import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient()
```

- [ ] **Step 5: Write `src/auth.js`**

```js
import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { prisma } from './db.js'

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'sqlite' }),
  emailAndPassword: { enabled: true },
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [process.env.CORS_ORIGIN],
})
```

- [ ] **Step 6: Generate Better Auth's required Prisma models into schema.prisma**

Run from `test/mock-server/`:
```bash
npx @better-auth/cli generate --config src/auth.js -y
```
This appends `User`, `Account`, `Session`, `Verification` models to `prisma/schema.prisma`
automatically (matches the teammate's real `user`/`account`/`session`/`verification` tables in
`docs/database_schema.md`, since Better Auth generates the same shape everywhere).

- [ ] **Step 7: Create the SQLite DB from the generated schema**

```bash
cd test/mock-server
npx prisma migrate dev --name init
cd ../..
```
Expected: `test/mock-server/mock.db` created, no errors.

- [ ] **Step 8: Write `src/server.js` (auth mounted, health check only for now)**

```js
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { toNodeHandler } from 'better-auth/node'
import { auth } from './auth.js'

const app = express()

app.use(cors({ origin: process.env.CORS_ORIGIN, credentials: true }))
app.all('/api/auth/*splat', toNodeHandler(auth))
app.use(express.json())

app.get('/', (req, res) => res.json({ message: 'Hello world!' }))

const port = process.env.PORT || 4000
app.listen(port, () => console.log(`Mock server listening on http://localhost:${port}`))
```

- [ ] **Step 9: Add npm scripts and dotenv dependency**

```bash
cd test/mock-server
npm install dotenv
npm pkg set scripts.start="node src/server.js"
npm pkg set scripts.dev="node --watch src/server.js"
cd ../..
```

- [ ] **Step 10: Verify — start the server and hit the health check**

```bash
cd test/mock-server && npm run dev
```
In another terminal: `curl http://localhost:4000/` → expect `{"message":"Hello world!"}`.
Leave the server running for the next task or stop with Ctrl+C.

---

### Task 2: Device & telemetry schema + seed data + mock routes

**Files:**
- Modify: `test/mock-server/prisma/schema.prisma`
- Create: `test/mock-server/src/seed.js`
- Create: `test/mock-server/src/routes/devices.js`
- Modify: `test/mock-server/src/server.js`

**Interfaces:**
- Consumes: `prisma` from `src/db.js`, `auth` from `src/auth.js` (Task 1)
- Produces: Express router `devicesRouter` mounted at `/v1/user/devices` (default export from
  `src/routes/devices.js`)
- Produces: `requireSession` middleware (defined in this task, reused by every later route file)
  exported from `src/routes/_auth.js`

- [ ] **Step 1: Add Device/Telemetry models to Prisma schema**

Append to `test/mock-server/prisma/schema.prisma` (field names match
`docs/database_schema.md` exactly, plus `sensorOffsetCm` per the design doc §3):

```prisma
model Device {
  id             String        @id @default(cuid())
  modelName      String
  version        String
  latitude       Float
  longitude      Float
  mcc            Int
  mnc            Int
  sensorOffsetCm Float         @default(15.0)
  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt
  telemetry      Telemetry[]
  userDevices    UserDevice[]
  plot           Plot?
}

model UserDevice {
  id        String   @id @default(cuid())
  userId    String
  deviceId  String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  user      User     @relation(fields: [userId], references: [id])
  device    Device   @relation(fields: [deviceId], references: [id])
}

model Telemetry {
  id                  String   @id @default(cuid())
  deviceId            String
  carbonDioxideLevel  Float?
  methaneLevel        Float?
  waterLevel          Float
  soilMoistureLevel   Float?
  batteryLevel        Float?
  batteryVoltage      Float?
  status              String   @default("[1]")
  methaneRaw          Float?
  soilMoistureRaw     Float?
  createdAt           DateTime @default(now())
  device              Device   @relation(fields: [deviceId], references: [id])
}
```

Better Auth's generated `User` model needs a back-relation for `UserDevice` — open
`prisma/schema.prisma`, find the `model User {` block generated in Task 1 Step 6, and add this
line inside it: `userDevices UserDevice[]`

- [ ] **Step 2: Migrate**

```bash
cd test/mock-server
npx prisma migrate dev --name add_device_telemetry
cd ../..
```

- [ ] **Step 3: Write the shared session-check middleware**

`test/mock-server/src/routes/_auth.js`:
```js
import { auth } from '../auth.js'

export async function requireSession(req, res, next) {
  const session = await auth.api.getSession({ headers: req.headers })
  if (!session) return res.status(401).json({ message: 'Unauthorized' })
  req.userId = session.user.id
  next()
}
```

- [ ] **Step 4: Write the seed script**

`test/mock-server/src/seed.js`:
```js
import { prisma } from './db.js'

async function main() {
  const user = await prisma.user.upsert({
    where: { email: 'somchai@example.com' },
    update: {},
    create: {
      email: 'somchai@example.com',
      name: 'สมชาย ใจดี',
      emailVerified: true,
    },
  })

  const device = await prisma.device.upsert({
    where: { id: 'device-demo-0001' },
    update: {},
    create: {
      id: 'device-demo-0001',
      modelName: 'ESP32-S3-SIM7670G-4G',
      version: '1.0.0',
      latitude: 13.7278,
      longitude: 100.7773,
      mcc: 520,
      mnc: 3,
      sensorOffsetCm: 15.0,
    },
  })

  await prisma.userDevice.upsert({
    where: { id: 'userdevice-demo-0001' },
    update: {},
    create: { id: 'userdevice-demo-0001', userId: user.id, deviceId: device.id },
  })

  const now = Date.now()
  for (let i = 0; i < 20; i++) {
    await prisma.telemetry.create({
      data: {
        deviceId: device.id,
        carbonDioxideLevel: 400 + Math.random() * 30,
        methaneLevel: 1.5 + Math.random() * 2,
        waterLevel: 5 + Math.random() * 25, // raw distance, cm
        soilMoistureLevel: 55 + Math.random() * 20,
        batteryLevel: 80 - i * 0.5,
        batteryVoltage: 3.9,
        createdAt: new Date(now - (20 - i) * 3600_000),
      },
    })
  }

  console.log('Seeded:', { userId: user.id, deviceId: device.id })
}

main().finally(() => prisma.$disconnect())
```

- [ ] **Step 5: Write the devices route**

`test/mock-server/src/routes/devices.js`:
```js
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'

const router = Router()

function toDeviceJson(d) {
  return {
    id: d.id,
    modelName: d.modelName,
    version: d.version,
    latitude: d.latitude,
    longitude: d.longitude,
    mcc: d.mcc,
    mnc: d.mnc,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  }
}

router.get('/', requireSession, async (req, res) => {
  const links = await prisma.userDevice.findMany({
    where: { userId: req.userId },
    include: { device: true },
  })
  res.json({ data: links.map((l) => toDeviceJson(l.device)) })
})

router.get('/:deviceId/telemetry/latest', requireSession, async (req, res) => {
  const t = await prisma.telemetry.findFirst({
    where: { deviceId: req.params.deviceId },
    orderBy: { createdAt: 'desc' },
  })
  if (!t) return res.status(404).json({ message: 'ไม่มีข้อมูล telemetry' })
  res.json({ data: t })
})

router.get('/:deviceId/telemetry', requireSession, async (req, res) => {
  const limit = Number(req.query.limit) || 100
  const list = await prisma.telemetry.findMany({
    where: { deviceId: req.params.deviceId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
  res.json({ data: list })
})

export default router
```

- [ ] **Step 6: Mount the router**

Edit `test/mock-server/src/server.js` — add after the `express.json()` line:
```js
import devicesRouter from './routes/devices.js'
// ...
app.use('/v1/user/devices', devicesRouter)
```

- [ ] **Step 7: Verify**

```bash
cd test/mock-server && node src/seed.js && npm run dev
```
Manual check (needs a session cookie — full login flow arrives in Task 15; for now confirm the
server starts with no errors and `curl http://localhost:4000/v1/user/devices` returns
`401 {"message":"Unauthorized"}` — proves the middleware runs).

---

### Task 3: Plot, season, and credit-estimate routes

**Files:**
- Modify: `test/mock-server/prisma/schema.prisma`
- Create: `test/mock-server/src/credit.js`
- Create: `test/mock-server/src/routes/plots.js`
- Modify: `test/mock-server/src/server.js`

**Interfaces:**
- Consumes: `requireSession` (Task 2), `prisma` (Task 1)
- Produces: `computeSfw`, `computeCreditEstimate` from `src/credit.js` (used again in Task 5)
- Produces: Express router mounted at `/v1/user/plots`

- [ ] **Step 1: Add Plot/Season models**

Append to `test/mock-server/prisma/schema.prisma`:
```prisma
model Plot {
  id                       String    @id @default(cuid())
  farmerUserId             String
  deviceId                 String?   @unique
  plotName                 String
  areaRai                  Float
  riceVariety              String
  plantingMethod           String
  waterSource              String
  strawManagement          String?
  fertilizerType           String?
  fertilizerAmountKgPerRai Float?
  baselineWaterMgmt        String
  baselinePreSeasonWater   String
  baselineOrganicMaterial  String
  status                   String    @default("pending")
  createdAt                DateTime  @default(now())
  device                   Device?   @relation(fields: [deviceId], references: [id])
  seasons                  Season[]
}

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

- [ ] **Step 2: Migrate**

```bash
cd test/mock-server
npx prisma migrate dev --name add_plot_season
cd ../..
```

- [ ] **Step 3: Write the shared SFw/SFp/SFo lookup + estimate function**

`test/mock-server/src/credit.js` — constants from
`docs/superpowers/specs/2026-07-24-credit-calculation-backend-design.md` §6:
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

export function computeSfo(organicMaterialKey, roaKgPerRai = 0) {
  const cfoa = CFOA[organicMaterialKey] ?? 0
  if (cfoa === 0) return 1
  return Math.pow(1 + roaKgPerRai * 0.00625 * cfoa, 0.59)
}

export function computeCreditEstimate({ areaRai, waterMgmtKey, preSeasonWaterKey, organicMaterialKey }) {
  const sfw = SFW[waterMgmtKey] ?? SFW.continuous_flooding
  const sfp = SFP[preSeasonWaterKey] ?? SFP.no_flood_lt_180d_or_short
  const sfo = computeSfo(organicMaterialKey)
  const seasonDays = 120
  const efCh4 = EC_B * sfw * sfp * sfo // kgCH4/rai/day
  const totalCh4Kg = efCh4 * areaRai * seasonDays
  const GWP_CH4 = 27 // IPCC AR6 default; teammate/我们 must confirm the อบก.-announced value later
  const tco2ePerSeason = (totalCh4Kg * GWP_CH4) / 1000
  return {
    estimatedTco2ePerYear: Number((tco2ePerSeason * 2).toFixed(2)),
    estimatedTco2ePerSeason: Number(tco2ePerSeason.toFixed(2)),
    carbonCreditsPerSeason: Number((tco2ePerSeason * 0.85).toFixed(2)),
    details: { waterManagementCategory: waterMgmtKey, sfw, sfp, sfo: Number(sfo.toFixed(2)) },
  }
}
```

- [ ] **Step 4: Write the plots route**

`test/mock-server/src/routes/plots.js`:
```js
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'
import { computeCreditEstimate } from '../credit.js'

const router = Router()

router.post('/', requireSession, async (req, res) => {
  const b = req.body
  const plot = await prisma.plot.create({
    data: {
      farmerUserId: req.userId,
      plotName: b.plotName,
      areaRai: b.areaRai,
      riceVariety: b.riceVariety,
      plantingMethod: b.plantingMethod,
      waterSource: b.waterSource,
      strawManagement: b.strawManagement ?? null,
      fertilizerType: b.fertilizerType ?? null,
      fertilizerAmountKgPerRai: b.fertilizerAmountKgPerRai ?? null,
      baselineWaterMgmt: b.baselineWaterMgmt,
      baselinePreSeasonWater: b.baselinePreSeasonWater,
      baselineOrganicMaterial: b.baselineOrganicMaterial,
    },
  })
  res.status(201).json({
    data: {
      id: plot.id,
      farmerUserId: plot.farmerUserId,
      deviceId: plot.deviceId,
      plotName: plot.plotName,
      areaRai: plot.areaRai,
      riceVariety: plot.riceVariety,
      status: plot.status,
      createdAt: plot.createdAt,
    },
  })
})

router.get('/', requireSession, async (req, res) => {
  const plots = await prisma.plot.findMany({ where: { farmerUserId: req.userId } })
  res.json({
    data: plots.map((p) => ({
      id: p.id, plotName: p.plotName, areaRai: p.areaRai, riceVariety: p.riceVariety,
      status: p.status, deviceId: p.deviceId,
    })),
  })
})

router.get('/:plotId/credit-estimate', requireSession, async (req, res) => {
  const plot = await prisma.plot.findUnique({ where: { id: req.params.plotId } })
  if (!plot) return res.status(404).json({ message: 'ไม่พบข้อมูลแปลงนา' })
  const estimate = computeCreditEstimate({
    areaRai: plot.areaRai,
    waterMgmtKey: plot.baselineWaterMgmt,
    preSeasonWaterKey: plot.baselinePreSeasonWater,
    organicMaterialKey: plot.baselineOrganicMaterial,
  })
  res.json({ data: { plotId: plot.id, areaRai: plot.areaRai, ...estimate } })
})

router.post('/:plotId/confirm', requireSession, async (req, res) => {
  const { deviceId, seasonName } = req.body
  const device = await prisma.device.findUnique({ where: { id: deviceId } })
  if (!device) return res.status(404).json({ message: 'ไม่พบอุปกรณ์' })

  const conflicting = await prisma.plot.findUnique({ where: { deviceId } })
  if (conflicting && conflicting.id !== req.params.plotId) {
    return res.status(400).json({ message: 'อุปกรณ์นี้ถูกผูกกับแปลงอื่นแล้ว' })
  }

  await prisma.plot.update({
    where: { id: req.params.plotId },
    data: { deviceId, status: 'active' },
  })
  const season = await prisma.season.create({
    data: { plotId: req.params.plotId, seasonName },
  })
  res.json({
    message: 'ยืนยันแปลงนาสำเร็จ',
    data: { plotId: req.params.plotId, seasonId: season.id, deviceId },
  })
})

export default router
```

- [ ] **Step 5: Mount the router**

Edit `test/mock-server/src/server.js`, add:
```js
import plotsRouter from './routes/plots.js'
// ...
app.use('/v1/user/plots', plotsRouter)
```

- [ ] **Step 6: Verify**

```bash
cd test/mock-server && npm run dev
```
`curl http://localhost:4000/v1/user/plots` → expect `401` (same reasoning as Task 2 Step 7 —
full auth flow is tested end-to-end in Task 15).

---

### Task 4: Dashboard, AWD-cycles, and milestone routes

**Files:**
- Modify: `test/mock-server/prisma/schema.prisma`
- Create: `test/mock-server/src/routes/seasons.js`
- Modify: `test/mock-server/src/routes/plots.js`
- Modify: `test/mock-server/src/server.js`

**Interfaces:**
- Consumes: `computeSfw`/`EC_B`/etc from `src/credit.js` (Task 3), `requireSession` (Task 2)
- Produces: `GET /v1/user/plots/:plotId/dashboard`, `GET /v1/user/plots/:plotId/awd-cycles`,
  `GET`/`POST /v1/user/seasons/:seasonId/milestones*`

- [ ] **Step 1: Add AwdCycle and Milestone models**

Append to `test/mock-server/prisma/schema.prisma`:
```prisma
model AwdCycle {
  id                       String    @id @default(cuid())
  plotId                   String
  seasonId                 String
  cycleNumber              Int
  phase                    String
  startTime                DateTime  @default(now())
  endTime                  DateTime?
  minWaterLevelCm          Float?
  maxWaterLevelCm          Float?
  waterManagementCategory  String?
  sfWApplied               Float?
  status                   String    @default("active")
}

model Milestone {
  id            String   @id @default(cuid())
  seasonId      String
  milestoneType String
  recordedDate  DateTime @default(now())
  waterLevelCm  Float?
  co2Ppm        Float?
  ch4Ppm        Float?
  soilMoisturePct Float?
  createdAt     DateTime @default(now())
}
```

- [ ] **Step 2: Migrate**

```bash
cd test/mock-server
npx prisma migrate dev --name add_awd_cycle_milestone
cd ../..
```

- [ ] **Step 3: Add the dashboard + awd-cycles handlers to `src/routes/plots.js`**

Add near the top of the file: `import { EC_B, SFW } from '../credit.js'`

Append before `export default router`:
```js
const THRESHOLDS_CM = { floodMax: 5, soilSurface: 0, awdTarget: -15, criticalDry: -20 }

router.get('/:plotId/dashboard', requireSession, async (req, res) => {
  const plot = await prisma.plot.findUnique({ where: { id: req.params.plotId } })
  if (!plot) return res.status(404).json({ message: 'ไม่พบข้อมูลแปลงนา' })

  const season = await prisma.season.findFirst({
    where: { plotId: plot.id, status: 'active' },
    orderBy: { createdAt: 'desc' },
  })

  let latest = null
  if (plot.deviceId) {
    latest = await prisma.telemetry.findFirst({
      where: { deviceId: plot.deviceId },
      orderBy: { createdAt: 'desc' },
    })
  }
  const device = plot.deviceId ? await prisma.device.findUnique({ where: { id: plot.deviceId } }) : null

  const waterLevelCm = latest && device ? device.sensorOffsetCm - latest.waterLevel : 0
  const phase = waterLevelCm <= THRESHOLDS_CM.awdTarget ? 'drying' : 'wetting'
  const statusColor = waterLevelCm <= THRESHOLDS_CM.awdTarget ? 'green'
    : waterLevelCm <= THRESHOLDS_CM.soilSurface ? 'yellow' : 'orange'
  const statusLabel = phase === 'drying' ? 'อยู่ในโซน AWD' : 'กำลังแห้ง รอถึงเกณฑ์ AWD'

  const chartRows = await prisma.telemetry.findMany({
    where: plot.deviceId ? { deviceId: plot.deviceId } : { id: '__none__' },
    orderBy: { createdAt: 'desc' },
    take: 7,
  })
  const toChart = (rows, pick) =>
    rows.reverse().map((r) => ({ label: r.createdAt.toISOString().slice(5, 10), value: pick(r) }))

  res.json({
    data: {
      plotId: plot.id,
      plotName: plot.plotName,
      areaRai: plot.areaRai,
      riceVariety: plot.riceVariety,
      seasonId: season?.id ?? null,
      seasonName: season?.seasonName ?? null,
      totalCreditTco2e: 0,
      creditCalculationBasis: 'awd_water_category',
      awd: {
        currentPhase: phase,
        waterLevelCm: Number(waterLevelCm.toFixed(1)),
        sensorOffsetCm: device?.sensorOffsetCm ?? 15.0,
        waterLevelDataQuality: latest ? 'confirmed' : 'unconfirmed',
        distanceToAwdThresholdCm: Number((waterLevelCm - THRESHOLDS_CM.awdTarget).toFixed(1)),
        statusLabel,
        statusColor,
        thresholdsCm: THRESHOLDS_CM,
      },
      gas: {
        co2Ppm: latest?.carbonDioxideLevel ?? null,
        ch4Ppm: latest?.methaneLevel ?? null,
        isSupplementaryOnly: true,
        disclaimer: 'ข้อมูลตรวจวัดเสริมเพื่อติดตามผล ไม่ใช่ค่าที่ใช้คำนวณคาร์บอนเครดิตอย่างเป็นทางการ',
      },
      soil: { moisturePct: latest?.soilMoistureLevel ?? null, status: 'normal' },
      chartWater7d: toChart(chartRows, (r) => device ? Number((device.sensorOffsetCm - r.waterLevel).toFixed(1)) : 0),
      chartGas7d: toChart(chartRows, (r) => r.methaneLevel ?? 0),
      alerts: [],
      lastUpdated: latest?.createdAt ?? new Date().toISOString(),
    },
  })
})

router.get('/:plotId/awd-cycles', requireSession, async (req, res) => {
  const cycles = await prisma.awdCycle.findMany({ where: { plotId: req.params.plotId } })
  res.json({
    data: cycles.map((c) => ({
      id: c.id, cycleNumber: c.cycleNumber, phase: c.phase, startTime: c.startTime,
      endTime: c.endTime, waterManagementCategory: c.waterManagementCategory,
      sfWApplied: c.sfWApplied, status: c.status, dataQualityCoveragePct: null,
    })),
  })
})
```

- [ ] **Step 4: Write the seasons/milestones route**

`test/mock-server/src/routes/seasons.js`:
```js
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'

const router = Router()

router.get('/:seasonId/milestones', requireSession, async (req, res) => {
  const list = await prisma.milestone.findMany({
    where: { seasonId: req.params.seasonId },
    orderBy: { recordedDate: 'desc' },
  })
  res.json({ data: list })
})

router.post('/:seasonId/milestones/record', requireSession, async (req, res) => {
  const season = await prisma.season.findUnique({ where: { id: req.params.seasonId } })
  if (!season) return res.status(404).json({ message: 'ไม่พบข้อมูลฤดูกาล' })

  const plot = await prisma.plot.findUnique({ where: { id: season.plotId } })
  const latest = plot?.deviceId
    ? await prisma.telemetry.findFirst({ where: { deviceId: plot.deviceId }, orderBy: { createdAt: 'desc' } })
    : null

  const milestone = await prisma.milestone.create({
    data: {
      seasonId: req.params.seasonId,
      milestoneType: req.body.milestoneType,
      recordedDate: req.body.recordedDate ? new Date(req.body.recordedDate) : new Date(),
      co2Ppm: latest?.carbonDioxideLevel ?? null,
      ch4Ppm: latest?.methaneLevel ?? null,
      soilMoisturePct: latest?.soilMoistureLevel ?? null,
      waterLevelCm: season.currentWaterLevelCm,
    },
  })
  res.status(201).json({ data: milestone })
})

export default router
```

- [ ] **Step 5: Mount the router**

Edit `test/mock-server/src/server.js`, add:
```js
import seasonsRouter from './routes/seasons.js'
// ...
app.use('/v1/user/seasons', seasonsRouter)
```

- [ ] **Step 6: Verify**

```bash
cd test/mock-server && npx prisma generate && npm run dev
```
Expect the server to start with no errors (route-level auth checks are exercised end-to-end in
Task 15).

---

### Task 5: Admin routes

**Files:**
- Create: `test/mock-server/src/routes/admin.js`
- Modify: `test/mock-server/src/server.js`

**Interfaces:**
- Consumes: `requireSession` (Task 2) — note: admin routes additionally require `role === 'admin'`
- Produces: `GET /v1/admin/users`, `GET /v1/admin/devices`, `GET /v1/admin/telemetry`

- [ ] **Step 1: Write the admin route**

`test/mock-server/src/routes/admin.js`:
```js
import { Router } from 'express'
import { prisma } from '../db.js'
import { requireSession } from './_auth.js'

const router = Router()

async function requireAdmin(req, res, next) {
  const user = await prisma.user.findUnique({ where: { id: req.userId } })
  if (!user || user.role !== 'admin') return res.status(403).json({ message: 'Admin access required' })
  next()
}

router.get('/users', requireSession, requireAdmin, async (req, res) => {
  const users = await prisma.user.findMany({ where: { role: { not: 'admin' } } })
  res.json({
    data: users.map((u) => ({
      id: u.id, name: u.name, email: u.email, role: u.role, banned: u.banned, createdAt: u.createdAt,
    })),
  })
})

router.get('/devices', requireSession, requireAdmin, async (req, res) => {
  const devices = await prisma.device.findMany()
  res.json({
    data: devices.map((d) => ({
      id: d.id, modelName: d.modelName, version: d.version, latitude: d.latitude,
      longitude: d.longitude, mcc: d.mcc, mnc: d.mnc, createdAt: d.createdAt, updatedAt: d.updatedAt,
    })),
  })
})

router.get('/telemetry', requireSession, requireAdmin, async (req, res) => {
  const skip = Number(req.query.skip) || 0
  const limit = Math.min(Number(req.query.limit) || 50, 500)
  const where = req.query.deviceId ? { deviceId: req.query.deviceId } : {}
  const list = await prisma.telemetry.findMany({
    where, orderBy: { createdAt: 'desc' }, skip, take: limit,
  })
  res.json({ data: list })
})

export default router
```

- [ ] **Step 2: Mount the router and seed an admin user**

Edit `test/mock-server/src/server.js`, add:
```js
import adminRouter from './routes/admin.js'
// ...
app.use('/v1/admin', adminRouter)
```

Edit `test/mock-server/src/seed.js`, add before `console.log('Seeded:'...)`:
```js
  await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: { email: 'admin@example.com', name: 'แอดมิน ระบบ', emailVerified: true, role: 'admin' },
  })
```

- [ ] **Step 3: Verify**

```bash
cd test/mock-server && node src/seed.js && npm run dev
```
`curl http://localhost:4000/v1/admin/users` → expect `401` (no session yet — proves route wiring;
full check happens in Task 15 once login works).

---

# PART B — Frontend auth & API infrastructure

### Task 6: Auth client + env config

**Files:**
- Modify: `frontend/package.json`
- Create: `frontend/.env.local`
- Create: `frontend/src/api/authClient.js`

**Interfaces:**
- Produces: `authClient` (default export) with `.signIn`, `.signUp`, `.signOut`, `.useSession`
  (used by Task 8's `AuthContext`)

- [ ] **Step 1: Install the client package**

```bash
cd frontend
npm install better-auth
cd ..
```

- [ ] **Step 2: Write `.env.local`**

```env
VITE_API_BASE_URL=http://localhost:4000/v1
VITE_AUTH_BASE_URL=http://localhost:4000
VITE_GOOGLE_CLIENT_ID=
```
(Keep `VITE_GOOGLE_CLIENT_ID` blank for mock testing — Google login won't work locally per
Global Constraints; fill it in when pointed at a real backend.)

- [ ] **Step 3: Write `src/api/authClient.js`**

```js
import { createAuthClient } from 'better-auth/react'

export const authClient = createAuthClient({
  baseURL: import.meta.env.VITE_AUTH_BASE_URL || 'http://localhost:4000',
})

export default authClient
```

- [ ] **Step 4: Verify**

```bash
cd frontend && npm run build
```
Expect: build succeeds (this task only adds a module, doesn't wire it into any screen yet).

---

### Task 7: Credit-domain + device API client

**Files:**
- Create: `frontend/src/api/client.js`

**Interfaces:**
- Consumes: nothing (standalone fetch wrapper)
- Produces: `createPlot`, `getPlots`, `getCreditEstimate`, `confirmPlot`, `getDashboard`,
  `getAwdCycles`, `getMilestones`, `recordMilestone`, `getDevices`, `adminListFarmers`,
  `adminListDevices`, `adminListTelemetry` — all named exports, all `async`, all return the
  parsed `data` (unwrapped from `{ data: ... }`)

- [ ] **Step 1: Write the fetch wrapper and all endpoint functions**

`frontend/src/api/client.js`:
```js
const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/v1'

async function request(method, path, body = null) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // send the Better Auth session cookie
  }
  if (body) options.body = JSON.stringify(body)

  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, options)
  } catch {
    throw new Error('ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้ กรุณาตรวจสอบการเชื่อมต่อ')
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }))
    throw new Error(err.message || `HTTP ${res.status}`)
  }
  const json = await res.json()
  return 'data' in json ? json.data : json
}

// Plots
export const createPlot = (data) => request('POST', '/user/plots', data)
export const getPlots = () => request('GET', '/user/plots')
export const getCreditEstimate = (plotId) => request('GET', `/user/plots/${plotId}/credit-estimate`)
export const confirmPlot = (plotId, data) => request('POST', `/user/plots/${plotId}/confirm`, data)
export const getDashboard = (plotId) => request('GET', `/user/plots/${plotId}/dashboard`)
export const getAwdCycles = (plotId) => request('GET', `/user/plots/${plotId}/awd-cycles`)

// Seasons & milestones
export const getMilestones = (seasonId) => request('GET', `/user/seasons/${seasonId}/milestones`)
export const recordMilestone = (seasonId, data) =>
  request('POST', `/user/seasons/${seasonId}/milestones/record`, data)

// Devices (teammate's API, reused as-is)
export const getDevices = () => request('GET', '/user/devices')

// Admin (teammate's API, reused as-is)
export const adminListFarmers = () => request('GET', '/admin/users')
export const adminListDevices = () => request('GET', '/admin/devices')
export const adminListTelemetry = (skip = 0, limit = 50, deviceId = null) => {
  let q = `?skip=${skip}&limit=${limit}`
  if (deviceId) q += `&deviceId=${deviceId}`
  return request('GET', `/admin/telemetry${q}`)
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```
Expect: build succeeds.

---

### Task 8: Real `AuthContext`

**Files:**
- Create: `frontend/src/state/AuthContext.jsx`

**Interfaces:**
- Consumes: `authClient` (Task 6)
- Produces: `useAuth()` hook returning `{ user, loading, plots, currentPlotId, setCurrentPlotId,
  googleLogin(idToken), loginWithEmail(email, password), registerWithEmail({email, password,
  name}), logout(), refreshPlots() }` — used by every screen in Part C

- [ ] **Step 1: Write the context**

`frontend/src/state/AuthContext.jsx`:
```jsx
import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { authClient } from '../api/authClient.js'
import { getPlots } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [plots, setPlots] = useState([])
  const [currentPlotId, setCurrentPlotId] = useState(null)

  const refreshPlots = useCallback(async () => {
    try {
      const list = await getPlots()
      setPlots(list)
      if (list.length === 1) setCurrentPlotId(list[0].id)
      return list
    } catch {
      return []
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function init() {
      const { data } = await authClient.getSession()
      if (cancelled) return
      if (data?.user) {
        setUser(data.user)
        await refreshPlots()
      }
      setLoading(false)
    }
    init()
    return () => { cancelled = true }
  }, [refreshPlots])

  const googleLogin = useCallback(async (idToken) => {
    const { data, error } = await authClient.signIn.social({ provider: 'google', idToken: { token: idToken } })
    if (error) throw new Error(error.message || 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ')
    setUser(data.user)
    await refreshPlots()
    return data
  }, [refreshPlots])

  const loginWithEmail = useCallback(async (email, password) => {
    const { data, error } = await authClient.signIn.email({ email, password })
    if (error) throw new Error(error.message || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง')
    setUser(data.user)
    await refreshPlots()
    return data
  }, [refreshPlots])

  const registerWithEmail = useCallback(async ({ email, password, name }) => {
    const { data, error } = await authClient.signUp.email({ email, password, name })
    if (error) throw new Error(error.message || 'สมัครสมาชิกไม่สำเร็จ')
    setUser(data.user)
    return data
  }, [])

  const logout = useCallback(async () => {
    await authClient.signOut()
    setUser(null)
    setPlots([])
    setCurrentPlotId(null)
  }, [])

  return (
    <AuthContext.Provider value={{
      user, loading, plots, currentPlotId, setCurrentPlotId,
      googleLogin, loginWithEmail, registerWithEmail, logout, refreshPlots,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```
Expect: build succeeds (still not wired into `App.jsx` — that's Task 14).

---

### Task 9: `OnboardingContext` (multi-step registration draft)

**Files:**
- Create: `frontend/src/state/OnboardingContext.jsx`

**Interfaces:**
- Produces: `useOnboarding()` hook returning `{ state, update, reset, plotId, setPlotId }` — `state`
  holds every field collected across S1 → baseline → S2 → S3 (see Task 13/16-18)

- [ ] **Step 1: Write the context**

`frontend/src/state/OnboardingContext.jsx`:
```jsx
import { createContext, useContext, useState, useCallback, useEffect } from 'react'

const OnboardingContext = createContext(null)
const DRAFT_KEY = 'agricarbon_draft'

const initialState = {
  name: '',
  province: 'กรุงเทพฯ',
  amphoe: 'ลาดกระบัง',
  tambon: 'ลาดกระบัง',
  baselineWaterMgmt: 'continuous_flooding',
  baselinePreSeasonWater: 'no_flood_lt_180d_or_short',
  baselineOrganicMaterial: 'none',
  baselineFertilizerChemicalKgPerRai: '',
  baselineFertilizerOrganicKgPerRai: '',
  area: '',
  variety: '',
  plant: 'transplant',
  water: 'irr',
  straw: 'plow_under',
  fert: 'yes',
  fertQty: '',
  fertilizerChemicalKgPerRai: '',
  plantMonth: 'พฤษภาคม',
}

function loadDraft() {
  try {
    const saved = localStorage.getItem(DRAFT_KEY)
    if (!saved) return initialState
    const parsed = JSON.parse(saved)
    return { ...initialState, ...parsed }
  } catch {
    return initialState
  }
}

export function OnboardingProvider({ children }) {
  const [state, setState] = useState(loadDraft)
  const [plotId, setPlotId] = useState(null)

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(state))
  }, [state])

  const update = useCallback((key, value) => {
    setState((prev) => ({ ...prev, [key]: value }))
  }, [])

  const reset = useCallback(() => {
    setState(initialState)
    setPlotId(null)
    localStorage.removeItem(DRAFT_KEY)
  }, [])

  return (
    <OnboardingContext.Provider value={{ state, update, reset, plotId, setPlotId }}>
      {children}
    </OnboardingContext.Provider>
  )
}

export function useOnboarding() {
  const ctx = useContext(OnboardingContext)
  if (!ctx) throw new Error('useOnboarding must be used within OnboardingProvider')
  return ctx
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

# PART C — Screens

### Task 10: `StepBar` — add the baseline-history step

**Files:**
- Modify: `frontend/src/components/ui/StepBar.jsx`

- [ ] **Step 1: Add the `history` step and re-space the fill bar**

Replace the file contents:
```jsx
export default function StepBar({ currentStep }) {
  const steps = [
    { key: 'farmer', label: 'ข้อมูลเกษตรกร' },
    { key: 'history', label: 'ประวัติทำนา' },
    { key: 'plot', label: 'แปลงนา' },
    { key: 'prep', label: 'เตรียมนา' },
    { key: 'confirm', label: 'ยืนยัน' },
  ]
  const stepIndex = steps.findIndex((s) => s.key === currentStep)
  const fillWidths = { farmer: '5%', history: '27%', plot: '50%', prep: '73%', confirm: '95%' }

  return (
    <div className="step-bar">
      <div className="step-labels">
        {steps.map((s, i) => (
          <div
            key={s.key}
            className={`step-label ${i === stepIndex ? 'active' : ''} ${i < stepIndex ? 'done' : ''}`}
          >
            {i < stepIndex ? `✓ ${s.label}` : s.label}
          </div>
        ))}
      </div>
      <div className="step-track">
        <div className="step-fill" style={{ width: fillWidths[currentStep] || '0%' }} />
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 11: Baseline dropdown option sets

**Files:**
- Modify: `frontend/src/data/sheetData.js`

- [ ] **Step 1: Add two new entries to `SHEET_DATA`**

Add inside the exported object (after the existing `plantMonth` entry, before the closing `}`):
```js
  preSeasonWater: {
    title: 'การจัดการน้ำก่อนฤดูปลูก (แบบเดิม)',
    items: [
      'ขังก่อนปลูกมากกว่า 30 วัน',
      'ไม่ขังก่อนปลูกน้อยกว่า 180 วัน หรือขังสั้นๆ น้อยกว่า 30 วัน',
      'ไม่ขังก่อนปลูกมากกว่า 180 วัน',
      'ไม่ขังก่อนปลูกมากกว่า 365 วัน หรือสลับพืชอื่น',
    ],
  },
  organicMaterial: {
    title: 'วัสดุอินทรีย์ปรับปรุงดิน (แบบเดิม)',
    items: [
      'ไม่ใส่',
      'ไถกลบฟางน้อยกว่า 30 วันก่อนปลูก',
      'ไถกลบฟางมากกว่า 30 วันก่อนปลูก',
      'ปุ๋ยพืชสด',
      'ปุ๋ยคอก',
      'ปุ๋ยหมัก',
    ],
  },
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 12: `ScreenBaseline.jsx` — new screen

**Files:**
- Create: `frontend/src/screens/ScreenBaseline.jsx`

**Interfaces:**
- Consumes: `useOnboarding()` (Task 9), `SHEET_DATA` (Task 11), `Chip`/`ChipGrid`,
  `DropdownTrigger`, `BottomSheet`, `TopBar`, `StepBar` (existing components)
- Produces: fields on `OnboardingContext.state`: `baselineWaterMgmt`, `baselinePreSeasonWater`,
  `baselineOrganicMaterial`, `baselineFertilizerChemicalKgPerRai`,
  `baselineFertilizerOrganicKgPerRai` — internal-key values (see the label maps below), consumed
  by Task 16 (`ScreenS4`)'s `POST /user/plots` call

- [ ] **Step 1: Write the screen**

`frontend/src/screens/ScreenBaseline.jsx`:
```jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import Chip, { ChipGrid } from '../components/ui/Chip.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

const WATER_MGMT_OPTIONS = [
  { key: 'continuous_flooding', label: 'ขังน้ำตลอดฤดู' },
  { key: 'single_drainage', label: 'ระบายน้ำ 1 ครั้ง' },
  { key: 'multiple_drainage', label: 'ระบายน้ำหลายครั้ง' },
]

const PRE_SEASON_LABEL_TO_KEY = {
  'ขังก่อนปลูกมากกว่า 30 วัน': 'flood_gt_30d',
  'ไม่ขังก่อนปลูกน้อยกว่า 180 วัน หรือขังสั้นๆ น้อยกว่า 30 วัน': 'no_flood_lt_180d_or_short',
  'ไม่ขังก่อนปลูกมากกว่า 180 วัน': 'no_flood_gt_180d',
  'ไม่ขังก่อนปลูกมากกว่า 365 วัน หรือสลับพืชอื่น': 'no_flood_gt_365d_or_rotation',
}

const ORGANIC_LABEL_TO_KEY = {
  'ไม่ใส่': 'none',
  'ไถกลบฟางน้อยกว่า 30 วันก่อนปลูก': 'plow_under_lt_30d',
  'ไถกลบฟางมากกว่า 30 วันก่อนปลูก': 'plow_under_gt_30d',
  'ปุ๋ยพืชสด': 'green_manure',
  'ปุ๋ยคอก': 'farm_manure',
  'ปุ๋ยหมัก': 'compost',
}

const KEY_TO_LABEL = (map) => Object.fromEntries(Object.entries(map).map(([l, k]) => [k, l]))
const PRE_SEASON_KEY_TO_LABEL = KEY_TO_LABEL(PRE_SEASON_LABEL_TO_KEY)
const ORGANIC_KEY_TO_LABEL = KEY_TO_LABEL(ORGANIC_LABEL_TO_KEY)

export default function ScreenBaseline({ showToast }) {
  const navigate = useNavigate()
  const { state, update } = useOnboarding()
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    if (sheet === 'preSeasonWater') update('baselinePreSeasonWater', PRE_SEASON_LABEL_TO_KEY[val])
    if (sheet === 'organicMaterial') update('baselineOrganicMaterial', ORGANIC_LABEL_TO_KEY[val])
    showToast(`เลือก ${val}`)
    setSheet(null)
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/register/step-1')} />
      <div className="scroll-area">
        <StepBar currentStep="history" />
        <div className="content">
          <div className="tip" style={{ marginTop: '14px' }}>
            <div>
              <div className="text-[13px] font-extrabold text-on-surface mb-1">ทำไมต้องถามเรื่องนี้?</div>
              <div className="text-xs text-on-surf-var leading-relaxed">
                ข้อมูลนี้ใช้เป็นข้อมูลเปรียบเทียบ (baseline) เพื่อคำนวณว่าการทำ AWD ช่วยลดการปล่อยก๊าซ
                ได้เท่าไหร่ เทียบกับที่เกษตรกรเคยทำมาก่อนเข้าร่วมโครงการ
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">การจัดการน้ำระหว่างฤดูปลูก (แบบเดิม)</div>
            <ChipGrid cols={1}>
              {WATER_MGMT_OPTIONS.map((opt) => (
                <Chip
                  key={opt.key}
                  label={opt.label}
                  selected={state.baselineWaterMgmt === opt.key}
                  onClick={() => update('baselineWaterMgmt', opt.key)}
                />
              ))}
            </ChipGrid>
          </div>

          <div className="card">
            <div className="card-head">การจัดการน้ำก่อนฤดูปลูก (แบบเดิม)</div>
            <DropdownTrigger
              value={PRE_SEASON_KEY_TO_LABEL[state.baselinePreSeasonWater]}
              placeholder="เลือกรูปแบบ"
              onClick={() => setSheet('preSeasonWater')}
            />
          </div>

          <div className="card">
            <div className="card-head">วัสดุอินทรีย์ปรับปรุงดิน (แบบเดิม)</div>
            <DropdownTrigger
              value={ORGANIC_KEY_TO_LABEL[state.baselineOrganicMaterial]}
              placeholder="เลือกวัสดุ"
              onClick={() => setSheet('organicMaterial')}
            />
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-head">ปริมาณปุ๋ยที่เคยใช้ (แบบเดิม)</div>
            <div className="field">
              <label>ปุ๋ยเคมี (กก./ไร่)</label>
              <input
                className="input-base"
                type="number"
                inputMode="numeric"
                value={state.baselineFertilizerChemicalKgPerRai}
                onChange={(e) => update('baselineFertilizerChemicalKgPerRai', e.target.value)}
                placeholder="0"
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>ปุ๋ยอินทรีย์ (กก./ไร่)</label>
              <input
                className="input-base"
                type="number"
                inputMode="numeric"
                value={state.baselineFertilizerOrganicKgPerRai}
                onChange={(e) => update('baselineFertilizerOrganicKgPerRai', e.target.value)}
                placeholder="0"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button className="btn" onClick={() => navigate('/register/step-2')}>ถัดไป &nbsp;→</button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={
          sheet === 'preSeasonWater' ? PRE_SEASON_KEY_TO_LABEL[state.baselinePreSeasonWater]
          : sheet === 'organicMaterial' ? ORGANIC_KEY_TO_LABEL[state.baselineOrganicMaterial]
          : ''
        }
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
    </div>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 13: `App.jsx` — route guards + new route

**Files:**
- Modify: `frontend/src/App.jsx`

**Interfaces:**
- Consumes: `useAuth()` (Task 8), `ScreenBaseline` (Task 12)

- [ ] **Step 1: Replace the file**

```jsx
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { OnboardingProvider } from './state/OnboardingContext.jsx'
import { AuthProvider, useAuth } from './state/AuthContext.jsx'
import Toast, { useToast } from './components/ui/Toast.jsx'
import Login from './screens/Login.jsx'
import SelectPlot from './screens/SelectPlot.jsx'
import ScreenS1 from './screens/ScreenS1.jsx'
import ScreenBaseline from './screens/ScreenBaseline.jsx'
import ScreenS2 from './screens/ScreenS2.jsx'
import ScreenS3 from './screens/ScreenS3.jsx'
import ScreenS4 from './screens/ScreenS4.jsx'
import ScreenS5 from './screens/ScreenS5.jsx'
import ScreenS6 from './screens/ScreenS6.jsx'
import ScreenS7 from './screens/ScreenS7.jsx'
import ScreenS8 from './screens/ScreenS8.jsx'
import AdminDashboard from './screens/AdminDashboard.jsx'

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังตรวจสอบเซสชัน...</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (user.role === 'admin' && location.pathname !== '/admin') return <Navigate to="/admin" replace />
  return children
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังตรวจสอบเซสชัน...</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

function RootRedirect() {
  const { user, loading, plots } = useAuth()
  if (loading) return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังตรวจสอบเซสชัน...</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role === 'admin') return <Navigate to="/admin" replace />
  if (plots.length === 1) return <Navigate to={`/dashboard/${plots[0].id}`} replace />
  if (plots.length > 1) return <Navigate to="/select-plot" replace />
  return <Navigate to="/register/step-1" replace />
}

function AppInner() {
  const { toast, showToast, hideToast } = useToast()
  return (
    <div className="flex justify-center items-center min-h-screen bg-[#1c2b22] p-0 sm:p-4">
      <div className="phone-shell">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<RootRedirect />} />
          <Route path="/register/step-1" element={<ProtectedRoute><ScreenS1 showToast={showToast} /></ProtectedRoute>} />
          <Route path="/register/baseline" element={<ProtectedRoute><ScreenBaseline showToast={showToast} /></ProtectedRoute>} />
          <Route path="/register/step-2" element={<ProtectedRoute><ScreenS2 showToast={showToast} /></ProtectedRoute>} />
          <Route path="/register/step-3" element={<ProtectedRoute><ScreenS3 showToast={showToast} /></ProtectedRoute>} />
          <Route path="/register/step-4" element={<ProtectedRoute><ScreenS4 showToast={showToast} /></ProtectedRoute>} />
          <Route path="/register/step-5" element={<ProtectedRoute><ScreenS5 showToast={showToast} /></ProtectedRoute>} />
          <Route path="/select-plot" element={<ProtectedRoute><SelectPlot /></ProtectedRoute>} />
          <Route path="/dashboard/:plotId" element={<ProtectedRoute><ScreenS6 showToast={showToast} /></ProtectedRoute>} />
          <Route path="/milestones" element={<ProtectedRoute><ScreenS7 showToast={showToast} /></ProtectedRoute>} />
          <Route path="/my-plots" element={<ProtectedRoute><ScreenS8 showToast={showToast} /></ProtectedRoute>} />
          <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toast message={toast.message} show={toast.show} onDone={hideToast} />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <OnboardingProvider>
        <AppInner />
      </OnboardingProvider>
    </AuthProvider>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 14: `Login.jsx` — real auth

**Files:**
- Modify: `frontend/src/screens/Login.jsx`

**Interfaces:**
- Consumes: `useAuth()` (Task 8)

- [ ] **Step 1: Replace the file**

```jsx
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { GoogleLogin } from '@react-oauth/google'
import { useAuth } from '../state/AuthContext.jsx'

export default function Login() {
  const navigate = useNavigate()
  const { googleLogin, loginWithEmail, registerWithEmail } = useAuth()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('login')

  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regName, setRegName] = useState('')

  useEffect(() => {
    if (sessionStorage.getItem('agricarbon_expired') === '1') {
      setError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
      sessionStorage.removeItem('agricarbon_expired')
    }
  }, [])

  const handleGoogleCredential = async (credentialResponse) => {
    if (!credentialResponse?.credential) {
      setError('ไม่ได้รับ credential จาก Google กรุณาลองใหม่')
      return
    }
    setLoading(true)
    setError('')
    try {
      await googleLogin(credentialResponse.credential)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleEmailLogin = async (e) => {
    e.preventDefault()
    if (!loginEmail || !loginPassword) { setError('กรุณากรอกอีเมลและรหัสผ่าน'); return }
    setLoading(true)
    setError('')
    try {
      await loginWithEmail(loginEmail, loginPassword)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleEmailRegister = async (e) => {
    e.preventDefault()
    if (!regEmail || !regPassword) { setError('กรุณากรอกอีเมลและรหัสผ่าน'); return }
    if (regPassword.length < 6) { setError('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'); return }
    setLoading(true)
    setError('')
    try {
      await registerWithEmail({ email: regEmail, password: regPassword, name: regName || regEmail })
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="scroll-area">
        <div className="bg-gradient-to-br from-primary-cont to-primary px-6 pt-10 pb-12 relative overflow-hidden shrink-0">
          <div className="absolute right-[-30px] bottom-[-30px] w-[180px] h-[180px] rounded-full bg-white/[0.06]" />
          <div className="absolute right-5 top-[-20px] w-[100px] h-[100px] rounded-[50px] bg-sec-cont/15" />
          <div className="inline-flex items-center gap-1.5 bg-white/15 rounded-[20px] px-3 py-1 text-xs font-bold text-white/90 mb-3">
            Premium T-VER (T-VER-P-METH-13-08) Carbon Credit
          </div>
          <div className="text-[28px] font-extrabold text-white leading-tight mb-2">เข้าสู่ระบบ<br />AgriCarbon</div>
          <div className="text-sm text-white/80 leading-relaxed">ระบบบันทึกและรับรองคาร์บอนเครดิต<br />จากการทำนาเปียกสลับแห้ง (AWD)</div>
        </div>

        <div className="content">
          <div className="h-2" />
          {error && (
            <div className="bg-err-cont border-[1.5px] border-error rounded-2xl p-3.5 mb-3.5 text-sm font-bold text-error">{error}</div>
          )}

          <div className="card">
            <div className="sec-head" style={{ paddingTop: 0 }}>เข้าสู่ระบบด้วย Google</div>
            <div className="text-xs text-on-surf-var mb-4">ใช้บัญชี Google เพื่อเข้าสู่ระบบหรือลงทะเบียน</div>
            {loading ? (
              <button className="btn" disabled>กำลังเข้าสู่ระบบ...</button>
            ) : (
              <GoogleLogin
                onSuccess={handleGoogleCredential}
                onError={() => setError('เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่')}
                text="continue_with"
                shape="rectangular"
                width="320"
              />
            )}
          </div>

          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-surf-var" />
            <span className="text-xs text-on-surf-var font-bold">หรือ</span>
            <div className="flex-1 h-px bg-surf-var" />
          </div>

          <div className="card">
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => { setTab('login'); setError('') }}
                className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
                style={{ background: tab === 'login' ? '#0f5238' : 'transparent', color: tab === 'login' ? 'white' : '#0f5238', border: tab === 'login' ? 'none' : '2px solid #0f5238' }}
              >เข้าสู่ระบบ</button>
              <button
                onClick={() => { setTab('register'); setError('') }}
                className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
                style={{ background: tab === 'register' ? '#0f5238' : 'transparent', color: tab === 'register' ? 'white' : '#0f5238', border: tab === 'register' ? 'none' : '2px solid #0f5238' }}
              >สมัครสมาชิก</button>
            </div>

            {tab === 'login' && (
              <form onSubmit={handleEmailLogin}>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">อีเมล</label>
                  <input type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="กรอกอีเมล" className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} autoComplete="email" />
                </div>
                <div className="mb-4">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">รหัสผ่าน</label>
                  <input type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่าน" className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} autoComplete="current-password" />
                </div>
                <button type="submit" className="btn w-full" disabled={loading}>{loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ →'}</button>
              </form>
            )}

            {tab === 'register' && (
              <form onSubmit={handleEmailRegister}>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">อีเมล <span className="text-error">*</span></label>
                  <input type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} autoComplete="email" />
                </div>
                <div className="mb-3">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">รหัสผ่าน <span className="text-error">*</span></label>
                  <input type="password" value={regPassword} onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="อย่างน้อย 6 ตัวอักษร" className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} autoComplete="new-password" />
                </div>
                <div className="mb-4">
                  <label className="text-xs font-bold text-on-surf-var mb-1 block">ชื่อ-นามสกุล (ไม่บังคับ)</label>
                  <input type="text" value={regName} onChange={(e) => setRegName(e.target.value)}
                    className="w-full h-[48px] px-4 rounded-2xl border-[1.5px] border-surf-var bg-white text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                    disabled={loading} />
                </div>
                <button type="submit" className="btn w-full" disabled={loading}>{loading ? 'กำลังสมัครสมาชิก...' : 'สมัครสมาชิก →'}</button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 15: End-to-end login smoke test (mock server + frontend together)

**Files:** none (manual verification task)

- [ ] **Step 1: Start the mock server**

```bash
cd test/mock-server && node src/seed.js && npm run dev
```

- [ ] **Step 2: Start the frontend in a second terminal**

```bash
cd frontend && npm run dev
```

- [ ] **Step 3: Manual browser check**

Open `http://localhost:5173/login`. Register with a new email/password (e.g.
`test@example.com` / `password123`). Expect redirect to `/register/step-1` (no plots yet).
Refresh the page — expect to stay logged in (session cookie persists) instead of bouncing to
`/login`.

- [ ] **Step 4: Verify the seeded accounts also work**

Log out, log back in with `somchai@example.com` — Better Auth requires a password for
email/password sign-in, but the seed script (Task 2 Step 4) didn't set one, so this will fail
with "invalid credentials." That's expected — the seeded users exist only for GET-endpoint demo
data (devices/telemetry/admin lists); only accounts created through the register form can log in.
Note this in the seed script as a comment if not already clear.

---

### Task 16: `ScreenS1.jsx` — context-backed, real navigation target

**Files:**
- Modify: `frontend/src/screens/ScreenS1.jsx`

**Interfaces:**
- Consumes: `useOnboarding()` (Task 9), `useAuth()` (Task 8)

- [ ] **Step 1: Replace the file**

```jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

export default function ScreenS1({ showToast }) {
  const navigate = useNavigate()
  const { state, update } = useOnboarding()
  const { user } = useAuth()
  const [locEditOpen, setLocEditOpen] = useState(false)
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    const key = { province: 'province', amphoe: 'amphoe', tambon: 'tambon' }[sheet]
    if (key) {
      update(key, val)
      showToast(`เลือก ${val.split(' —')[0]}`)
    }
    setSheet(null)
  }

  const locName = `${state.amphoe}, ${state.province}`

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/login')} />
      <div className="scroll-area">
        <StepBar currentStep="farmer" />
        <div className="content">
          <div className="sec-head" style={{ paddingTop: '16px' }}>ข้อมูลส่วนตัว</div>
          <div className="card">
            <div className="field">
              <label>ชื่อ-นามสกุล</label>
              <input
                className="input-base"
                type="text"
                value={state.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder={user?.name || 'ระบุชื่อและนามสกุล'}
              />
            </div>
            {user?.email && (
              <div className="field">
                <label>อีเมล</label>
                <input className="input-base" type="email" value={user.email} readOnly style={{ background: '#f5f5f5', color: '#888' }} />
                <div className="field-hint">อีเมลจากบัญชีที่เข้าสู่ระบบ</div>
              </div>
            )}
          </div>

          <div className="sec-head">ที่อยู่แปลงนา</div>
          <div className="card">
            {!locEditOpen ? (
              <div className="flex flex-col">
                <div className="flex items-center gap-3">
                  <div className="loc-pin-icon">📍</div>
                  <div>
                    <div className="loc-name">{locName}</div>
                    <div className="loc-sensor-id"><span className="live-dot" /><span>ลาดกระบัง, กรุงเทพฯ</span></div>
                  </div>
                </div>
                <div className="loc-footer">
                  <span className="loc-footer-label">IoT sensor พร้อมในพื้นที่นำร่อง</span>
                  <button className="loc-edit-link" onClick={() => setLocEditOpen(true)}>แก้ไข?</button>
                </div>
              </div>
            ) : (
              <div className="block">
                <div className="loc-edit-header">แก้ไขที่อยู่ด้วยตนเอง</div>
                <div className="field"><label>จังหวัด</label><DropdownTrigger value={state.province} placeholder="เลือกจังหวัด" onClick={() => setSheet('province')} /></div>
                <div className="field"><label>อำเภอ</label><DropdownTrigger value={state.amphoe} placeholder="เลือกอำเภอ" onClick={() => setSheet('amphoe')} /></div>
                <div className="field"><label>ตำบล / หมู่บ้าน</label><DropdownTrigger value={state.tambon} placeholder="เลือกตำบล" onClick={() => setSheet('tambon')} /></div>
                <button className="loc-confirm-btn" onClick={() => setLocEditOpen(false)}>✓ ใช้ที่อยู่นี้</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button
          className="btn"
          onClick={() => {
            if (!state.name) { showToast('กรุณากรอกชื่อ-นามสกุล'); return }
            navigate('/register/baseline')
          }}
        >ถัดไป →</button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={sheet ? state[sheet] : ''}
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
    </div>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 17: `ScreenS2.jsx` and `ScreenS3.jsx` — use shared context, add current-season fertilizer field

**Files:**
- Modify: `frontend/src/screens/ScreenS2.jsx`
- Modify: `frontend/src/screens/ScreenS3.jsx`

**Interfaces:**
- Consumes: `useOnboarding()` (Task 9)
- Produces: `state.fertilizerChemicalKgPerRai` (new field on S3, current-season chemical
  fertilizer for `M_SN`)

- [ ] **Step 1: Replace `ScreenS2.jsx` — swap local `useState` for context**

```jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import Chip, { ChipGrid } from '../components/ui/Chip.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

export default function ScreenS2({ showToast }) {
  const navigate = useNavigate()
  const { state, update } = useOnboarding()
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    update('variety', val)
    showToast(`เลือก ${val.split(' —')[0]}`)
    setSheet(null)
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/register/baseline')} />
      <div className="scroll-area">
        <StepBar currentStep="plot" />
        <div className="content">
          <div className="sec-head" style={{ paddingTop: '16px' }}>ขนาดและสายพันธุ์</div>
          <div className="card">
            <div className="field">
              <label>พื้นที่นาทั้งหมด</label>
              <div className="relative">
                <input className="input-base" type="number" inputMode="numeric" value={state.area}
                  onChange={(e) => update('area', e.target.value)} placeholder="0" />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-on-surf-var">ไร่</span>
              </div>
            </div>
            <div className="field">
              <label>สายพันธุ์ข้าวที่ปลูก</label>
              <DropdownTrigger value={state.variety ? state.variety.split(' —')[0] : ''} placeholder="เลือกสายพันธุ์" onClick={() => setSheet('variety')} />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>วิธีปลูก</label>
              <ChipGrid cols={2}>
                <Chip label="ปักดำ" selected={state.plant === 'transplant'} onClick={() => update('plant', 'transplant')} />
                <Chip label="หว่านน้ำตม" selected={state.plant === 'direct'} onClick={() => update('plant', 'direct')} />
              </ChipGrid>
            </div>
          </div>

          <div className="sec-head">แหล่งน้ำ</div>
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>แหล่งน้ำหลักที่ใช้</label>
              <ChipGrid cols={3}>
                <Chip label="น้ำคลอง" sublabel="จากคลองชลประทาน" selected={state.water === 'irr'} onClick={() => update('water', 'irr')} />
                <Chip label="น้ำฝน" sublabel="รอฝนตามฤดูกาล" selected={state.water === 'rain'} onClick={() => update('water', 'rain')} />
                <Chip label="สูบน้ำเอง" sublabel="จากบ่อ/แม่น้ำ" selected={state.water === 'pump'} onClick={() => update('water', 'pump')} />
              </ChipGrid>
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button className="btn" onClick={() => navigate('/register/step-3')}>ถัดไป &nbsp;→</button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={state.variety}
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
    </div>
  )
}
```

- [ ] **Step 2: Verify build**

```bash
cd frontend && npm run build
```

- [ ] **Step 3: Replace `ScreenS3.jsx` — swap local `useState` for context, add chemical
  fertilizer field**

```jsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import DropdownTrigger from '../components/ui/DropdownTrigger.jsx'
import BottomSheet from '../components/ui/BottomSheet.jsx'
import Chip, { ChipGrid } from '../components/ui/Chip.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { SHEET_DATA } from '../data/sheetData.js'

const strawOptions = [
  { val: 'burn', label: 'เผาทิ้ง', badge: '⚠ ลดเครดิต', badgeType: 'bad' },
  { val: 'plow_under', label: 'ไถกลบ', badge: '✓ เครดิตสูง', badgeType: 'good' },
  { val: 'remove', label: 'เอาออกจากนา' },
  { val: 'soak_in_water', label: 'ปล่อยเน่าในน้ำ' },
]

export default function ScreenS3({ showToast }) {
  const navigate = useNavigate()
  const { state, update } = useOnboarding()
  const [sheet, setSheet] = useState(null)

  const handleSelect = (val) => {
    if (sheet === 'fertQty') update('fertQty', val)
    if (sheet === 'plantMonth') update('plantMonth', val)
    showToast(`เลือก ${val}`)
    setSheet(null)
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/register/step-2')} />
      <div className="scroll-area">
        <StepBar currentStep="prep" />
        <div className="content">
          <div className="tip" style={{ marginTop: '14px' }}>
            <div>
              <div className="text-[13px] font-extrabold text-on-surface mb-1">ข้อมูลก่อนลงเมล็ด — สำคัญมาก</div>
              <div className="text-xs text-on-surf-var leading-relaxed">ข้อมูลส่วนนี้ใช้คำนวณผลของฤดูปลูกนี้ (ไม่ใช่ baseline) ส่งผลโดยตรงต่อคาร์บอนเครดิตที่จะได้รับ</div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">ฟางจากรอบที่แล้วทำยังไง?</div>
            <ChipGrid cols={2}>
              {strawOptions.map((opt) => (
                <Chip key={opt.val} label={opt.label} selected={state.straw === opt.val && opt.val !== 'burn'}
                  bad={state.straw === opt.val && opt.val === 'burn'} badge={opt.badge} badgeType={opt.badgeType}
                  onClick={() => update('straw', opt.val)} />
              ))}
            </ChipGrid>
            {state.straw === 'burn' && (
              <div className="warn" style={{ marginTop: '12px', marginBottom: 0 }}>
                <div>
                  <div className="text-[13px] font-extrabold text-[#e65100]">การเผาฟางลดคาร์บอนเครดิตลง 20-30%</div>
                  <div className="text-xs text-on-surf-var leading-relaxed">ลองเปลี่ยนเป็นไถกลบ ท่านจะได้เครดิตเพิ่มขึ้นและดินดีขึ้นด้วย</div>
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">ใส่ปุ๋ยหมัก / ปุ๋ยคอกก่อนปลูกไหม?</div>
            <ChipGrid cols={2}>
              <Chip label="ไม่ใส่" selected={state.fert === 'no'} onClick={() => update('fert', 'no')} />
              <Chip label="ใส่" selected={state.fert === 'yes'} badge="✓ ดีต่อดิน" onClick={() => update('fert', 'yes')} />
            </ChipGrid>
            {state.fert === 'yes' && (
              <div style={{ marginTop: '12px' }}>
                <label className="block text-[13px] font-bold text-on-surface mb-[7px]">ปริมาณที่ใส่ (โดยประมาณ)</label>
                <DropdownTrigger value={state.fertQty} placeholder="เลือกปริมาณ" onClick={() => setSheet('fertQty')} />
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">ปุ๋ยเคมีไนโตรเจนที่ใช้ในฤดูนี้</div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>ปริมาณ (กก./ไร่)</label>
              <input className="input-base" type="number" inputMode="numeric"
                value={state.fertilizerChemicalKgPerRai}
                onChange={(e) => update('fertilizerChemicalKgPerRai', e.target.value)}
                placeholder="0" />
            </div>
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-head">วางแผนลงเมล็ดเดือนไหน?</div>
            <DropdownTrigger value={state.plantMonth} placeholder="เลือกเดือน" onClick={() => setSheet('plantMonth')} />
            <div className="field-hint" style={{ marginTop: '8px' }}>ใช้สำหรับวางแผนการแจ้งเตือนระยะการเติบโต</div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button className="btn" onClick={() => navigate('/register/step-4')}>ถัดไป &nbsp;→</button>
      </div>

      <BottomSheet
        open={!!sheet}
        title={sheet ? SHEET_DATA[sheet]?.title : ''}
        items={sheet ? SHEET_DATA[sheet]?.items : []}
        selectedValue={sheet === 'fertQty' ? state.fertQty : sheet === 'plantMonth' ? state.plantMonth : ''}
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
      />
    </div>
  )
}
```

- [ ] **Step 4: Verify**

```bash
cd frontend && npm run build
```

---

### Task 18: `ScreenS4.jsx` — real plot creation + credit estimate

**Files:**
- Modify: `frontend/src/screens/ScreenS4.jsx`

**Interfaces:**
- Consumes: `useOnboarding()` (Task 9), `createPlot`/`getCreditEstimate` (Task 7)

- [ ] **Step 1: Replace the file**

```jsx
import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import TopBar from '../components/ui/TopBar.jsx'
import StepBar from '../components/ui/StepBar.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { createPlot, getCreditEstimate } from '../api/client.js'

const strawLabels = { burn: 'เผาทิ้ง ⚠', plow_under: 'ไถกลบ ✓', remove: 'เอาออกจากนา', soak_in_water: 'ปล่อยเน่าในน้ำ' }
const waterLabels = { irr: 'ชลประทาน', rain: 'น้ำฝน', pump: 'สูบน้ำเอง' }
const plantLabels = { transplant: 'ปักดำ', direct: 'หว่านน้ำตม' }
const monthToNum = { 'มกราคม': 1, 'กุมภาพันธ์': 2, 'มีนาคม': 3, 'เมษายน': 4, 'พฤษภาคม': 5, 'มิถุนายน': 6, 'กรกฎาคม': 7, 'สิงหาคม': 8, 'กันยายน': 9, 'ตุลาคม': 10, 'พฤศจิกายน': 11, 'ธันวาคม': 12 }

export default function ScreenS4({ showToast }) {
  const navigate = useNavigate()
  const { state, plotId, setPlotId } = useOnboarding()
  const [estimate, setEstimate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const varietyShort = state.variety ? state.variety.split(' —')[0] : 'กข43'
  const strawClass = state.straw === 'burn' ? 'bad' : state.straw === 'plow_under' ? 'good' : ''

  const fetchEstimate = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      let id = plotId
      if (!id) {
        const plot = await createPlot({
          plotName: `แปลงนาของ${state.name}`,
          areaRai: parseFloat(state.area) || 15,
          riceVariety: varietyShort,
          plantingMethod: state.plant,
          waterSource: state.water,
          strawManagement: state.straw,
          fertilizerType: state.fert === 'yes' ? 'organic' : null,
          fertilizerAmountKgPerRai: parseFloat(state.fertilizerChemicalKgPerRai) || 0,
          seedMonth: monthToNum[state.plantMonth] || 5,
          seedYear: 2026,
          baselineWaterMgmt: state.baselineWaterMgmt,
          baselinePreSeasonWater: state.baselinePreSeasonWater,
          baselineOrganicMaterial: state.baselineOrganicMaterial,
          baselineFertilizer: {
            chemicalKgPerRai: parseFloat(state.baselineFertilizerChemicalKgPerRai) || 0,
            chemicalNPercent: 46,
            organicKgPerRai: parseFloat(state.baselineFertilizerOrganicKgPerRai) || 0,
            organicType: null,
          },
        })
        id = plot.id
        setPlotId(id)
      }
      const est = await getCreditEstimate(id)
      setEstimate(est)
    } catch (err) {
      setError(err.message || 'ไม่สามารถสร้างแปลงนาได้')
    } finally {
      setLoading(false)
    }
  }, [plotId, state, varietyShort, setPlotId])

  useEffect(() => { fetchEstimate() }, [fetchEstimate])

  if (error) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <TopBar onBack={() => navigate('/register/step-3')} />
        <ErrorState message={error} onRetry={fetchEstimate} />
      </div>
    )
  }

  const e = estimate || { estimatedTco2ePerSeason: 0, carbonCreditsPerSeason: 0, areaRai: parseFloat(state.area) || 15 }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <TopBar onBack={() => navigate('/register/step-3')} />
      <div className="scroll-area">
        <StepBar currentStep="confirm" />
        <div className="content">
          <div className="sec-head" style={{ paddingTop: '16px' }}>ตรวจสอบข้อมูล</div>

          <div className="card">
            <div className="card-head">ข้อมูลเกษตรกร</div>
            <div className="summary-row"><span className="sum-label">ชื่อ</span><span className="sum-value">{state.name}</span></div>
            <div className="summary-row"><span className="sum-label">พื้นที่</span><span className="sum-value">{state.amphoe}, {state.province}</span></div>
          </div>

          <div className="card">
            <div className="card-head">ข้อมูลแปลงนา</div>
            <div className="summary-row"><span className="sum-label">พื้นที่</span><span className="sum-value">{state.area} ไร่</span></div>
            <div className="summary-row"><span className="sum-label">สายพันธุ์</span><span className="sum-value">{varietyShort}</span></div>
            <div className="summary-row"><span className="sum-label">แหล่งน้ำ</span><span className="sum-value">{waterLabels[state.water]}</span></div>
            <div className="summary-row"><span className="sum-label">วิธีปลูก</span><span className="sum-value">{plantLabels[state.plant]}</span></div>
          </div>

          <div className="card">
            <div className="card-head">ข้อมูลเตรียมนา</div>
            <div className="summary-row"><span className="sum-label">การจัดการฟาง</span><span className={`sum-value ${strawClass}`}>{strawLabels[state.straw]}</span></div>
            <div className="summary-row" style={{ borderBottom: 'none' }}><span className="sum-label">เดือนลงเมล็ด</span><span className="sum-value">{state.plantMonth}</span></div>
          </div>

          <div className="credit-card">
            <div className="credit-label">คาร์บอนเครดิตที่คาดการณ์ (ต่อฤดูกาล)</div>
            {loading ? (
              <div className="credit-value text-[18px]">กำลังคำนวณ...</div>
            ) : (
              <>
                <div className="credit-value">~{e.estimatedTco2ePerSeason} <span className="text-[18px] font-semibold">tCO₂e</span></div>
                <div className="credit-sub">จากพื้นที่ {e.areaRai} ไร่ • เครดิต ~{e.carbonCreditsPerSeason} tCO₂e</div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="bottom-bar" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button className="btn" onClick={() => navigate('/register/step-5')} disabled={loading}>{loading ? 'กำลังเชื่อมต่อ...' : 'ยืนยันและเริ่มฤดูกาล'}</button>
        <button className="btn btn-outline" onClick={() => navigate('/register/step-3')}>← แก้ไขข้อมูล</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 19: `ScreenS5.jsx` — real device list + confirm

**Files:**
- Modify: `frontend/src/screens/ScreenS5.jsx`

**Interfaces:**
- Consumes: `useOnboarding()` (Task 9), `getDevices`/`confirmPlot`/`getCreditEstimate` (Task 7)

- [ ] **Step 1: Replace the file**

```jsx
import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useOnboarding } from '../state/OnboardingContext.jsx'
import { getDevices, confirmPlot, getCreditEstimate } from '../api/client.js'
import ErrorState from '../components/ui/ErrorState.jsx'

export default function ScreenS5({ showToast }) {
  const navigate = useNavigate()
  const { state, plotId, reset } = useOnboarding()
  const [confirming, setConfirming] = useState(true)
  const [confirmed, setConfirmed] = useState(false)
  const [creditValue, setCreditValue] = useState(0)
  const [plotCode, setPlotCode] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const doConfirm = useCallback(async () => {
    setConfirming(true)
    setErrorMsg('')
    try {
      if (!plotId) throw new Error('ไม่พบแปลงนา กรุณาย้อนกลับไปกรอกข้อมูลใหม่')

      const devices = await getDevices()
      if (devices.length === 0) throw new Error('ไม่มีอุปกรณ์ให้ผูกในระบบ')
      const deviceId = devices[0].id

      const result = await confirmPlot(plotId, { deviceId, seasonName: `นาปี 2569 - ${state.name}` })
      setPlotCode(`AGC-${String(plotId).slice(-4)}`)

      const estimate = await getCreditEstimate(plotId)
      setCreditValue(estimate.estimatedTco2ePerSeason)
      void result
    } catch (e) {
      setErrorMsg(e.message)
    } finally {
      setConfirming(false)
      setConfirmed(true)
    }
  }, [plotId, state.name])

  useEffect(() => { doConfirm() }, [doConfirm])

  if (errorMsg && !confirming) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <div className="scroll-area">
          <ErrorState message={`ยืนยันแปลงนาไม่สำเร็จ: ${errorMsg}`} onRetry={doConfirm} />
        </div>
      </div>
    )
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="scroll-area">
        <div className="flex flex-col items-center justify-center px-7 pt-10 pb-6 flex-1 text-center">
          {confirming ? (
            <>
              <div className="text-5xl mb-5 animate-pop-in">⏳</div>
              <div className="text-2xl font-extrabold text-primary mb-2">กำลังยืนยัน...</div>
              <div className="text-[15px] text-on-surf-var leading-relaxed">กำลังเชื่อมต่อกับระบบ IoT sensor<br /><strong className="text-primary">กรุณารอสักครู่</strong></div>
            </>
          ) : (
            <>
              <div className="text-5xl mb-5 animate-pop-in">✅</div>
              <div className="text-2xl font-extrabold text-primary mb-2">ลงทะเบียนสำเร็จ!</div>
              <div className="text-[15px] text-on-surf-var leading-relaxed">IoT sensor กำลังทำงานในแปลงนา<br /><strong className="text-primary">ไม่ต้องทำอะไรเพิ่ม</strong></div>
            </>
          )}

          <div className="rounded-2xl p-5 mt-6 w-full text-left" style={{ background: 'linear-gradient(135deg, #ffb702, #ffe066)', boxShadow: '0 4px 20px rgba(255,183,2,.3)' }}>
            <div className="text-xs font-bold text-on-sec-cont">เป้าหมายคาร์บอนเครดิต</div>
            <div className="text-[38px] font-extrabold text-on-sec-cont leading-[1.1]">~{creditValue} <span className="text-[18px]">tCO₂e</span></div>
            <div className="text-xs text-on-sec-cont opacity-85 mt-1">รหัสแปลง: {plotCode} • {state.amphoe} {state.province}</div>
          </div>
        </div>
      </div>

      <div className="bottom-bar">
        <button
          className="btn"
          onClick={() => {
            const id = plotId
            reset()
            navigate(`/dashboard/${id}`)
          }}
        >ดูแผงควบคุม &nbsp;→</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 20: `ScreenS6.jsx` — real dashboard polling

**Files:**
- Modify: `frontend/src/screens/ScreenS6.jsx`

**Interfaces:**
- Consumes: `getDashboard`/`getAwdCycles` (Task 7), `useAuth()` (Task 8)
- Keeps all existing presentational sub-components (`CreditCard`, `AwdCard`, `SensorGrid`,
  `ChartSection`, `AwdCycleHistory`, `AlertsList`) exactly as-is — only the data-fetching top of
  the file changes

- [ ] **Step 1: Replace the top portion of the file (everything above `function CreditCard`)**

Keep every function from `function CreditCard({ credit, area })` onward **unchanged** — replace
only the `export default function ScreenS6` block above it:

```jsx
import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import BottomNav from '../components/ui/BottomNav.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { getDashboard, getAwdCycles } from '../api/client.js'
import ErrorState from '../components/ui/ErrorState.jsx'

const DEFAULT_THRESHOLDS = { flood_max: 5, soil_surface: 0, awd_target: -15, critical_dry: -20 }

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
  }, [plotId])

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
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลดข้อมูล...</div>
      </div>
    )
  }
  if (error) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <ErrorState message={error} onRetry={() => { setError(null); setLoading(true) }} />
      </div>
    )
  }

  const d = dash
  const thresholds = d.awd?.thresholdsCm
    ? { flood_max: d.awd.thresholdsCm.floodMax, soil_surface: d.awd.thresholdsCm.soilSurface, awd_target: d.awd.thresholdsCm.awdTarget, critical_dry: d.awd.thresholdsCm.criticalDry }
    : DEFAULT_THRESHOLDS

  const statusColorMap = { green: '#1a7a45', yellow: '#f59e0b', orange: '#e65100', red: '#c0392b', gray: '#707973' }
  const statusColor = statusColorMap[d.awd.statusColor] || '#707973'
  const statusBg = { green: '#e2f5eb', yellow: '#fff3cd', orange: '#fff3e0', red: '#ffebee', gray: '#f0f0f0' }[d.awd.statusColor] || '#f0f0f0'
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
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-[19px] font-extrabold text-primary">AgriCarbon</div>
        <div className="flex items-center gap-1.5 bg-primary-light rounded-[20px] px-3 py-1"><span className="live-dot" /><span className="text-xs font-extrabold text-primary">LIVE</span></div>
        <div className="text-[11px] text-on-surf-var font-semibold">AGC-{String(d.plotId).slice(-4)}</div>
      </div>

      <div className="scroll-area">
        <div className="px-3.5 pb-4">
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
          <CreditCard credit={d.totalCreditTco2e} area={d.areaRai} />
          <div className="text-xs font-extrabold text-primary tracking-[0.06em] my-1.5">SENSOR</div>
          <AwdCard awd={awdForCard} thresholds={thresholds} statusColor={statusColor} statusBg={statusBg} statusBorder={statusBorder} />
          <SensorGrid gas={gasForGrid} soil={soilForGrid} />
          {gasChart.length > 0 && <ChartSection title="CH₄ — 7 วันที่ผ่านมา" data={gasChart} maxV={Math.max(...gasChart.map((p) => p.value), 1)} color="#2d6a4f" />}
          {waterChart.length > 0 && (
            <ChartSection title="ระดับน้ำ — 7 วันที่ผ่านมา" data={waterChart} maxV={Math.max(...waterChart.map((p) => Math.abs(p.value)), 1)} color="#0ea5e9" showThresholdLines thresholds={thresholds} />
          )}
          <AwdCycleHistory cycles={cyclesForHistory} />
          {d.alerts?.length > 0 && <AlertsList alerts={d.alerts.map((a) => ({ id: a.id, severity: a.severity, message: a.message, created_at: a.createdAt }))} />}
          {lastRefresh && (
            <div className="flex items-center justify-center gap-2 mt-2">
              <span className="text-[10px] text-on-surf-var opacity-50">อัปเดตล่าสุด: {lastRefresh.toLocaleTimeString('th')}</span>
              <button onClick={handleManualRefresh} disabled={refreshing} className="text-[10px] font-bold text-primary px-2 py-1 rounded-lg bg-primary-light disabled:opacity-50">{refreshing ? '...' : '↻ รีเฟรช'}</button>
            </div>
          )}
        </div>
      </div>

      <BottomNav active="dashboard" />
    </div>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 21: `ScreenS7.jsx` — real milestones

**Files:**
- Modify: `frontend/src/screens/ScreenS7.jsx`

**Interfaces:**
- Consumes: `getDashboard`, `getMilestones`, `recordMilestone` (Task 7), `useAuth()` (Task 8)

- [ ] **Step 1: Replace the top of the file (data layer) — keep the JSX render tree unchanged**

```jsx
import { useState, useEffect } from 'react'
import BottomNav from '../components/ui/BottomNav.jsx'
import { useAuth } from '../state/AuthContext.jsx'
import { getDashboard, getMilestones, recordMilestone } from '../api/client.js'
import ErrorState from '../components/ui/ErrorState.jsx'

export default function ScreenS7({ showToast }) {
  const { currentPlotId, plots: authPlots } = useAuth()
  const [seasonId, setSeasonId] = useState(null)
  const [milestones, setMilestones] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  const milestoneDefs = [
    { type: 'seedling', label: 'ระยะกล้า', description: 'เริ่มงอก 7-10 วันหลังหว่าน', advice: 'รักษาระดับน้ำ 3-5 ซม.' },
    { type: 'tillering', label: 'ระยะแตกกอ', description: '20-30 วันหลังหว่าน', advice: 'เริ่ม AWD — ปล่อยแห้ง 1-2 ครั้ง' },
    { type: 'booting', label: 'ระยะตั้งท้อง', description: '45-55 วันหลังหว่าน', advice: 'ห้ามปล่อยแห้ง — ต้องมีน้ำ 3-5 ซม.' },
    { type: 'heading', label: 'ระยะออกรวง', description: '60-70 วันหลังหว่าน', advice: 'ห้ามปล่อยแห้ง — ต้องมีน้ำ 3-5 ซม.' },
    { type: 'harvest', label: 'ระยะเก็บเกี่ยว', description: '105-120 วันหลังหว่าน', advice: 'ระบายน้ำออก 2 สัปดาห์ก่อนเกี่ยว' },
  ]

  useEffect(() => {
    async function fetchData() {
      setLoading(true)
      setError(null)
      try {
        const pid = currentPlotId || authPlots?.[0]?.id
        if (!pid) { setError('ไม่พบแปลงนา กรุณาเลือกแปลงนาก่อน'); setLoading(false); return }

        let sid = seasonId
        if (!sid) {
          const dash = await getDashboard(pid).catch(() => null)
          if (dash?.seasonId) { sid = dash.seasonId; setSeasonId(sid) }
        }
        if (sid) setMilestones(await getMilestones(sid).catch(() => []))
      } catch (e) {
        setError(e.message)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
    const interval = setInterval(fetchData, 5000)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
```

- [ ] **Step 2: Keep the entire JSX return block from the pre-existing file unchanged**, with two
  small substitutions in the "Done milestones" map (`m.milestone_type` → `m.milestoneType`,
  `m.recorded_date` → `m.recordedDate`) to match the camelCase response shape.

- [ ] **Step 3: Verify**

```bash
cd frontend && npm run build
```

---

### Task 22: `ScreenS8.jsx` and `SelectPlot.jsx` — real plots list

**Files:**
- Modify: `frontend/src/screens/ScreenS8.jsx`
- Modify: `frontend/src/screens/SelectPlot.jsx`

**Interfaces:**
- Consumes: `useAuth()` (Task 8)

- [ ] **Step 1: Replace the data layer of `ScreenS8.jsx`** (keep `ProfileCard`, `InfoTile`,
  `StandardsCard` sub-components unchanged) — the component reads exclusively from
  `AuthContext.plots` (already fetched by `refreshPlots()` in Task 8), no direct fetch call
  needed here:

```jsx
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomNav from '../components/ui/BottomNav.jsx'
import { useAuth } from '../state/AuthContext.jsx'

const waterLabels = { irr: 'น้ำคลอง', rain: 'น้ำฝน', pump: 'สูบน้ำเอง' }
const plantLabels = { transplant: 'ปักดำ', direct: 'หว่านน้ำตม' }

export default function ScreenS8({ showToast }) {
  const navigate = useNavigate()
  const { plots, user, currentPlotId, logout, refreshPlots } = useAuth()
  const [selectedPlot, setSelectedPlot] = useState(null)

  useEffect(() => {
    if (plots.length > 0) setSelectedPlot(plots.find((p) => p.id === currentPlotId) || plots[0])
  }, [plots, currentPlotId])

  useEffect(() => { refreshPlots() }, [refreshPlots])

  if (!selectedPlot) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลดข้อมูล...</div>
        <BottomNav active="my-plots" />
      </div>
    )
  }

  const plot = selectedPlot
  const farmerName = user?.name || ''

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-[19px] font-extrabold text-primary">AgriCarbon</div>
        <div className="text-xs font-bold text-on-surf-var">AGC-{String(plot.id).slice(-4)}</div>
      </div>

      <div className="scroll-area">
        <div className="p-4 pb-4">
          <ProfileCard name={farmerName} plotId={plot.id} />

          {plots.length > 1 && (
            <div className="flex gap-2 mb-3.5 overflow-x-auto">
              {plots.map((p) => (
                <button key={p.id} onClick={() => setSelectedPlot(p)}
                  className="shrink-0 px-4 py-2 rounded-2xl text-sm font-bold cursor-pointer"
                  style={{ background: selectedPlot?.id === p.id ? '#0f5238' : '#e2f5eb', color: selectedPlot?.id === p.id ? 'white' : '#0f5238', border: selectedPlot?.id === p.id ? 'none' : '1px solid #0f5238' }}>
                  {p.plotName}
                </button>
              ))}
            </div>
          )}

          <div className="bg-white rounded-[20px] p-4 mb-3.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
            <div className="grid grid-cols-2 gap-3">
              <InfoTile value={plot.areaRai} label="ไร่" />
              <InfoTile value={plot.riceVariety} label="สายพันธุ์" />
            </div>
          </div>

          <StandardsCard plot={{
            device_id: plot.deviceId, area_rai: plot.areaRai, rice_variety: plot.riceVariety, status: plot.status,
          }} />

          <button onClick={() => navigate('/register/step-1')} className="w-full h-[52px] rounded-[26px] bg-white text-primary text-[15px] font-extrabold cursor-pointer mb-3" style={{ border: '2.5px solid #0f5238' }}>แก้ไขข้อมูล</button>
          <button onClick={async () => { await logout(); navigate('/login', { replace: true }) }} className="w-full h-[52px] rounded-[26px] bg-err-cont text-error text-[15px] font-extrabold cursor-pointer" style={{ border: '2.5px solid #e65100' }}>ออกจากระบบ</button>
        </div>
      </div>

      <BottomNav active="my-plots" />
    </div>
  )
}

function ProfileCard({ name, plotId }) {
  return (
    <div className="rounded-3xl p-6 mb-3.5 text-center" style={{ background: 'linear-gradient(135deg, #1a6b47, #0f5238)' }}>
      <div className="text-xl font-extrabold text-white">{name}</div>
      <div className="inline-block bg-white/15 rounded-[20px] px-3.5 py-1 text-xs font-extrabold text-white/90 mt-2">AGC-{String(plotId).slice(-4)}</div>
    </div>
  )
}

function InfoTile({ value, label }) {
  return (
    <div className="bg-primary-light rounded-2xl p-3.5 text-center">
      <div className="font-extrabold text-primary text-[28px]">{value}</div>
      <div className="text-[11px] font-bold text-on-surf-var mt-0.5">{label}</div>
    </div>
  )
}

function StandardsCard({ plot }) {
  return (
    <div className="bg-white rounded-[20px] p-4 mb-3.5" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="flex items-center gap-3.5 py-2 border-b border-surf-var">
        <div><div className="text-sm font-extrabold text-on-surface">Premium T-VER (T-VER-P-METH-13-08)</div><div className="text-[11px] text-on-surf-var">มาตรฐานคาร์บอนเครดิตไทย</div></div>
        <div className="ml-auto bg-suc-cont rounded-xl px-2.5 py-1 text-[11px] font-extrabold text-success">ใช้งานอยู่</div>
      </div>
      <div className="flex items-center gap-3.5 py-2 border-b border-surf-var">
        <div><div className="text-sm font-extrabold text-on-surface">IoT Sensor</div><div className="text-[11px] text-on-surf-var">CH₄ + CO₂ แบบ real-time</div></div>
        <div className="ml-auto flex items-center gap-1"><span className="live-dot" /><span className="text-[11px] font-extrabold text-success">{plot.device_id || 'ยังไม่ผูก'}</span></div>
      </div>
      <div className="flex items-center gap-3.5 py-2">
        <div><div className="text-sm font-extrabold text-on-surface">พื้นที่</div><div className="text-[11px] text-on-surf-var">{plot.area_rai} ไร่ • {plot.rice_variety}</div></div>
        <div className="ml-auto"><span className={`text-[11px] font-extrabold ${plot.status === 'active' ? 'text-success' : 'text-on-surf-var'}`}>{plot.status === 'active' ? '● กำลังดำเนินการ' : plot.status}</span></div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Replace `SelectPlot.jsx`**

```jsx
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'
import ErrorState from '../components/ui/ErrorState.jsx'

export default function SelectPlot() {
  const navigate = useNavigate()
  const { plots, loading, setCurrentPlotId, refreshPlots } = useAuth()

  const handleSelect = (plotId) => {
    setCurrentPlotId(plotId)
    navigate(`/dashboard/${plotId}`)
  }

  if (loading) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <div className="flex items-center justify-center h-40 text-on-surf-var text-sm">กำลังโหลด...</div>
      </div>
    )
  }

  if (!plots || plots.length === 0) {
    return (
      <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
        <ErrorState message="ไม่พบแปลงนาของท่าน" onRetry={refreshPlots} />
      </div>
    )
  }

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-[19px] font-extrabold text-primary">AgriCarbon</div>
        <div className="text-xs font-bold text-on-surf-var">เลือกแปลงนา</div>
      </div>
      <div className="scroll-area">
        <div className="p-4">
          <div className="text-base font-extrabold text-on-surface mb-1">เลือกแปลงนาของท่าน</div>
          <div className="text-xs text-on-surf-var mb-4">ท่านมี {plots.length} แปลงนา กรุณาเลือกแปลงที่ต้องการดู</div>
          {plots.map((plot) => (
            <button key={plot.id} onClick={() => handleSelect(plot.id)}
              className="w-full bg-white rounded-[20px] p-4 mb-3 flex items-center gap-3.5 cursor-pointer text-left transition-all active:scale-[0.98]"
              style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
              <div className="w-[52px] h-[52px] rounded-[26px] bg-primary-light flex items-center justify-center text-[22px] shrink-0">🌾</div>
              <div className="flex-1">
                <div className="text-base font-extrabold text-on-surface">{plot.plotName}</div>
                <div className="text-xs text-on-surf-var mt-0.5">{plot.areaRai} ไร่ • {plot.riceVariety}</div>
              </div>
              <div className="text-xl text-on-surf-var">→</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Verify**

```bash
cd frontend && npm run build
```

---

### Task 23: `AdminDashboard.jsx` — real admin endpoints

**Files:**
- Modify: `frontend/src/screens/AdminDashboard.jsx`

**Interfaces:**
- Consumes: `adminListFarmers`, `adminListDevices`, `adminListTelemetry` (Task 7), `useAuth()`
  (Task 8)

- [ ] **Step 1: Replace the file** (Overview tab now derives its counts from the two lists it
  already fetches — farmers and devices — instead of a dedicated stats endpoint, per the Admin
  scope decision in `docs/CREDIT_API_CONTRACT.md` §3):

```jsx
import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext.jsx'
import { adminListFarmers, adminListDevices, adminListTelemetry } from '../api/client.js'

export default function AdminDashboard() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const [tab, setTab] = useState('overview')
  const [farmers, setFarmers] = useState([])
  const [devices, setDevices] = useState([])
  const [telemetry, setTelemetry] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchFarmers = useCallback(async () => {
    try { setFarmers(await adminListFarmers()) } catch (err) { setError(err.message) }
  }, [])
  const fetchDevices = useCallback(async () => {
    try { setDevices(await adminListDevices()) } catch (err) { setError(err.message) }
  }, [])
  const fetchTelemetry = useCallback(async () => {
    try { setTelemetry(await adminListTelemetry(0, 50)) } catch (err) { setError(err.message) }
  }, [])

  useEffect(() => {
    async function init() {
      setLoading(true)
      await Promise.all([fetchFarmers(), fetchDevices()])
      setLoading(false)
    }
    init()
  }, [fetchFarmers, fetchDevices])

  useEffect(() => { if (tab === 'telemetry') fetchTelemetry() }, [tab, fetchTelemetry])

  const handleLogout = async () => { await logout(); navigate('/login', { replace: true }) }

  if (loading) return <div className="flex items-center justify-center h-full text-on-surf-var text-sm">กำลังโหลด...</div>

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-surface">
      <div className="flex items-center justify-between px-4 bg-white border-b-[1.5px] border-surf-var shrink-0 z-50" style={{ height: 'calc(56px + env(safe-area-inset-top))', paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="text-[19px] font-extrabold text-primary">Admin Dashboard</div>
        <button onClick={handleLogout} className="text-xs font-bold text-error px-3 py-1.5 rounded-xl bg-err-cont">ออกจากระบบ</button>
      </div>

      <div className="scroll-area">
        {error && (
          <div className="bg-err-cont border-[1.5px] border-error rounded-2xl p-3.5 m-3.5 text-sm font-bold text-error">
            {error}<button onClick={() => setError('')} className="ml-2 underline">ปิด</button>
          </div>
        )}

        <div className="flex gap-2 p-3.5 pb-0">
          {[{ key: 'overview', label: 'ภาพรวม' }, { key: 'farmers', label: 'ผู้ใช้' }, { key: 'telemetry', label: 'ข้อมูล Sensor' }].map((t) => (
            <button key={t.key} onClick={() => { setTab(t.key); setError('') }}
              className="flex-1 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer transition-colors"
              style={{ background: tab === t.key ? '#0f5238' : 'transparent', color: tab === t.key ? 'white' : '#0f5238', border: tab === t.key ? 'none' : '2px solid #0f5238' }}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-3.5">
          {tab === 'overview' && (
            <div>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <StatCard label="เกษตรกรทั้งหมด" value={farmers.length} color="#0f5238" />
                <StatCard label="อุปกรณ์ IoT" value={devices.length} color="#0ea5e9" />
              </div>
              <div className="bg-white rounded-[20px] p-4" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
                <div className="text-sm font-extrabold text-on-surface mb-2">ข้อมูล Admin</div>
                <div className="text-xs text-on-surf-var"><div>ชื่อ: {user?.name}</div><div>อีเมล: {user?.email}</div></div>
              </div>
            </div>
          )}

          {tab === 'farmers' && (
            <div>
              <div className="text-xs font-bold text-on-surf-var mb-2">ทั้งหมด {farmers.length} เกษตรกร</div>
              {farmers.length === 0 ? (
                <div className="text-center text-on-surf-var text-sm py-8">ไม่มีเกษตรกร</div>
              ) : (
                <div className="space-y-2">
                  {farmers.map((f) => (
                    <div key={f.id} className="bg-white rounded-[16px] p-3.5 flex items-center gap-3" style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                      <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center text-primary font-extrabold text-sm shrink-0">{f.name?.[0] || '?'}</div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-on-surface truncate">{f.name}</div>
                        <div className="text-[11px] text-on-surf-var truncate">{f.email}</div>
                        <div className="text-[10px] text-on-surf-var">สมัคร: {new Date(f.createdAt).toLocaleDateString('th')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'telemetry' && (
            <div>
              <div className="text-xs font-bold text-on-surf-var mb-2">ข้อมูล sensor ล่าสุด ({telemetry.length} รายการ)</div>
              <div className="space-y-1">
                {telemetry.map((t) => (
                  <div key={t.id} className="flex items-center gap-2 bg-white rounded-lg px-2.5 py-1.5" style={{ boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] text-on-surf-var">{new Date(t.createdAt).toLocaleString('th')}</div>
                      <div className="flex gap-2 text-[10px] text-on-surf-var">
                        {t.carbonDioxideLevel != null && <span>CO₂: {t.carbonDioxideLevel.toFixed(0)}</span>}
                        {t.methaneLevel != null && <span>CH₄: {t.methaneLevel.toFixed(1)}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({ label, value, color }) {
  return (
    <div className="bg-white rounded-[20px] p-4" style={{ boxShadow: '0 2px 12px rgba(0,0,0,.06)' }}>
      <div className="text-[28px] font-extrabold leading-none" style={{ color }}>{value}</div>
      <div className="text-[11px] font-bold text-on-surf-var mt-1">{label}</div>
    </div>
  )
}
```

- [ ] **Step 2: Verify**

```bash
cd frontend && npm run build
```

---

### Task 24: Full end-to-end walkthrough

**Files:** none (manual verification)

- [ ] **Step 1: Start both servers**

```bash
cd test/mock-server && node src/seed.js && npm run dev
```
(second terminal)
```bash
cd frontend && npm run dev
```

- [ ] **Step 2: Walk the full flow in the browser**

1. Register a new account at `/login`
2. S1: enter name → Next → lands on `/register/baseline`
3. Baseline screen: pick water mgmt chip, pre-season dropdown, organic material dropdown, enter
   fertilizer numbers → Next → `/register/step-2`
4. S2: enter area/variety/planting method/water source → Next
5. S3: pick straw mgmt, enter current-season fertilizer kg/rai, pick month → Next
6. S4: confirm the plot is actually created against the mock server (network tab shows
   `POST /v1/user/plots` → 201, then `GET .../credit-estimate` → 200 with non-zero numbers)
7. S5: confirms, binds the seeded device, shows a credit number
8. S6 dashboard: loads real data from the seeded telemetry, refreshes every 5s
9. S7: record a milestone, confirm it appears in the list and persists after refresh
10. S8: shows the created plot with real values
11. Log out, log back in as `admin@example.com` — **expected to fail** since that seeded user has
    no password; note this is the same limitation as Task 15 Step 4. If admin testing is needed,
    register a normal account, then manually run in the mock server's Prisma Studio
    (`npx prisma studio` from `test/mock-server/`) to set that user's `role` to `admin`, then log
    in with it.

- [ ] **Step 3: Confirm no console errors**

Open browser dev tools console throughout the walkthrough — expect no uncaught exceptions.

---

## Self-Review Notes

- **Spec coverage:** Every endpoint in `CREDIT_API_CONTRACT.md` has a corresponding mock-server
  task (1–5) and frontend consumer (7, 16–23). The baseline-history screen and fertilizer
  questionnaire from the design doc §7 are covered by Tasks 10–12. Admin's reduced scope (§3 of
  the contract) is reflected in Task 23 — no plot/season stats shown.
- **Placeholder scan:** No TBD/TODO markers; every step has literal code or an exact manual
  check.
- **Type consistency:** `credit-estimate` response field names (`estimatedTco2ePerSeason`,
  `carbonCreditsPerSeason`, `details.sfw/sfp/sfo`) match between the mock server (Task 3) and the
  frontend consumer (Task 18). Dashboard field names (`totalCreditTco2e`, `awd.statusColor`,
  etc.) match between Task 4 and Task 20.
- **Known limitation carried forward, not hidden:** seeded demo users (`somchai@example.com`,
  `admin@example.com`) have no password and cannot log in directly — only accounts created
  through the register form work end-to-end. Documented in Tasks 15 and 24 rather than treated as
  a bug.
