# XGBoost Water-Level Training Scaffold — Design

**Date:** 2026-09-11  
**Status:** Approved for planning  
**Scope:** Offline Python training scaffold only; no dashboard or backend integration

## Goal

Add a reproducible Python command-line pipeline that downloads a device's telemetry, constructs a
time-series dataset, trains an XGBoost regressor to predict field water level 60 minutes ahead, and
reports honest validation metrics. The first version is scaffolding: it must be ready for usable
water readings later, but it must refuse to train on the current device data because every
`waterDepth` value is zero.

The predicted quantity is **water level relative to the soil surface in centimetres**, not water
volume. Telemetry contains a sensor-to-water distance rather than enough information to calculate a
volume. The conversion follows the project's sign convention:

```text
water_level_cm = (waterOffset_mm - waterDepth_mm) / 10
positive = standing water above the soil surface
negative = water below the soil surface
```

## Constraints

1. The model and its output are supplementary only and must never enter the carbon-credit
   calculation.
2. CH4 and CO2 readings are not model features. They are ambient concentrations, are unnecessary
   for predicting water level, and can introduce spurious correlations.
3. The bearer token is read from `PACT_TELEMETRY_API_TOKEN`; it is never stored in source, logs,
   model metadata, or command examples.
4. Data splitting is chronological. Random shuffling would leak future conditions into training.
5. Model quality is always compared with a persistence baseline that predicts the future water
   level as equal to the current water level.
6. A model artifact is not written when input validation fails or when the model does not beat the
   baseline MAE on the holdout set.
7. This scaffold does not replace the existing deterministic three-day forecast in
   `mock-server/src/forecast.js`.

## Current Data Finding

The live device `TES-MBO-7ovI` currently has 1,997 readings from 2026-09-03T12:53:35Z through
2026-09-10T19:18:34Z, normally five minutes apart. `waterOffset` is always 150 and `waterDepth` is
always zero. There is therefore no valid water-level target and no variance for a regressor to
learn. The command must terminate with a data-quality error for this dataset rather than produce a
constant-zero model.

## Chosen Approach

Use a small offline CLI package under `ml/`. A notebook was rejected because its hidden state makes
training runs difficult to reproduce. A long-running Python prediction service was rejected because
there is not yet a validated model worth serving and it would add deployment and API-contract work
outside the requested scaffold.

Files:

```text
ml/
  water_level_xgboost.py
  test_water_level_xgboost.py
  requirements.txt
  README.md
```

`water_level_xgboost.py` contains importable pure functions as well as a thin CLI entry point. Tests
use Python's built-in `unittest` so the only runtime dependencies are the data/ML libraries.

## Command-Line Contract

Example:

```powershell
$env:PACT_TELEMETRY_API_TOKEN = "<token>"
python ml/water_level_xgboost.py `
  --base-url https://api.pact.in.th `
  --device-id TES-MBO-7ovI `
  --from 2026-09-03T00:00:00Z `
  --to 2026-09-12T00:00:00Z `
  --horizon-minutes 60 `
  --model-output ml/artifacts/water-level-xgb.joblib
```

CLI arguments:

| Argument | Default | Purpose |
|---|---:|---|
| `--base-url` | `https://api.pact.in.th` | Telemetry API origin |
| `--device-id` | required | Device to train for |
| `--from` | required | Inclusive ISO-8601 start time |
| `--to` | required | Inclusive ISO-8601 end time |
| `--horizon-minutes` | `60` | Forecast horizon; must be a positive multiple of five |
| `--model-output` | `ml/artifacts/water-level-xgb.joblib` | Artifact path, written only after quality gates pass |

The command exits non-zero for configuration, API, schema, data-quality, and training failures. It
prints a compact JSON summary on success so a future backend job can consume it without scraping
human prose.

## Telemetry Retrieval

Call:

```http
GET /telemetry/devices/{deviceId}?from=...&to=...&limit=1000&offset=...&order=asc
Authorization: Bearer <token>
```

The API caps `limit` at 1,000. Retrieval continues by increasing `offset` until a page contains
fewer than 1,000 readings. Each response must contain a `readings` array. HTTP errors, malformed
JSON, and missing arrays become concise exceptions that do not include request headers or the token.

Duplicate timestamps are collapsed by keeping the last reading after ascending sort.

## Dataset and Features

### Target

At timestamp `t`, the target is `water_level_cm` at `t + horizon`. For the default one-hour horizon
and five-minute grid, this is a 12-step shift.

Rows with non-numeric or non-positive `waterDepth`, missing `waterOffset`, or non-finite derived
water level are invalid. `waterDepth == 0` is treated as a missing sensor measurement, matching the
frontend's current `deriveWaterLevelCm` behaviour.

