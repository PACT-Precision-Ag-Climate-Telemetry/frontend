# PACT — Scope & Goal

**P**recision **A**griculture **C**limate **T**elemetry. The product was called AgriCarbon
until 2026-08-19; archived specs and plans under `docs/superpowers/` still use the old name and
are left alone, the same way they keep the old `test/mock-server/` path — they are records of work
already done, not documentation to maintain.

## What This Project Is

A carbon-credit platform for Thai rice paddies. It uses **Alternate Wetting and Drying (AWD)** to
cut methane (CH₄) emissions from flooded rice fields and converts the reduction into sellable
carbon credits under Thai standards.

**What sets it apart:** most competitors compute credits from IPCC default values alone, or rely
purely on satellite/drone observation. PACT uses **IoT hardware taking real measurements in
the field** (water level, CH₄, CO₂) as supporting evidence, which makes its MRV (Measurement,
Reporting, Verification) more defensible.

---

## Repository Layout

```
frontend/          React 18 + Vite + Tailwind — no test framework yet
mock-server/       Node + Express + Prisma/SQLite — run `npm test` (node:test)
docs/              API contract and handoff documents
docs/superpowers/  Archived specs and plans, one set per work cycle
```

`mock-server/` is **not a test fixture** despite the name. It is the reference implementation and
holds the project's core domain logic: the IPCC Tier 1 formulas, water-management classification,
the advisory engine, and the schema. Anyone building the production backend should read those
files first. It previously lived at `test/mock-server/`; the archived specs and plans under
`docs/superpowers/` still reference that old path, deliberately left unchanged because they are
historical records of work already completed.

---

## Governing Standard

**T-VER-P-METH-13-08** ("Enhanced Good Practices in Paddy Rice Field") under **Premium T-VER**,
administered by TGO (Thailand Greenhouse Gas Management Organization) and aligned with Paris
Agreement Article 6.4.

The methodology permits three approaches to calculating ER (Emission Reduction):

| Approach | Required tooling | Used by PACT |
|---|---|---|
| 1. Modelling (CH4MOD, DNDC-Rice) | Complete soil/climate inputs | No |
| 2. Direct measurement | Closed chamber + gas chromatograph | No — the deployed sensors read ambient concentration, not chamber flux |
| **3. Recommended defaults (IPCC, Tier 1/2)** | Water and fertilizer management data | **✅ Primary approach** |

**The single most important rule:** the official credit figure is derived from the **water-management
category** (classified from below-surface water level through the IPCC Tier 1 formula). It is
**never derived from the gas concentrations (ppm) the sensors report**, because ambient ppm is not
an approach the methodology accepts. CH₄/CO₂ ppm readings are **supplementary monitoring data
only** and must stay visibly separated from the credit figure, both in the UI and in the
calculation.

---

## Hardware (ESP32-S3-SIM7670G-4G)

| Sensor | Measures | Notes |
|---|---|---|
| JSN-SR04T (ultrasonic) | Water level | The measurement everything depends on. Mounted in a perforated pani-pipe (IRRI standard) — reads both positive values (standing water above soil) and negative ones (below the surface). Waterproof transducer on a lead, unlike the bare HC-SR04P it replaces |
| SCD40/41 | CO₂ | Supplementary; never used for credit calculation |
| Gravity: MHZ9041A | CH₄ | Supplementary; never used for credit calculation |
| BME280 | Air temperature, humidity, pressure | **No column in `Telemetry` yet** — the schema cannot store any of the three |
| Capacitive soil moisture | Soil moisture | Usable as a cross-check on water-level data quality |

Better gas sensors do not change what the gas readings are allowed to do. SCD40/41 and MHZ9041A
still read **ambient concentration**, not closed-chamber flux, so T-VER approach 2 remains out of
reach and standing rule 1 stands unchanged. Swapping a sensor cannot promote ppm into a credit
calculation; only a gas chromatograph and a closed chamber could, and that is a different project.

The BME280 pairs naturally with the ultrasonic sensor: the speed of sound moves about 0.6 m/s per
°C, so a 10 °C swing shifts a 30 cm reading by roughly 5 mm. That is a refinement against a −15 cm
threshold rather than a correction anything depends on — worth doing, not worth claiming much for.
Its air temperature also overlaps `temperature_2m_mean`, which `climate.js` currently takes from
Open-Meteo; on-site measurement would be the better source once there is somewhere to put it.

