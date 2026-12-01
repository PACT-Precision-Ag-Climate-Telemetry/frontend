# PACT

**Precision Agriculture Climate Telemetry**

A carbon-credit platform for Thai rice paddies. It uses **Alternate Wetting and Drying (AWD)** to
cut methane emissions from flooded rice fields and converts the reduction into carbon credits under
**T-VER-P-METH-13-08**, administered by TGO (Thailand Greenhouse Gas Management Organization).

What sets it apart is the use of **IoT hardware taking real measurements in the field** (water
level, CH₄, CO₂, soil moisture) as MRV evidence, rather than relying on IPCC default values alone.
Farmers also trace their plot boundary on satellite imagery, which gives the declared plot area —
the figure every credit formula multiplies through — something to be checked against.

> **Read [`CLAUDE.md`](CLAUDE.md) before touching anything that affects credit calculation.** It
> carries the domain rules that must not be broken — most importantly, **gas-sensor ppm readings
> must never feed a credit calculation** (the methodology does not accept them). The credit figure
> is derived solely from the water-management category classified from water level.

---

## Repository Layout

| Directory | Contents |
|---|---|
| `frontend/` | React 18 + Vite + Tailwind — the farmer app and the admin console |
| `mock-server/` | Node + Express + Prisma/SQLite — the backend |
| `docs/` | API contract and handoff documents |
| `docs/superpowers/` | Archived specs and plans, one set per work cycle |

**`mock-server/` is not a test fixture** despite the name. It holds the project's real domain logic:
the IPCC Tier 1 formulas, water-management classification from telemetry, the rule-based advisory
engine, and the schema. If you are building the production backend, treat these files as the
reference implementation.

Start with these:

- `mock-server/src/credit.js` — IPCC constants (SFw/SFp/CFOA) and the ER formula
- `mock-server/src/awdCycles.js` — classifies a season into a water-management category from raw telemetry
- `mock-server/src/advisory.js` — the six-step decision table behind irrigation recommendations
- `mock-server/src/boundary.js` — geodesic area, ring validation, and the declared-vs-drawn comparison
- `mock-server/prisma/schema.prisma` — the full data model

---

## Requirements

- **Node.js 20 or newer** (developed and tested on 22.12). Older versions will fail: the code relies
  on built-in `fetch`, `node --test`, and `node --watch`.
- npm

---

## Setup

You need **two terminals running at once**. The frontend calls the API continuously; with only the
frontend up, every page fails with `Failed to fetch`.

### 1. Backend (`mock-server/`)

```bash
cd mock-server
npm install
cp .env.example .env        # defaults work as-is
npx prisma migrate dev      # create the SQLite database and tables
npm run seed                # insert demo devices and sample data
npm run dev                 # http://localhost:4000
```

The database file lands at `mock-server/prisma/prisma/mock.db` — the `prisma/` segment really is
doubled, because Prisma resolves the `DATABASE_URL` path relative to the schema file's own
directory. This works correctly and needs no fix; it is documented here only so you can find the
file. To start over, delete it and re-run `npx prisma migrate dev` and `npm run seed`.

### 2. Frontend (`frontend/`)

```bash
cd frontend
npm install
cp .env.example .env.local  # defaults work as-is
npm run dev                 # http://localhost:5173
```

Then open http://localhost:5173.

---

## First Login

**The seeded users (`somchai@example.com`, `admin@example.com`) cannot log in.** The seed script
creates user rows but no passwords, which Better Auth stores separately in the `account` table.
Both exist purely as sample data.

**Register a new account through the web UI instead:** go to `/login`, switch to the register tab,
and sign up (passwords must be at least 8 characters). You will be taken through the five-step plot
registration flow. When asked to link a device, pick `device-demo-0002` — the seed deliberately
leaves it unclaimed for exactly this purpose.

### Importing presentation data for fem@example.com

The local `mock.db` is never copied into a production image. When `fem@example.com` registers in
production, Better Auth automatically attaches the presentation plots, seasons, and sensor readings
to the new account. No password or local user ID is copied, and the signup flow loads the plots
immediately after registration.

If the account was already registered before this version was deployed, run the one-time fallback
from the Docker Compose project directory:

```bash
docker compose exec mock-server npm run seed:presentation
```

The import is safe to rerun and does not create or copy login credentials. It adds two plots, two
seasons, and 17 telemetry readings; the dashboard computes its credit estimate from the imported
water-level history and the account's plot data. Other email addresses are not seeded.

### Granting yourself admin access

There is no UI for promoting a user yet, so edit the database directly:

```bash
cd mock-server && npx prisma studio
```

Open the `user` table, find the account you just registered, and set its `role` field to `admin`.
Log out and back in, and `/admin` becomes available — that console edits the water-level thresholds
the system actually uses to classify AWD.

---

## Simulating Live Data

Seeded data is static. To watch the dashboard move through AWD phases and see the credit figure
climb:

