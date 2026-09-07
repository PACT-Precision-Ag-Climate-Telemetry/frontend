# Live Telemetry Display Design

**Date:** 2026-09-07

## Goal

Show the latest values returned by `https://api.pact.in.th` on the farmer dashboard without
exposing the shared bearer token and without allowing unvalidated live readings to alter AWD
classification or carbon-credit calculations.

The first supported device is `TES-MBO-7ovI`, but the implementation must use each plot's saved
`deviceId`. The device ID must not be hardcoded in frontend code.

## Architecture

The browser continues to call the session-protected PACT `/v1` API. A new mock-server route acts
as a narrow server-side adapter to the telemetry API:

```text
Farmer dashboard
  -> GET /v1/user/plots/:plotId/live-telemetry (Better Auth cookie)
  -> verify plot ownership and read plot.deviceId
  -> GET {PACT_TELEMETRY_API_BASE_URL}/telemetry/devices/{deviceId}?limit=1
     (private bearer token)
  -> return the latest upstream reading unchanged inside the usual { data: ... } envelope
```

Configuration lives only in `mock-server/.env`:

- `PACT_TELEMETRY_API_BASE_URL=https://api.pact.in.th`
- `PACT_TELEMETRY_API_TOKEN=<secret>`

The token must never use a `VITE_` variable, appear in frontend source, enter logs, or be committed.
The tracked `.env.example` documents only a placeholder.

## Route Contract

`GET /v1/user/plots/:plotId/live-telemetry` requires a valid session and a plot owned by that
user. It uses the plot's `deviceId`; a client cannot supply a different device ID.

Successful response:

```json
{
  "data": {
    "deviceId": "TES-MBO-7ovI",
    "reading": {
      "id": "...",
      "deviceId": "TES-MBO-7ovI",
      "temperature": 33.53,
      "humidity": 57.08,
      "pressure": 0,
      "methane": 0,
      "methaneRaw": 0,
      "carbonDioxide": 439,
      "waterOffset": 150,
      "waterDepth": 0,
      "soilMoisture": 0,
      "soilMoistureRaw": 752,
      "batteryPercentage": 100,
      "batteryVoltage": 13190,
      "status": 2,
      "error": 0,
      "createdAt": "2026-09-07T07:09:27.000Z"
    }
  }
}
```

The adapter validates the outer response shape but preserves the upstream field names and numeric
values, including zero. Errors are explicit:

- `404` when the plot is missing, belongs to another user, or has no linked device.
- `503` when live telemetry configuration is absent.
- `502` when the upstream request times out, fails, returns a non-success status, or has no reading.

An upstream failure is non-fatal to the rest of the dashboard. The credit, AWD, map, and historical
panels continue to render from their existing endpoint.

## Water Semantics and Calculation Boundary

`waterOffset` and `waterDepth` are millimetres. `waterOffset=150` therefore represents the IRRI
15 cm installation offset.

For display only, a derived water level may be shown when `waterDepth > 0`:

```text
water_level_cm = (waterOffset_mm - waterDepth_mm) / 10
```

Zero currently means that sensor has not started producing measurements. Therefore
`waterDepth=0` must remain visibly displayed as `0 mm`, but the derived level must be unavailable.
It must not be converted to `+15 cm`, classified as standing water, written into local telemetry,
or used by AWD, advisory, forecast, season finalization, or credit calculations.

This change is display-only. Migrating live telemetry into the evidence and credit pipeline is a
separate project requiring ingestion, retention, data-quality rules, and reconciliation tests.

## Frontend Display

The existing supplementary-sensor area becomes a "ข้อมูลสดจากอุปกรณ์" panel. It follows the
current PACT green/earth visual system rather than introducing a new theme. The header shows:

- API connectivity independently from individual sensor readiness;
- the latest `createdAt` converted to Asia/Bangkok time;
- a manual refresh action.

The panel displays the upstream values in compact cards:

| Card | Display |
|---|---|
| Water | `waterOffset` mm, `waterDepth` mm, and derived cm only when depth is non-zero |
| Air | `temperature` °C and `humidity` % |
| Pressure | `pressure` hPa |
| Methane | `methane` ppm and a supplementary-only label |
| Carbon dioxide | `carbonDioxide` ppm and a supplementary-only label |
| Soil | `soilMoisture` % and optional raw value |
| Battery | `batteryPercentage` % and `batteryVoltage` mV |
| Device | raw `status` and `error` codes until their enum meanings are documented |

A zero value is still printed as `0`; its card receives a neutral "รอข้อมูลจากเซนเซอร์" state.
A non-zero value receives a "กำลังส่งข้อมูล" state. The UI must not label zero as a network error
and must not invent a normal/abnormal interpretation for undocumented `status` codes.

The live request runs on initial load, manual refresh, and every 60 seconds. This avoids forwarding
the dashboard's current five-second polling rate to an upstream device that publishes roughly
every five minutes. An in-flight guard prevents overlapping refreshes.

## Testing

Backend tests cover the telemetry client and route boundary:

- sends the bearer header server-side and requests `limit=1`;
- never exposes the token in successful or failed responses;
- preserves zero-valued fields;
- rejects unowned plots before contacting the upstream API;
- reports missing configuration and upstream failures with the defined statuses.

Frontend pure-function tests cover:

- zero remains visible and receives the waiting state;
- non-zero receives the reporting state;
- water offset/depth convert from millimetres to centimetres correctly;
- zero water depth produces no derived water level;
- timestamps render in Thailand time.

The normal mock-server test suite and frontend build must remain green. A manual smoke test uses
the real device through the server route, verifies that no bearer token appears in browser network
requests, and confirms that disabling a sensor changes only that sensor card.

## Out of Scope

- Replacing Better Auth with the telemetry API's static token.
- Replacing the mock-server domain logic or database.
- Importing live readings into `Telemetry`.
- Using CH4 or CO2 readings in credit calculations.
- Decoding `status` or `error` without a backend/firmware enum contract.
- Treating a zero reading as measured physical zero.
