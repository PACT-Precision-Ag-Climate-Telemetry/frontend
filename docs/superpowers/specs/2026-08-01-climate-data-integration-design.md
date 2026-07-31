# Climate Data Integration — Design

**Goal:** Fulfill TOR 5.1.4-1/2/3 by linking external rainfall/temperature data with the existing
water-level and soil-moisture telemetry on the farmer dashboard (`ScreenS6.jsx`), and surfacing a
rule-based trend/impact narrative — without touching the official credit calculation.

**Architecture:** `test/mock-server` gains a small Open-Meteo integration (fetch + 6h in-memory
cache + rule-based insight logic) that adds one new `climate` field to the existing
`GET /v1/plots/:plotId/dashboard` response. The frontend renders it as (a) paired rain bars on the
existing 7-day water-level chart and (b) a new insight card. Full backend contract and exact rule
logic already written up for handoff at `docs/update_open_meteo.md` — this spec covers how it plugs
into *this* repo's mock-server and frontend.

**Tech stack:** Node's built-in `fetch` (no new dependency), existing Express/Prisma mock-server,
existing React/Tailwind dashboard components.

## Global Constraints

- Climate data is supplementary analysis only — must ship with `isSupplementaryOnly: true` and a
  disclaimer, and must never feed `totalCreditTco2e` or any other credit-calculation input. Same rule
  CLAUDE.md already states for `ch4_ppm`/`co2_ppm`.
- No hardcoded thresholds in frontend code — `climate.insight.trend`/`impact` classification happens
  entirely server-side; the frontend only renders the strings/enums it's given.
- Trend/impact template strings are copied **verbatim** from `docs/update_open_meteo.md` §5 — do not
  rephrase them during implementation.
- 7-day window, historical only — no forecast-looking text (`forecast_days=0` on the Open-Meteo call).

---

## Backend: `test/mock-server`

### New file: `src/weatherClient.js`

Single exported function `getDailyWeather({ latitude, longitude })` → `Promise<{ time: string[],
precipitationSum: (number|null)[], temperatureMean: (number|null)[] } | null>`.