```bash
cd mock-server
npm run simulate                          # defaults to device-demo-0002 every 2 seconds
npm run simulate -- --device=device-demo-0001 --interval=5000
```

The script writes telemetry in a repeating drain/reflood pattern and also ages the target season's
seed date forward one day per tick — without that, the credit figure would not move, since it
scales with real elapsed days since planting. Press Ctrl+C to stop.

---

## Plot Boundaries and Map Imagery

A farmer traces their own field on **แปลงของฉัน → ขอบเขตแปลง**: tap to place corners, tap the first
corner to close, drag to adjust. The saved outline then appears read-only on the dashboard map.

**The drawn area never enters a credit calculation.** Every formula in `credit.js` multiplies
through `Plot.areaRai`, the figure the farmer declares and which is expected to match their title
deed. The boundary is supporting evidence, plus a check that warns when the two diverge by more than
`ThresholdConfig.boundaryDeviationPct` (default 10%, admin-editable). The server also flags when the
sensor pin falls outside the outline, since a sensor should sit in the field it reports on.

The map needs satellite tiles — street tiles show roads, not field edges, and there is nothing on
them to trace. It defaults to **Esri World Imagery**, which is free and needs no key, with Esri's
transparent place-name layer on top. Both URLs are overridable:

```bash
# frontend/.env.local — leave blank to use the Esri defaults
VITE_SATELLITE_TILE_URL=
VITE_SATELLITE_LABELS_TILE_URL=
```

> **Imagery licensing is unresolved.** Esri's terms are written for non-commercial and ArcGIS use.
> A commercial carbon platform must settle this before production — see Known Limitations.

---

## Tests

```bash
cd mock-server && npm test     # 118 tests
```

**The frontend has no test framework.** UI changes are verified by hand in a browser.

There is also **no route-level test coverage.** Every module under `mock-server/src/` is unit
tested, but nothing exercises them assembled behind Express, so a broken import can leave the whole
suite green while the dashboard returns 500. This has happened.

---

## Known Limitations

These are unfinished by design. Don't spend time debugging them.

- **Google login does not work.** The button is real but the integration is incomplete on both
  sides. Making it work requires (1) setting `VITE_GOOGLE_CLIENT_ID` in `frontend/.env.local` and
  (2) adding `socialProviders.google` to `mock-server/src/auth.js`, which currently has no social
  provider configured at all. Doing only one of the two will still fail. Email/password login works
  normally in the meantime.
- **Alerts are always empty.** `GET /v1/user/plots/:plotId/dashboard` returns a hardcoded
  `alerts: []` even though the frontend component to render them already exists. There is no
  history table yet (TOR 5.3.10).
- **The N2O figure is not a measurement.** It comes from a range the farmer selects, converted to
  that range's midpoint, and assumes urea 46-0-0 for everyone. This must be declared as a limitation
  in any TGO submission rather than presented as measured fact.
- **Climate data is supplementary only.** Open-Meteo data drives trend analysis and never enters the
  credit formula — the same rule that applies to gas-sensor ppm readings.
- **Satellite imagery is not licensed for commercial use.** The default Esri World Imagery basemap
  is free and keyless, but its terms target non-commercial and ArcGIS use. Before production, switch
  to Mapbox Satellite (clear commercial terms, needs a key) or GISTDA imagery (most defensible for a
  Thai TGO submission) via the two env vars above. No code change is required.
- **Plot routes do not check ownership.** Handlers in `mock-server/src/routes/plots.js` look a plot
  up by id alone, so any authenticated user who knows a plot id can read its dashboard — and
  `POST`/`DELETE /pump-events` will *write* to it. The two boundary routes are the exception; they
  use `findOwnPlot()`. This wants fixing across the whole file in one pass rather than route by
  route.
- **`docs/API_ENDPOINTS.md` has drifted.** It is a handoff document for whoever builds the
  production backend and predates several endpoints, including `pump-events` and `boundary`. Read
  the route files as the source of truth.

---

## Troubleshooting

| Symptom | Cause |
|---|---|
| `Failed to fetch` on every page | The mock-server isn't running. Open a second terminal and run `npm run dev` in `mock-server/`. |
| `Parameter client_id is not set correctly` | You clicked Google login, which is not fully wired (see Known Limitations). Use email/password. |
| Login as `somchai@example.com` fails | Seeded users have no password. Register your own account. |
| Dashboard is empty, no charts | The plot has no device linked, or the device has no telemetry. Try `npm run simulate`. |
| CORS errors in the console | `CORS_ORIGIN` in `mock-server/.env` doesn't match the port Vite is actually serving on. |
| Map is grey, no imagery | No internet, or a custom tile URL is wrong. Esri wants `{z}/{y}/{x}`; most other providers want `{z}/{x}/{y}`, and swapping them loads tiles of the wrong place rather than failing. |
| Can't draw a boundary — map won't open | The plot has no device linked, so there are no coordinates to centre on. Link one first. |
