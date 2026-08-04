# Climate Data Integration (Open-Meteo) — spec for backend

> Companion to `API_ENDPOINTS.md` / `update_enpoints_tor.md`, split into its own file because it's a
> self-contained feature (external API integration) rather than a schema/endpoint tweak on existing
> resources. Covers TOR items **5.1.4-1, 5.1.4-2, 5.1.4-3** ("วิเคราะห์ข้อมูล Climate Change และข้อมูล
> IoT"). Same convention as the other docs: field = camelCase, response = `{ "data": ... }`, prefix
> `/v1/...`. Not yet a confirmed contract — bring this to the backend dev to agree on before building.

---

## 1. What this feature does

Correlates external rainfall/temperature data with the plot's existing water-level and soil-moisture
telemetry, over the same trailing 7-day window already used by the water-level chart:

- **5.1.4-1** — link climate data with water-level/soil-moisture data (same chart, same date axis)
- **5.1.4-2** — trend of water level / soil moisture over the last 7 distinct days
- **5.1.4-3** — narrative explanation of how rainfall/temperature relates to the water-level trend

This is **supplementary analysis only** — same rule as the CH₄/CO₂ sensor data elsewhere in this
system: it must never feed into the official carbon-credit calculation (`totalCreditTco2e`), which
stays derived purely from the IPCC Tier 1 water-management-category formula. Always ship it with an
`isSupplementaryOnly: true` flag and a disclaimer string, exactly like the existing `gas` field on the
dashboard response.

---

## 2. Data source: Open-Meteo Forecast API

No API key required. One HTTP call per plot per cache miss:

```
GET https://api.open-meteo.com/v1/forecast
    ?latitude={device.latitude}
    &longitude={device.longitude}
    &daily=precipitation_sum,temperature_2m_mean
    &past_days=7
    &forecast_days=0
    &timezone=Asia%2FBangkok
```

- `latitude`/`longitude` come from **`Device.latitude`/`Device.longitude`** — note this lives on
  `Device`, not `Plot`. A plot with no linked device has no coordinates and cannot fetch climate data.
- `past_days=7&forecast_days=0` returns 7 days of **actual observed** daily data ending yesterday/today
  — no need to call the separate historical/archive endpoint.
- Response shape (relevant part):
  ```json
  {
    "daily": {
      "time": ["2026-07-25", "2026-07-26", "...7 entries..."],
      "precipitation_sum": [0.0, 12.4, null, "..."],
      "temperature_2m_mean": [28.9, 27.5, null, "..."]
    }
  }
  ```
  `null` entries happen (station gaps) — treat a day with `null` precipitation OR temperature as
  **not available** and drop it from the merge in step 4, rather than substituting 0.

- **Timeout:** wrap the call in an `AbortController` with a 5s timeout. A slow/hanging Open-Meteo
  request must never block the rest of the dashboard response.
- **No new dependency needed** — Node 18+ (already required by this stack) has `fetch` built in.

---

## 3. Caching — required, not optional

Rainfall is daily-granularity data; it does not change intra-day. Cache per **rounded coordinate +
date**, do not refetch on every dashboard poll:

- Cache key: `` `${lat.toFixed(2)},${lon.toFixed(2)}:${todayDateStr}` ``
- TTL: **6 hours**
- Cache scope: in-memory (`Map`) is sufficient — same pattern of simplicity as the rest of this
  service. No Redis/external cache needed.
- This keeps the integration well under Open-Meteo's free-tier rate limit regardless of how often the
  dashboard itself is polled (this repo's mock server currently polls every 5s for fast dev iteration;
  the real backend's actual telemetry/dashboard refresh cadence is closer to every 30 minutes — either
  way, a 6h weather cache absorbs it without a second thought).

---

## 4. API contract — new field on the existing dashboard endpoint

**Do not create a separate endpoint.** Add a `climate` field to the existing
`GET /v1/plots/:plotId/dashboard` response (same place `advisory`, `gas`, `soil` already live) — the
dashboard is already polled on a schedule, so a second endpoint would just double the polling surface
for no benefit.

```json
{
  "climate": {
    "chart7d": [
      { "label": "07-27", "waterLevelCm": 5.0, "rainMm": 12.4 },
      { "label": "07-28", "waterLevelCm": 3.2, "rainMm": 0.0 }
    ],
    "insight": {
      "trend": "falling",
      "waterFromCm": 8.1,
      "waterToCm": 3.2,
      "soilTrend": "falling",
      "soilFromPct": 62.0,
      "soilToPct": 41.5,
      "impact": "dry_period_decline",
      "impactText": "ช่วงแล้ง สอดคล้องกับระดับน้ำที่ลดลง",
      "totalRainMm7d": 0.4,
      "avgTempC7d": 29.1
    },
    "isSupplementaryOnly": true,
    "disclaimer": "ข้อมูลภูมิอากาศจากภายนอก (Open-Meteo) ใช้เพื่อการวิเคราะห์แนวโน้มเท่านั้น ไม่ใช่ค่าที่ใช้คำนวณคาร์บอนเครดิต",
    "dataAvailable": true
  }
}
```

- `chart7d` — merge rain/temp daily values onto the **same 7 distinct calendar days** already used by
  `chartWater7d` (this repo's dashboard endpoint already dedupes telemetry to one reading per day and
  takes the most recent 7 — reuse that exact day list as the join key, so the two charts share an
  x-axis with zero drift). A day present in `chartWater7d` but missing from Open-Meteo's response (or
  `null`) is included with `rainMm: null` — the frontend renders no rain bar for that day rather than a
  fake zero.