- Calls Open-Meteo per the URL in `update_open_meteo.md` §2 (`past_days=7&forecast_days=0`).
- Wraps the fetch in `AbortController` with a 5s timeout.
- Cache key `` `${lat.toFixed(2)},${lon.toFixed(2)}:${todayDateStr}` ``, in-memory `Map`, 6h TTL
  (module-level `Map`, same lifetime as the process — matches this server's existing "simple, no
  external cache store" style).
- Returns `null` on any failure (timeout, non-200, network error) after logging a warning — never
  throws, so the caller doesn't need a try/catch around every call site.

### New file: `src/climate.js`

Single exported function `computeClimateAnalysis({ plot, device, chartDays })`:

- `chartDays` — the same array of `{ label, waterLevelCm, createdAt }` the dashboard route already
  builds for `chartWater7d` (see `plots.js`'s `chartRows`/`toChart` — reuse that exact per-day list
  as the join key, do not recompute a second "last 7 days" window that could drift from it).
- If `!device?.latitude` → return `{ dataAvailable: false }` immediately, no fetch.
- Otherwise call `weatherClient.getDailyWeather`, merge onto `chartDays` by date (`label` format
  `MM-DD` from telemetry vs `YYYY-MM-DD` from Open-Meteo — match on the last 5 chars), drop days with
  a null match on either side.
- Fewer than 2 valid merged days → return `{ dataAvailable: true, chart7d, insight: null }`.
- Otherwise compute `trend`/`trendText`/`impact`/`impactText`/`totalRainMm7d`/`avgTempC7d` exactly per
  `update_open_meteo.md` §5a/§5b, and return the full shape from §4.

### Modify: `src/routes/plots.js`, `GET /:plotId/dashboard`

After the existing `chartRows`/`chartWater7d` computation (around line 199-201 currently), add:

```js
const climate = await computeClimateAnalysis({ plot, device, chartDays: chartRows.map((r) => ({
  label: r.createdAt.toISOString().slice(5, 10),
  waterLevelCm: device ? Number((device.sensorOffsetCm - r.waterLevel).toFixed(1)) : 0,
  createdAt: r.createdAt,
})) })
```

...and add `climate,` to the response `data` object, alongside the existing `gas`/`soil`/`advisory`
fields. This is the only change to `plots.js` — everything else lives in the two new files above.

---

## Frontend: `frontend/src/screens/ScreenS6.jsx`

### `ChartSection` — add optional `rainData` prop

- New prop: `rainData?: { label: string, value: number | null }[]` — same shape/order as the existing
  `data` prop, values in mm.
- Only passed in for the **water** tab, not the gas/CH₄ tab (rain-vs-CH₄ isn't a TOR requirement and
  would clutter the second chart for no reason).
- Rendering: per the approved mockup, a second bar drawn immediately next to each existing water-level
  bar (paired-bars style), narrower and in a lighter blue (`#93c5fd`) than the water bar's `color`
  prop. A day with `value: null` in `rainData` renders no rain bar for that day (both bars' flex
  container still reserves the slot so the date labels stay aligned).
- Bar height scales independently against its own `Math.max(...rainData.map(...), 1)` — it must not
  share `maxV`/`maxH` with the water-level bars, since cm and mm are different units and forcing one
  scale would make one series unreadable.

### New component: `ClimateInsightCard`

- Visual pattern: same card shell as `AdvisoryCard` (white background, rounded-3xl, `h-full flex
  flex-col justify-between` for grid-stretch consistency with neighboring cards) — no status-color
  border since this isn't an alert/action card.
- Content: label header (`ภูมิอากาศ`), then `insight.trendText`, then a thin divider, then
  `insight.impactText`, then a small stats row (`totalRainMm7d` มม. / `avgTempC7d` °C) in the same
  small-stat style `CreditCard` already uses for its baht/ไร่/มาตรฐาน row.
- If `climate.insight` is `null` (not enough data) but `climate.dataAvailable` is `true`: render the
  card with just the stats row, no trend/impact sentences (rather than hiding the whole card) — there
  can still be a couple of valid days of rain data worth showing even without a computable trend.
- If `climate.dataAvailable` is `false`: component returns `null` (same pattern as `AwdCycleHistory`
  returning `null` when `cycles.length === 0`).

### Layout placement in `ScreenS6.jsx`

Per the approved mockup: insert `<ClimateInsightCard climate={d.climate} />` **between**
`AwdCycleHistory`/`AlertsList` and the chart-tabs block, inside the existing `md:order-3
md:col-span-2` wrapper div (the same div that currently holds `AwdCycleHistory` + `AlertsList`) — it
does not need its own `md:order-*` slot. Pass `rainData={waterChart7d's paired rain values}` into the
`ChartSection` call for the `chartTab === 'water'` branch only, sourced from `d.climate?.chart7d`.

---

## Data Flow

```
Device.latitude/longitude
        │
        ▼
GET /v1/plots/:plotId/dashboard  (mock-server)
        │
        ├─ existing: chartRows → chartWater7d, chartGas7d  (unchanged)
        │
        └─ new: computeClimateAnalysis(plot, device, chartDays)
                 │
                 ├─ weatherClient.getDailyWeather (Open-Meteo, 6h cached)
                 ├─ merge onto chartDays by date
                 └─ rule-based trend/impact classification
                          │
                          ▼
                 climate: { chart7d, insight, isSupplementaryOnly, disclaimer, dataAvailable }
        │
        ▼
ScreenS6.jsx
   ├─ ChartSection (water tab)  ← rainData from climate.chart7d
   └─ ClimateInsightCard        ← climate.insight / totals
```

## Error Handling

Covered in full in `docs/update_open_meteo.md` §6 (backend side). Frontend side: `d.climate` may be
`undefined` entirely if the mock-server hasn't been updated yet, or `dataAvailable: false` — both
cases must degrade to exactly today's dashboard (no rain bars, no insight card, no console errors).
Guard every access with `d.climate?.` — never assume the field exists.

## Testing

- Backend: unit tests for `computeClimateAnalysis`'s merge + trend/impact classification, feeding it
  fixed `chartDays` + a mocked `weatherClient.getDailyWeather` response (fast, deterministic, no real
  network call) — cover: rising/falling/stable trend, all three impact branches, a `null`-day drop,
  and the `<2 valid days` fallback. Do **not** hit the real Open-Meteo API in tests.
- Frontend: manual verification via browser (per this project's established pattern for ScreenS6
  changes) — confirm paired rain bars render/align on the water tab, confirm the CH₄ tab has no rain
  bars, confirm the insight card degrades cleanly when `climate.dataAvailable` is `false`.

## Out of Scope

See `docs/update_open_meteo.md` §7 (forecast text, admin-configurable thresholds, switching to TMD).
