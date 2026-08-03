# Water-Level Forecast Module — Design

**Date:** 2026-08-03
**TOR items:** 5.3.4 (statistics, trend, water status, shortage/excess risk), supports 5.3.9 (admin-adjustable rules) and 5.3.11 (analysis exposed via API)

**Goal:** Project a plot's water level three days forward from its own measured drainage rate plus
the Open-Meteo rainfall forecast, and answer "how many days until the water reaches the AWD
threshold" — with and without rain.

**Architecture:** A new pure module in the mock server computes the projection from data the
dashboard route already gathers. The existing rule-based advisory is untouched. The result is
surfaced as a new dashboard card and as a dashed tail on the existing 7-day water chart.

**Tech stack:** Node + Express + Prisma/SQLite (`mock-server/`), `node:test` for unit tests,
React 18 + Tailwind (`frontend/`). No new dependencies.

---

## Global Constraints

These bind every task in the implementation plan.

1. **The forecast must never enter a credit calculation.** It is supplementary data, paired with
   `isSupplementaryOnly: true` and a disclaimer, exactly as `climate` and `gas` already are.
   (`CLAUDE.md` standing rule 1's principle, generalised.)
2. **The rule-based advisory must not change.** `advisory.js` and `AdvisoryCard`'s content stay
   as they are. TOR 5.3.6–5.3.8 are evidenced by that decision table being deterministic and fully
   explainable; mixing a forecast that depends on an external service into `reasonText` or
   `variablesUsed` would undermine that evidence. The only change to `AdvisoryCard` is one layout
   class (see Frontend below).
3. **The "no rain" number must not depend on any external service.** If Open-Meteo is unreachable,
   `daysToAwdNoRain` must still be computed and returned. This is the figure that evidences TOR
   5.3.4's "correct per the defined formula" criterion.
4. **Thresholds come from the backend.** `forecast.js` reads `awdTarget`, `soilSurface`, and
   `floodMax` from `getThresholds()`. No threshold literals in frontend code
   (`CLAUDE.md` standing rule 2).
5. **`null` means "not reached within the horizon", not an error.** `daysToAwdNoRain: null` and
   `daysToAwdNoRain: 0` are different states and must render differently.
6. **Forecast horizon is 3 days**, even though Open-Meteo offers up to 16. Linear extrapolation
   degrades quickly beyond that.

---

## Approach and Rationale

The methodology this project follows (T-VER-P-METH-13-08) accepts no forecast as evidence, and
TOR 5.3's acceptance criteria are all deterministic — "correct per the defined formula",
"correct for all six cases", "shows the reasoning and variables for every recommendation". A
machine-learning model cannot satisfy those. It also cannot be trained here: the database holds
199 telemetry rows spanning 7.9 days, all synthetic, produced by a fixed repeating pattern in
`scripts/simulate-telemetry.js`. A model trained on that would learn the simulator's loop.

So the projection is deterministic arithmetic, hand-checkable line by line:

1. **Drainage rate** — least-squares slope of water level over the current phase, in cm/day. This
   is the combined evapotranspiration and percolation loss, which is roughly constant during a
   paddy drying phase, so a straight line has physical justification rather than only
   mathematical convenience.
2. **Rain contribution** — `rain_mm × k / 10`. The `/10` is a unit conversion (10 mm of rain = 1 cm
   of depth). `k` is the effective-rainfall fraction: rain that becomes standing water rather than
   percolating away or overtopping the bund.
3. **Forward simulation** — step day by day, adding rain and subtracting the drainage rate, then
   read off the first day that crosses a threshold.

Day-by-day stepping rather than a single division is what lets the model express "the level falls
for two days, then rain pushes it back up" — the case a farmer actually needs.

### On the value of `k`

FAO *Effective Rainfall in Irrigated Agriculture* (Irrigation and Drainage Paper 25) assumes
**50–80%** of rainfall is effective for rice fields. The default here is **0.8**, the top of that
range, chosen to reflect plots with well-formed bunds.

This is the optimistic end, not a conservative one: a higher `k` counts more rain into the field,
so the forecast reports the water lasting longer and the farmer having more time than they may
actually have. State it that way — describing 0.8 as "conservative" is backwards and will not
survive scrutiny from anyone who knows the FAO range.

`k` is not a constant of nature. It tracks bund height directly — published work on rainfed rice
lands measured plots with 6 cm bunds storing 57% of rainfall and plots with 30 cm bunds storing
99%. That is why it must be operator-adjustable rather than compiled in, and it is a genuine
reason for TOR 5.3.9 rather than a box-ticking one.

### What has no external citation

The **3-day horizon**, the **minimum R² of 0.7**, and the **minimum of 3 days in the current
phase** are engineering judgement set by this team. No standard backs them. They should be
revisited once a full season of field data exists. Declare them as such; the honesty is what makes
the cited parts credible.

---

## Backend

### `mock-server/src/weatherClient.js` — one-line change

`forecast_days=0` becomes `forecast_days=3`. Open-Meteo returns past and future days in the same
response, so this adds no request, no cache entry, and no rate-limit cost.

This does not affect `climate.js`. That module builds `rainByDate`/`tempByDate` from every day the
API returns, but every lookup is keyed by a label from `chartDays`, which only ever contains days
that have telemetry. The future entries are added to the maps and never read. `totalRainMm7d` and
`avgTempC7d` are both derived from `validDays`, which is filtered from `chartDays`, so they are
unaffected too.

### `mock-server/src/forecast.js` — new

Mirrors `climate.js`'s shape: pure functions that take data, plus one thin async wrapper that
fetches weather and delegates.

```js
export function linearFit(levels)
// levels: number[] (cm), one per day, oldest first
// → { slope, rSquared }   slope in cm/day

export function projectWaterLevel({ phaseDays, forecastRainMm, thresholds, k })
// phaseDays: { label, waterLevelCm }[] — the current phase, oldest first
// forecastRainMm: (number|null)[] — length 3, null where the API gave nothing
// → the `forecast` object in the API contract below

export async function computeForecast({ device, chartDays, thresholds })
// fetches weather, slices the current phase, delegates to projectWaterLevel
```

Constants:

```js
const HORIZON_DAYS = 3
const MIN_PHASE_DAYS = 3
const MIN_R_SQUARED = 0.7
const MM_PER_CM = 10
```

**Current-phase selection.** Walk backwards from the newest day, keeping days that sit on the same
side of `soilSurface` as the newest one; stop at the first day that crosses. This yields the
current drying run when the field is below the surface (slope negative → project the shortage
side) and the current flooding run when it is above (slope positive → project the excess side).
One rule covers both halves of TOR 5.3.4's "shortage–excess risk".

**Formulas.**

```
slope b  = Σ((tᵢ − t̄)(yᵢ − ȳ)) / Σ((tᵢ − t̄)²)         [cm/day]
R²       = 1 − SS_res / SS_tot
rain_cm  = rain_mm × k / 10
level[0] = newest measured water level
level[d] = level[d−1] + rain_cm[d] + b                for d = 1..3
```

**`b` keeps its own sign in the stepping formula** — negative while drying, positive while
flooding. Do not write `− |b|`: that is correct only for the drying case and would make a
flooding field appear to fall. Checking against the worked example, `b = −2.85` gives
`level[1] = −9.40 + 0.00 + (−2.85) = −12.25`, as expected.

`daysToAwdNoRain` is computed separately, without any weather input, and is returned even when
the weather fetch failed:

- while drying (`b < 0`): `(level[0] − awdTarget) / |b|`, floored at `0` — a field already at or
  below the threshold reports `0`, never a negative number of days
- while flooding (`b > 0`): `null`. The field is moving away from the AWD threshold, so a
  days-until figure would be meaningless. The flood-side figure is the one that applies.

`daysToFloodWithRain` is the mirror image: populated only when the projection crosses `floodMax`
within the horizon, `null` otherwise.

### `mock-server/src/routes/plots.js`

In the `GET /:plotId/dashboard` handler, alongside the existing `computeClimateAnalysis` call —
`thresholds` is already in scope there:

```js
const forecast = await computeForecast({ device, chartDays, thresholds })
```

and add `forecast` to the `data` object in the response.

### Admin-adjustable `k`

| File | Change |
|---|---|
| `prisma/schema.prisma` | `rainEffectivenessK Float @default(0.8)` on `ThresholdConfig`, plus a migration |
| `src/thresholds.js` | include in `getThresholds()` and its defaults; validate `0 < k ≤ 1` in `updateThresholds` |
| `src/routes/admin.js` | accept `rainEffectivenessK` in `PUT /v1/admin/thresholds` |
| `frontend/src/screens/AdminDashboard.jsx` | add the field to the threshold form and to its client-side validation |

The existing ordering validation (`criticalDry < awdTarget < soilSurface < floodMax`) is unrelated
to `k` and stays as it is; `k`'s range check is separate.

---

## API Contract

New `forecast` field on `GET /v1/user/plots/:plotId/dashboard`.

```json
"forecast": {
  "dataAvailable": true,
  "horizonDays": 3,
  "phase": "drying",
  "drainRateCmPerDay": 2.85,
  "rSquared": 0.998,
  "rainEffectivenessK": 0.8,
  "daysToAwdNoRain": 2.0,
  "daysToAwdWithRain": null,
  "daysToFloodWithRain": null,
  "projected": [
    { "day": 1, "rainCm": 0.00, "levelCm": -12.25 },
    { "day": 2, "rainCm": 2.80, "levelCm": -12.30 },
    { "day": 3, "rainCm": 0.16, "levelCm": -14.99 }
  ],
  "isSupplementaryOnly": true,
  "disclaimer": "ผลพยากรณ์เป็นข้อมูลประกอบการตัดสินใจ ไม่ใช่ค่าที่ใช้คำนวณคาร์บอนเครดิต"
}
```

- `phase` is `"drying"` or `"flooding"`.
- `daysToAwdWithRain` / `daysToFloodWithRain` are `null` when the threshold is not crossed within
  the horizon. The card must say "not within 3 days", never "0 days".
- When the weather fetch fails, `projected` is `[]`, both `withRain` fields are `null`, and
  `daysToAwdNoRain` still carries a number. `dataAvailable` stays `true`.

When no forecast can be produced at all, the field names match `advisory.js`'s existing convention:

```json
"forecast": { "dataAvailable": false, "reasonText": "มีข้อมูลในช่วงปัจจุบันน้อยกว่า 3 วัน" }
```

| Condition | `reasonText` |
|---|---|
| No device or no coordinates | `ยังไม่ได้ผูกอุปกรณ์ IoT กับแปลงนี้` |
| Fewer than 3 days in the current phase | `มีข้อมูลในช่วงปัจจุบันน้อยกว่า 3 วัน` |
| R² below 0.7 | `ระดับน้ำไม่ได้เปลี่ยนแปลงเป็นแนวโน้มชัดเจนพอ` |

---

## Frontend

### `components/dashboard/ForecastCard.jsx` — new

Rendering has three states, and the middle one is the reason this card does not simply copy
`ClimateInsightCard`'s `if (!dataAvailable) return null`:

| State | Render |
|---|---|
| `forecast` absent entirely | `null` — nothing to say |
| `dataAvailable: false` with a `reasonText` | the card, showing the reason and nothing else |
| `dataAvailable: true` | the two figures below |

TOR 5.3.8's principle is that the system explains why it has no answer rather than going silently
blank, so a known reason is always surfaced.

Two figures side by side, matching the presentation deck:

- left, in `--soil`-equivalent styling: **"ถ้าฝนไม่ตก — 2.0 วัน"**
- right, in the primary/water styling: **"รวมพยากรณ์ฝน — 3 วันยังไม่ถึง"**

Then the disclaimer, in the same small muted style `ClimateInsightCard` already uses. Colours come
from `STATUS_COLOR_MAP` / `STATUS_BG_MAP` in `components/dashboard/statusColors.js`.

### `screens/ScreenS6.jsx`

Wrap the advisory and forecast cards into the third grid column:

```jsx
<div className="flex flex-col gap-2.5 h-full">
  <AdvisoryCard advisory={d.advisory} />
  <ForecastCard forecast={d.forecast} />
</div>
```

The top row stays `md:grid-cols-3`; no fourth column, so `CreditCard`'s large figure keeps its
width.

### `components/dashboard/AdvisoryCard.jsx`

`h-full` becomes `flex-1` so the two cards share the column's height under `md:items-stretch`.

**This is the highest-risk change in the feature.** The desktop row alignment has been adjusted in
past commits, and there is no frontend test framework to catch a regression. Verify visually at
both desktop and mobile widths before considering the task done.

### `components/dashboard/ChartSection.jsx`

New optional `forecastData` prop, following the same pattern as the existing optional `rainData`:
three additional bars rendered as outline-only (border, transparent background), separated from
the measured bars by a vertical divider.

`maxV` must be computed from the measured and forecast values together — the caller in `ScreenS6`
already computes it, and must include the forecast levels — otherwise the two halves of the chart
scale differently and the comparison is meaningless. The threshold guide lines derive from the
same `absMax`, so they stay consistent automatically.

An outline-bar treatment is chosen over converting the component to a line chart: it reads as
"projected, not measured" just as clearly, keeps the existing visual language, and is a far
smaller change to a component that already handles paired bars, threshold lines, and a legend.

---

## Error Handling

| Failure | Behaviour |
|---|---|
| Open-Meteo unreachable or times out | `weatherClient` already returns `null` and negative-caches for 10 minutes. `computeForecast` proceeds with rain treated as absent: `daysToAwdNoRain` is returned, `projected` is `[]`, `withRain` fields are `null`. |
| Individual forecast day missing from the API response | That day's `rainCm` is `0`, and the fact is not hidden — the projection simply gains no water that day. |
| Device has no coordinates | `dataAvailable: false` with the device `reasonText`. |
| Slope is zero or the phase is flat | R² is undefined or below the gate; return `dataAvailable: false`. Never divide by zero. |
| Telemetry gap in the middle of a phase | Days are used as they come from `chartDays`; a missing calendar day simply is not a point. The regression uses each day's index in the phase array, so a gap slightly flattens the fitted slope — acceptable, and R² will drop if the gap makes the run non-linear. |

---

## Testing

`mock-server/src/forecast.test.js`, using `node:test` and `node:assert/strict` in the style of
`climate.test.js` and `awdCycles.test.js` — pure functions, real behaviour, no mocks.

1. Weather unavailable → `daysToAwdNoRain` still returned, `projected` empty, `withRain` fields null
2. Current phase of 2 days → `dataAvailable: false` with the matching `reasonText`
3. Erratic levels → R² below 0.7 → `dataAvailable: false` with the matching `reasonText`
4. `linearFit([2.0, -0.8, -3.7, -6.5, -9.4])` → slope exactly `-2.85`
5. Same levels with rain `[0, 35, 2]` mm and `k = 0.8` → projected levels exactly
   `[-12.25, -12.30, -14.99]`, `daysToAwdNoRain === 2.0`, `daysToAwdWithRain === null`
6. Rising phase → `phase: "flooding"`, `daysToAwdNoRain === null`, flood-side figure populated,
   and **each projected level is higher than the one before it**. That last assertion is what
   catches the sign error of stepping with `− |b|` instead of `+ b`; without it a flooding field
   would silently project downwards and every other assertion in this test would still pass.
7. The same input at `k = 0.5` versus `k = 0.8` produces different projections — proving an
   operator's change to the threshold config actually reaches the calculation

Tests 4 and 5 use the exact dataset from the presentation deck, so `npm test` doubles as
reproducible acceptance evidence that can be run live rather than shown as a screenshot.

The frontend has no test framework. `ForecastCard`, the `AdvisoryCard` layout change, and the
`ChartSection` tail are verified by hand in a browser at desktop and mobile widths.

---

## Out of Scope

- Any machine-learning model. Revisit after a full season of real field data exists; the module
  boundary here is deliberately drawn so a learned drainage-rate estimator could replace
  `linearFit` without touching anything else.
- Calibrating `k` against real bund heights. Requires a field survey; the value stays operator-
  adjustable until then.
- Forecasting beyond 3 days.
- Modelling farmer-initiated irrigation. The projection will be wrong for that cycle and will
  self-correct on the next one, since the slope is recomputed from fresh telemetry each time.
- Modelling crop growth stage, which changes evapotranspiration over a season.
- Persisting forecast history. That belongs with TOR 5.3.10, which has no implementation yet.