- `dataAvailable: false` when the plot has no linked device (no coordinates) or the Open-Meteo call
  failed/timed out. When `false`, omit `chart7d`/`insight` entirely — frontend hides the whole climate
  section, same as it already does for the map when there's no device.

---

## 5. Insight logic — exact rules (do not paraphrase the templates)

Uses the same 7-day `chart7d` array, ordered oldest → newest. Same debounce philosophy as the existing
advisory logic elsewhere in this system: compare defined windows, not a single noisy reading.

### 5a. Trend (`insight.trend` + endpoint numbers) — TOR 5.1.4-2

```
first = chart7d[0].waterLevelCm
last  = chart7d[last].waterLevelCm
delta = last - first
RISE_THRESHOLD_CM = 2.0

if delta >= RISE_THRESHOLD_CM:  trend = "rising"
elif delta <= -RISE_THRESHOLD_CM: trend = "falling"
else: trend = "stable"
```

Consecutive-day count (for the "N วัน" phrase — walk backward from the newest day while the
day-over-day step keeps the same direction as the overall trend):

```
consecutiveDays = 1
for i from (len-1) down to 1:
  if trend == "falling" and chart7d[i].waterLevelCm <= chart7d[i-1].waterLevelCm: consecutiveDays += 1
  elif trend == "rising" and chart7d[i].waterLevelCm >= chart7d[i-1].waterLevelCm: consecutiveDays += 1
  else: break
```

Return the endpoints as **numbers**, not a sentence: `waterFromCm` = `first`, `waterToCm` =
`last`, both to 1 decimal place. Ship `trend` alongside them and let the client compose the
wording.

This replaced a `trendText` field that returned a full Thai sentence. The UI has to sit beside a
chart that already draws the same movement, so a sentence made it restate the chart in words and
forced a reader to parse a clause to recover two figures. The consecutive-day count above is no
longer surfaced — it only ever existed to fill the `{days}` slot in that sentence.

### 5b. Impact (`insight.impact` / `insight.impactText`) — TOR 5.1.4-3

```
totalRainMm7d = sum of rainMm over all days in chart7d that have a non-null value
HEAVY_RAIN_MM = 10.0
DRY_RAIN_MM   = 1.0

if totalRainMm7d >= HEAVY_RAIN_MM and trend == "rising":
  impact = "rain_driven_rise"
elif totalRainMm7d < DRY_RAIN_MM and trend == "falling":
  impact = "dry_period_decline"
else:
  impact = "no_clear_correlation"
```

`impactText` templates — use verbatim, substitute `{totalRain}` (1 decimal place):

| `impact` | `impactText` template |
|---|---|
| `rain_driven_rise` | `ช่วง 7 วันที่ผ่านมามีฝนตกรวม {totalRain} มม. สอดคล้องกับระดับน้ำที่เพิ่มขึ้น` |
| `dry_period_decline` | `ช่วง 7 วันที่ผ่านมาแทบไม่มีฝนตก (รวม {totalRain} มม.) สอดคล้องกับระดับน้ำที่ลดลงต่อเนื่อง` |
| `no_clear_correlation` | `ปริมาณฝน ({totalRain} มม.) ในช่วงนี้ยังไม่มีความสัมพันธ์ชัดเจนกับการเปลี่ยนแปลงระดับน้ำ อาจเกิดจากปัจจัยอื่น เช่น การให้น้ำเข้าแปลงเอง` |

