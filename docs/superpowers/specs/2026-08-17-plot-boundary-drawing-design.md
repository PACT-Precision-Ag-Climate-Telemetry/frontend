# Plot Boundary Drawing — Design

**Date:** 2026-08-17
**Status:** approved, ready for implementation

## Goal

Let a farmer trace their own paddy boundary on the map. Today the map shows a single pin taken
from `Device.latitude/longitude` — the sensor's location, not the field's shape.

## Why this is worth doing

`areaRai` is a number the farmer types into a text box (`ScreenS2.jsx`), and it multiplies straight
into all three terms of the credit calculation:

```js
const baselineTco2e = (EC_B * baselineSfw * sfp * sfo * areaRai * actualSeasonDays * GWP_CH4 * CF) / 1000
const projectTco2e  = (EC_B * projectSfw  * sfp * sfo * areaRai * actualSeasonDays * GWP_CH4) / 1000
const n2oTco2e      = computeN2oTco2e(fertilizerNKgPerRai, areaRai)
```

Area is the multiplier on the whole credit figure, and nothing currently checks it. Typing 15 where
the truth is 12 inflates the credit by 25%, silently.

A drawn boundary turns the most credit-sensitive input in the system from an unchecked declaration
into something with corroborating evidence — which is the project's whole differentiation argument
(real measurement over defaults) applied to the one input that had none.

## Decisions taken

| Question | Decision |
|---|---|
| What is the boundary for? | Evidence for MRV, plus a cross-check on the declared area |
| Does it replace `areaRai`? | **No.** The credit calculation is untouched by this feature |
| Where does a farmer draw? | `ScreenS8` (แปลงของฉัน); `ScreenS6` shows it read-only and prompts when absent |
| On mismatch? | Warn past a backend-owned threshold, offer to edit; never block |
| Drawing interaction | Tap to place vertices; drag handles to adjust |
| Satellite tiles | Esri World Imagery for now, behind one constant + env override |

## Blocker this resolves

The map uses standard OpenStreetMap tiles, which draw **roads**, not **land**. A farmer cannot
identify their paddy on it — there are no field edges to trace. Boundary drawing requires satellite
imagery; this is not optional.

Esri World Imagery is free and needs no key. Its terms are written for non-commercial and ArcGIS
use, so a commercial carbon platform must revisit this before production. The tile URL therefore
lives in a single constant, overridable by env, so switching to Mapbox Satellite (clear commercial
terms, needs a key) or GISTDA imagery (most defensible for a Thai TGO submission) is a one-line
change.

**Open item for production, not for this implementation:** confirm imagery licensing.

## Data model

```prisma
model Plot {
  // ...
  boundaryGeoJson   String?    // GeoJSON Polygon (WGS84), stored as text
  boundaryAreaRai   Float?     // recomputed server-side on every save
  boundaryUpdatedAt DateTime?
}

model ThresholdConfig {
  // ...
  boundaryDeviationPct Float @default(10)
}
```

`areaRai` is not modified, ever. The boundary sits beside it.

`boundaryAreaRai` is stored rather than derived on read for two reasons: it is evidence, so it
should be the value as computed when the farmer saved it; and the dashboard polls every 5 seconds,
so recomputing a geodesic area on every poll is pure waste.

## `mock-server/src/boundary.js`

Pure functions, no I/O — the same shape as `credit.js`, `forecast.js` and `climate.js`.

| Function | Contract |
|---|---|
| `geodesicAreaRai(ring)` | Spherical excess over WGS84 semi-major axis → m² → ไร่ (÷ 1600) |
| `validateRing(ring)` | Closed, ≥ 3 distinct vertices, no self-intersection → `{ ok, error }` |
| `pointInPolygon(point, ring)` | Ray casting → boolean |
| `compareArea(declaredRai, drawnRai, maxPct)` | → `{ deviationPct, exceeds }` |

Self-intersection matters more than it looks. A bow-tie ring yields a perfectly plausible-looking
number from the area formula that means nothing. Unchecked, it becomes "evidence".

## API

```
PUT    /v1/user/plots/:plotId/boundary   { geoJson }
       → 200 { boundaryAreaRai, areaRai, deviationPct, exceedsThreshold, sensorInside }
DELETE /v1/user/plots/:plotId/boundary
       → 204
```

The dashboard payload gains `plot.boundary`, either the same object or `null`.

**Rejected with 400:** not a GeoJSON Polygon; ring not closed; fewer than 3 distinct vertices;
self-intersecting ring; area outside 0.1–1000 ไร่.

**Flagged, not rejected:** the sensor pin falling outside the drawn ring (`sensorInside: false`).
A sensor should sit in the field it measures, and `pointInPolygon` is already being written — this
signal is free. It is a prompt to check the drawing, not an error.

## Frontend

`BoundaryEditor.jsx`, inside the already-lazy map chunk. **No new dependency.** Built on
react-leaflet primitives — `useMapEvents`, `<Polygon>`, `<Marker draggable>` — in roughly 150 lines.

Not leaflet-draw or geoman: about 250 kB immediately after this project cut 68 kB from its bundle,
an English icon toolbar that matches nothing else in the app, and ~10px vertex handles against the
44px touch target every other control here honours.

Interaction: tap to place a vertex, tap the first vertex to close, drag a handle to adjust, tap an
edge midpoint to insert, long-press a handle to delete, undo one vertex at a time while drawing.

Area updates live while dragging but is **labelled as a draft** — the authoritative figure is the
one the server returns.

`ScreenS8` hosts the editor. `ScreenS6` renders the saved polygon read-only and shows a prompt when
there isn't one.

## Accepted duplication

`geodesicAreaRai` will exist twice: in the frontend for live feedback while dragging, and in the
backend as the authority. The alternative is a network round trip per pointer move.

This is a deliberate trade, not an oversight. The frontend copy is display-only, each carries a
comment pointing at the other, and a node:test asserts the two agree on shared fixtures.

## Standing rules

| Rule | Status |
|---|---|
| 1 — never use ppm in a credit calculation | Untouched; no gas reading is involved |
| 2 — never hardcode thresholds in frontend | `boundaryDeviationPct` comes from the backend, like `thresholdsCm` |
| Credit integrity | `areaRai` unmodified, so no existing credit figure moves |

## Testing

`boundary.test.js` (node:test): area against known shapes — a 1 km square is 1,000,000 m², so
625 ไร่ — bow-tie rejection, point-in-polygon including edge cases, and the deviation arithmetic.

The frontend still has no test framework, so its verification is the browser at both widths, as
with every other UI change in this repo.

## Implementation order

Each step is its own commit and stands on its own.

1. `boundary.js` + tests — domain logic, no wiring
2. Prisma migration + `boundaryDeviationPct` in `thresholds.js`
3. `PUT`/`DELETE` routes + dashboard payload
4. Esri satellite tiles in `DeviceMapView.jsx`
5. `BoundaryEditor.jsx`
6. `ScreenS8` — the editor entry point
7. `ScreenS6` — read-only display and the prompt