**Water-level sign convention — read this before touching anything water-related:**
```
water_level_cm = sensor_offset_cm - measured_distance_cm
positive = standing water above the soil surface
zero     = at the soil surface
negative = below the surface (the zone where AWD is judged)
AWD threshold = -15 cm below the surface
```
`sensor_offset_cm` is the distance from the sensor face to the soil surface, recorded once when
the pipe is installed (IRRI standard = 15.0).

---

## How Credits Are Calculated (concept, not implementation)

```
Water level (from sensor) → per-season water-management category (SFw)
                              │
                              ▼
              IPCC Tier 1: E_CH4 = Ec,B × SFw × SFp × SFo
                              │
                              ▼
                  ER = (Baseline - Project - N2O) × (1 - Ud)
```

- **SFw** (water-management factor): continuous flooding = 1.00 / single drainage = 0.71 /
  multiple drainage (AWD) = 0.55
- **SFp**: pre-season water-management factor
- **SFo**: organic-amendment factor (straw burned / plowed under / removed / left to rot in water)
- **areaRai**: the plot area, which multiplies through baseline, project and N2O alike — so it
  scales the entire credit figure. It is a number the farmer types into `ScreenS2.jsx`, and it is
  expected to match their title deed. Since 2026-08-17 a farmer can also trace the plot boundary on
  satellite imagery; that gives a second, independent area to check it against. See standing rule 5
  for the line the two must not cross.
- **N2O**: deducted for nitrogen fertilizer. Farmer-supplied data **is now collected**
  (`ScreenS5.jsx` offers a fertilizer-quantity range, converts it to the range's midpoint, and
  sends it as `fertilizerNKgPerRai`) — but it is **still not a measured value**: it is the midpoint
  of a range the farmer estimated, and `credit.js` assumes everyone uses urea 46-0-0
  (`FERTILIZER_N_PERCENT = 0.46`). `GWP_N2O` and `EF1` remain IPCC AR6 defaults not yet confirmed
  with TGO. **All of this must be declared plainly as a limitation in any TGO submission, never
  presented as measured fact.**

---

## Standing Rules

1. Never use `ch4_ppm` / `co2_ppm` in a credit calculation — display only. ✅ Holds
2. Never hardcode thresholds (-15, -10, +5 cm) in frontend code — they must always come from the
   backend. ✅ Holds (the dashboard reads `d.awd.thresholdsCm`; admins edit them via
   `PUT /v1/admin/thresholds`)
3. `sensor_offset_cm` must exist per device; if absent, default to 15.0 **and log a warning.**
   ⚠️ Half done: the default exists (Prisma `@default(15.0)` and `?? 15.0` in `plots.js`) but no
   warning is ever logged, so the fallback is silent. Still outstanding.
4. The N2O figure must be surfaced as a known limitation, never presented as a measurement.
   ⚠️ Not done: the string "N2O" appears nowhere in the UI, even though it is genuinely deducted
   from `totalCreditTco2e`. Farmers have no way to know the fertilizer figure came from a
   range-to-midpoint conversion.
5. `Plot.boundaryAreaRai` — the area of the outline the farmer draws on the map — must never enter
   a credit calculation. Every formula in `credit.js` multiplies through `areaRai`, the figure the
   farmer declares, because that is the number expected to match their title deed. The boundary is
   supporting evidence and a cross-check that warns when the two diverge past
   `ThresholdConfig.boundaryDeviationPct`. Wiring the drawn area into `computeSeasonEr` would let
   an outline traced with a fingertip move a credit figure. ✅ Holds

---

## Frontend Constraints That Break Silently

Neither of these fails loudly. Both are easy to undo by accident.

**Leaflet must stay behind a `React.lazy` boundary.** It is imported in exactly two files —
`DeviceMapView.jsx` and `BoundaryEditorView.jsx` — reached only through `DeviceMap.jsx` and
`BoundaryEditor.jsx`. That is what keeps about 45 kB gzipped out of the initial download for a
farmer on 4G in a field. Importing Leaflet, or anything that imports it, from a module that is not itself
lazy-loaded pulls all of it back into the main chunk, and nothing will warn you. Tile URLs live in
`mapTiles.js` (strings only, no Leaflet) precisely so that importing a URL is safe.

Routes are split the same way in `App.jsx`: `Login`, `SelectPlot` and `ScreenS6` are eager because
they are the returning farmer's whole path; the registration wizard and admin console are lazy.

**Satellite imagery licensing is unresolved.** The default is Esri World Imagery, free and keyless,
whose terms are written for non-commercial and ArcGIS use. Switching to Mapbox Satellite or GISTDA
imagery is an env change (`VITE_SATELLITE_TILE_URL`), not a code change — keep it that way.