### Input features

Only information available at or before `t` is used:

- current `water_level_cm`;
- water-level lags at 5, 10, 15, 30, and 60 minutes;
- water-level rolling mean, standard deviation, minimum, maximum, and rate of change over the
  trailing hour;
- current `temperature` and `humidity`;
- current `soilMoisture` and `soilMoistureRaw`;
- cyclical local-time features: sine/cosine of hour of day and day of week, using Asia/Bangkok.

`pressure` is eligible only when it contains finite, non-zero variation; otherwise it is dropped.
The same variance rule applies to optional environmental features so a dead sensor does not become
a misleading constant column.

Fields used for validation rather than prediction:

- `status` and `error` identify unhealthy rows;
- `batteryPercentage` and `batteryVoltage` are included in the data-quality report;
- `waterOffset` is used in target conversion, not as a predictive feature;
- `id` and `deviceId` are identifiers only.

Explicitly excluded: `methane`, `methaneRaw`, and `carbonDioxide`.

### Time grid and gaps

Readings are resampled to a five-minute grid. Environmental features may be forward-filled across a
single missing interval. Water level is never interpolated. Lag/target rows crossing a longer gap
remain missing and are dropped, ensuring that a nominal 60-minute target is actually 60 minutes
ahead rather than merely 12 records ahead.

## Validation Gates

Training stops before fitting when any of these conditions holds:

- fewer than 200 raw readings;
- fewer than 100 complete supervised rows after feature construction;
- fewer than two valid water depths;
- fewer than two distinct derived target values;
- every valid target has effectively zero variance;
- timestamps do not cover at least twice the requested horizon.

The error identifies the failing condition and reports counts/ranges, but never dumps full rows.

## Training and Evaluation

The oldest 80% of supervised rows form the training set and the newest 20% form the holdout set.
The boundary is not shuffled. Preprocessing and `XGBRegressor` are stored together as a
scikit-learn pipeline so training and inference apply identical column handling.

Initial conservative estimator configuration:

```text
n_estimators=300
max_depth=4
learning_rate=0.05
subsample=0.8
colsample_bytree=0.8
objective=reg:squarederror
random_state=42
n_jobs=1
```

No hyperparameter search is included in the scaffold. With only a short time span, tuning on the
same holdout set would overstate quality.

Report these holdout metrics for both XGBoost and persistence baseline:

- MAE in centimetres;
- RMSE in centimetres;
- R-squared for XGBoost, reported as `null` when undefined;
- row counts and train/test time boundaries.

The artifact is saved only when XGBoost MAE is strictly lower than baseline MAE. Artifact metadata
contains the device ID, target formula, feature names, horizon, training range, library versions,
and metrics. It contains no bearer token and no raw telemetry rows.

## Error Handling

| Failure | Behaviour |
|---|---|
| Token absent | Exit with configuration error before any request |
| API 401/403 | Exit with authentication error without printing token |
| API validation error | Show status and sanitized response message |
| Empty date range | Exit with data-quality error |
| Required telemetry field absent | Name the missing field and exit |
| Current all-zero water data | Explain that no valid water target exists and do not fit/save |
| Model worse than persistence | Print metrics, exit without artifact |
| Output directory absent | Create only the requested artifact's parent directory after all quality gates pass |

## Tests

`test_water_level_xgboost.py` covers pure behaviour without calling the live API:

1. paginated fetching uses `limit=1000`, advances `offset`, and preserves ascending order;
2. water-level conversion follows the sign convention;
3. zero/non-numeric water depth becomes invalid;
4. target alignment is exactly 60 minutes on a five-minute grid;
5. lag and rolling features use no future values;
6. a gap longer than five minutes cannot create a false 60-minute training pair;
7. gas columns never appear in the feature list;
8. chronological split keeps every training timestamp before every test timestamp;
9. all-zero current device-style input fails before the estimator is called;
10. model artifacts are not written when validation or baseline gates fail.

Manual verification downloads the current device's data and confirms that the command exits with
the expected all-zero-water error while printing no secret.

## Out of Scope

- Dashboard or Express integration;
- scheduled retraining or a model registry;
- online prediction serving;
- forecast horizons beyond the CLI argument's local experiment;
- rainfall data, pump events, plot area, or crop-growth stage;
- water volume in litres or cubic metres;
- using forecasts to classify AWD seasons or calculate credits;
- replacing the deterministic forecast already shown to farmers.

The next step after sufficient real water variation is collected is to evaluate multiple
time-based folds across at least one full crop season, then decide whether an ML forecast improves
on the deterministic forecast enough to justify production integration.