`avgTempC7d` = mean of `temperature_2m_mean` over all non-null days — display-only, no threshold logic
attached to it yet (TOR 5.1.4-3 only requires explaining rainfall's relationship to water status;
temperature is shown for context, not driving a rule).

---

## 6. Error handling checklist

- No `deviceId` on the plot → `climate.dataAvailable = false`, skip the Open-Meteo call entirely (no
  coordinates to call it with).
- Open-Meteo request fails, times out, or returns a non-200 → catch, log a warning server-side,
  `climate.dataAvailable = false`. **Never let this fail the rest of the dashboard response** — same
  principle as the existing device-location lookup, which fails silently and just hides the map.
- A day with `null` precipitation or temperature → drop that day from `chart7d`, don't backfill with 0
  (a fake 0mm reads as "confirmed no rain," which may not be true).
- Fewer than 2 valid days in `chart7d` after dropping nulls → not enough data to compute a trend;
  return `insight: null` but still return whatever partial `chart7d` exists (`dataAvailable` stays
  `true` — the chart can still render a couple of days of rain bars even without a trend sentence).

---

## 7. Out of scope for this round

- Forecast-looking guidance (e.g. "ฝนจะตกพรุ่งนี้ ควรเตรียม...") — TOR 5.1.4 asks for *analysis* of
  what already happened, not prediction. `forecast_days=0` on the API call is intentional.
- Admin-configurable thresholds for `RISE_THRESHOLD_CM`/`HEAVY_RAIN_MM`/`DRY_RAIN_MM` — hardcoded
  constants for now, same reasoning as SFw/SFp/CFOA in `update_enpoints_tor.md` #2 (standards-adjacent
  numbers shouldn't be admin-editable without an approval step; revisit later if TOR requires it).
- Switching to TMD (Thai Meteorological Department) as the data source — Open-Meteo was chosen for zero
  setup/no API key during development; revisit if the client specifically requires an official Thai
  government data source for TGO submission purposes.

## 8. Post-review corrections (found during final whole-branch review, 2026-08-01)

These override anything in §4/§5 above that conflicts:

- **Trend must use every day with a water-level reading, not just weather-matched days.**
  `past_days=7&forecast_days=0` never includes "today" — if the trend calculation only
  considers days that also have matching Open-Meteo data, today's reading (always present,
  from the farmer's own sensor) gets silently dropped, and the trend sentence always
  describes yesterday while the chart/AWD card show today. Compute `first`/`last`/`delta`/
  the consecutive-day count over the full water-level day list. Only `totalRainMm7d`/
  `avgTempC7d` should be restricted to days that actually have matching weather data.
- **Day-bucketing timezone must match on both sides of the join.** If telemetry is bucketed
  into calendar days using UTC (as this reference implementation does), request Open-Meteo
  with `timezone=UTC` too — not a local timezone like `Asia/Bangkok` — or the two sides will
  disagree about where a day boundary falls and misjoin rain data against the wrong day.
  Whichever zone you pick, both sides must use the same one.
- **Cache failures too, with a shorter TTL, and de-duplicate concurrent requests.** A failed
  Open-Meteo call must not force every dashboard poll to re-attempt it and eat the full fetch
  timeout — cache the negative result for a short window (e.g. 10 minutes) separately from
  the 6h positive-result TTL, and share one in-flight promise across concurrent callers for
  the same cache key so an outage doesn't cause a thundering herd of identical requests.
- **Soil moisture is now in scope** (TOR 5.1.4-1/5.1.4-2 name it explicitly; the first
  implementation round covered water level only). `chart7d` entries now also carry
  `soilMoisturePct` (from `Telemetry.soilMoistureLevel`, nullable), and `insight` gains a
  `soilTrend`/`soilFromPct`/`soilToPct` triple (all three `null` together when fewer than 2
  days have a soil-moisture reading), computed with its own threshold (5 percentage points)
  using the same rising/falling/stable logic as the water-level trend, independently of it. Soil moisture
  is **not** part of the impact analysis (TOR 5.1.4-3 only asks about rainfall/temperature's
  effect on water status) and does not get its own chart series — text-only for now.
