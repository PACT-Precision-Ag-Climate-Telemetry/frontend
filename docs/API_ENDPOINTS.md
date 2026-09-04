# API Endpoints — สิ่งที่ backend ต้องมี (สำหรับเพื่อน)

> ตรวจสอบกับ swagger จริงของเพื่อน (`PACT-Precision-Ag-Climate-Telemetry/backend/swagger.yaml`) ล่าสุด
> เมื่อ 2026-07-26 เอกสารนี้รวม "ของเดิมที่มีอยู่แล้ว" + "ของใหม่ที่ต้องสร้างเพิ่ม" + สูตรคำนวณเครดิต
> ไว้ในไฟล์เดียวทั้งหมด (แทนที่ `CREDIT_API_CONTRACT.md` เดิม — ไฟล์นั้นลบไปแล้วเพื่อไม่ให้สับสน)
>
> Convention: auth = Better Auth session cookie, field = camelCase, response = `{ "data": ... }` (GET)
> หรือ `{ "message": ... }` (mutation), prefix `/v1/...`

---

## ส่วนที่ 1: มีอยู่แล้ว ใช้ได้เลย ไม่ต้องแก้

ยืนยันตรงกับ swagger จริงของเพื่อนแล้ว — endpoint กลุ่มนี้ frontend เรียกใช้ตรงๆ ได้:

- `GET/POST /api/auth/{authPath}` — Better Auth proxy
- `GET /v1/user` — ข้อมูล user ที่ login อยู่
- `GET /v1/user/sessions`, `DELETE /v1/user/sessions/{sessionId}`
- `GET /v1/user/devices` — device ที่ผูกกับ user นี้แล้ว
- `GET /v1/user/devices/{deviceId}` — device เดียว + `latestTelemetry`
- `POST /v1/user/devices/{deviceId}/link` — ผูก device กับ user (409 ถ้าเคยผูกกับคนอื่นแล้ว)
- `DELETE /v1/user/devices/{deviceId}/link` — ถอด device
- `GET /v1/user/telemetry/latest`, `GET /v1/user/devices/{deviceId}/telemetry`

**Schema `Device` ปัจจุบัน:** `id, modelName, version, latitude, longitude, mcc, mnc, createdAt, updatedAt`
**Schema `UserDeviceLink`:** `id, userId, deviceId, createdAt, updatedAt` (ความเป็นเจ้าของอยู่ตรงนี้เท่านั้น
`Device` เองไม่มี field owner)

---

## ส่วนที่ 2: ต้องเพิ่ม field ใน schema — `Device.sensorOffsetCm`

**ยังไม่มีเลยในระบบเพื่อน** (grep ทั้ง swagger หาคำว่า "offset" ไม่เจอ) ต้องเพิ่ม:

```
sensorOffsetCm: Float, default 15.0
```

**ทำไมสำคัญ:** สูตรระดับน้ำคือ `water_level_cm = sensor_offset_cm − measured_distance_cm` — ค่านี้คือ
ระยะจากหน้าเซนเซอร์ถึงผิวดิน บันทึกครั้งเดียวตอนติดตั้งท่อ (มาตรฐาน IRRI = 15.0) ถ้าไม่เก็บแยกต่อ device
ทุกแปลงจะต้องใช้ค่าเดียวกันหมด ทั้งที่หน้างานจริงแต่ละแปลงเจาะท่อ/วางเซนเซอร์สูงต่ำไม่เท่ากัน ถ้า device
ไหนไม่มีค่านี้ ให้ fallback เป็น 15.0 พร้อม log warning (ไม่ใช่ปล่อยเงียบ)

---

## ส่วนที่ 3: Endpoints ใหม่ที่ต้องสร้าง — Plots

### `POST /v1/plots`
สร้างแปลง + baseline — `farmerUserId` มาจาก session เท่านั้น ห้ามรับจาก body

Body:
```json
{
  "plotName": "แปลงนาของสมชาย",
  "areaRai": 15,
  "riceVariety": "กข43",
  "plantingMethod": "transplant",
  "waterSource": "irr",
  "strawManagement": "plow_under",
  "fertilizerType": "chemical",
  "fertilizerAmountKgPerRai": 150,
  "baselineWaterMgmt": "multiple_drainage",
  "baselinePreSeasonWater": "flood_gt_30d",
  "baselineOrganicMaterial": "plow_under_lt_30d"
}
```

Enums:
- `plantingMethod`: `transplant` | `direct`
- `waterSource`: `irr` | `rain` | `pump`
- `strawManagement`: `burn` | `plow_under` | `remove` | `soak_in_water`
- `baselineWaterMgmt`: `continuous_flooding` | `single_drainage` | `multiple_drainage`
- `baselinePreSeasonWater`: `flood_gt_30d` | `no_flood_lt_180d_or_short` | `no_flood_gt_180d` | `no_flood_gt_365d_or_rotation`
- `baselineOrganicMaterial`: `none` | `plow_under_lt_30d` | `plow_under_gt_30d` | `green_manure` | `farm_manure` | `compost`

Response (201):
```json
{ "data": { "id": "plot-id", "farmerUserId": "user-id", "deviceId": null, "plotName": "แปลงนาของสมชาย", "areaRai": 15, "riceVariety": "กข43", "status": "pending", "createdAt": "2026-07-24T10:00:00.000Z" } }
```

### `GET /v1/plots`
รายการแปลงของ user ปัจจุบัน

`{ "data": [{ "id", "plotName", "areaRai", "riceVariety", "status", "deviceId" }] }`

### `GET /v1/plots/:plotId/credit-estimate`
ประมาณเครดิต — สูตรอยู่ที่ส่วนที่ 5 ด้านล่าง

```json
{
  "data": {
    "plotId": "plot-id", "areaRai": 15,
    "estimatedTco2ePerYear": 9.0, "estimatedTco2ePerSeason": 4.5, "carbonCreditsPerSeason": 3.83,
    "details": { "waterManagementCategory": "multiple_drainage", "sfw": 0.55, "sfp": 1.00, "sfo": 0.81 },
    "isRoughEstimate": true,
    "disclaimer": "ค่าประมาณเบื้องต้นจากข้อมูลการจัดการน้ำที่ผ่านมา ยังไม่หักลบการปล่อยจริงจากฤดูปัจจุบันหรือปุ๋ยไนโตรเจน (N2O) ตัวเลขจริงจะคำนวณเมื่อสิ้นสุดฤดูกาล"
  }
}
```

### `POST /v1/plots/:plotId/confirm`
ผูก device + สร้าง season ตอนเกษตรกรกรอกรหัสอุปกรณ์เอง (ตัดสินใจแล้วว่า user กรอกเอง ไม่มี auto-list ให้เลือก)
frontend เรียก **2 ขั้นตอนแยกกัน**:

1. `POST /v1/user/devices/{deviceId}/link` (มีอยู่แล้ว ส่วนที่ 1) — ผูก device กับ user ก่อน
2. `POST /v1/plots/:plotId/confirm` (endpoint ใหม่นี้) — ตรวจว่า `UserDeviceLink(userId, deviceId)` มีอยู่
   จริงแล้ว (จาก step 1) แล้ว bind `plot.deviceId` + สร้าง `Season` ใหม่ **ไม่ต้อง self-claim ซ้ำ**

Body: `{ "deviceId": "device-id", "seasonName": "นาปี 2569 - สมชาย", "fertilizerNKgPerRai": 37.5 }`

`fertilizerNKgPerRai` (ไนโตรเจนที่ใช้ฤดูนี้ กก./ไร่, optional) — ใช้คำนวณ N2O ตอนจบฤดู (ส่วนที่ 5) ต้อง
validate เป็นตัวเลขจำกัดขอบเขต (`0 ≤ x ≤ 200`) ไม่งั้นค่าติดลบจะไปพองเครดิตปลอมๆ ได้

**สำคัญ:** ถ้าเรียกซ้ำ (เช่น farmer กด submit ซ้ำเพราะ network ล้มเหลวรอบก่อน) ต้องเช็คว่า plot นี้มี
season ที่ยังไม่ finalize อยู่แล้วหรือไม่ก่อนสร้างใหม่ — ถ้ามี ให้ reuse/update แทนการสร้าง `Season` ซ้ำซ้อน
(ไม่งั้นจะ reset การนับรอบ AWD ทั้งหมดของ season เดิมโดยไม่ตั้งใจ)

```json
{ "message": "ยืนยันแปลงนาสำเร็จ", "data": { "plotId": "plot-id", "seasonId": "season-id", "deviceId": "device-id" } }
```

Errors: `404` ไม่พบ device / `400` device ยังไม่ได้ผูกกับ user คนนี้ (ยังไม่เรียก step 1) / `400` device
ถูกผูกกับแปลงอื่นแล้ว (unique constraint บน `plot.deviceId`)

### `GET /v1/plots/:plotId/dashboard`
Dashboard aggregate — poll ทุก 5 วิ — **endpoint สำคัญที่สุด**

```json
{
  "data": {
    "plotId": "plot-id", "plotName": "แปลงนาของสมชาย", "areaRai": 15, "riceVariety": "กข43",
    "seasonId": "season-id", "seasonName": "นาปี 2569 - สมชาย",
    "totalCreditTco2e": 2.86, "creditCalculationBasis": "awd_water_category",
    "creditIsInternalApproximation": true,
    "creditDisclaimer": "ตัวเลขนี้เป็นค่าประมาณภายในจากข้อมูล AWD ที่ตรวจพบจริง ยังไม่ใช่ตัวเลขเครดิตที่ยื่นต่อ TGO อย่างเป็นทางการ",
    "awd": {
      "currentPhase": "drying", "waterLevelCm": -8.5, "sensorOffsetCm": 15.0,
      "waterLevelDataQuality": "confirmed", "distanceToAwdThresholdCm": 6.5,
      "statusLabel": "กำลังแห้ง รอถึงเกณฑ์ AWD", "statusColor": "yellow",
      "thresholdsCm": { "floodMax": 5, "soilSurface": 0, "awdTarget": -15, "criticalDry": -20 }
    },
    "gas": { "co2Ppm": 412, "ch4Ppm": 2.4, "isSupplementaryOnly": true, "disclaimer": "ข้อมูลตรวจวัดเสริมเพื่อติดตามผล ไม่ใช่ค่าที่ใช้คำนวณคาร์บอนเครดิตอย่างเป็นทางการ" },
    "soil": { "moisturePct": 68, "status": "normal" },
    "chartWater7d": [{ "label": "07-17", "value": 3.2 }],
    "chartGas7d": [{ "label": "07-17", "value": 2.4 }],
    "chartCo2_7d": [{ "label": "07-17", "value": 412 }],
    "alerts": [],
    "lastUpdated": "2026-07-24T15:30:00.000Z"
  }
}
```

`totalCreditTco2e` ตอนนี้**คำนวณจริงแล้ว** (mock server implement เสร็จแล้ว, ดูสูตรเต็มที่ส่วนที่ 5):
ระหว่างฤดู (ยังไม่เก็บเกี่ยว) คำนวณสดทุกครั้งที่เรียก จาก AWD cycle ที่ตรวจพบจนถึงตอนนั้น — พอบันทึก
milestone "harvest" แล้ว ค่าจะถูกคำนวณครั้งสุดท้ายแล้ว "แช่แข็ง" ไว้ถาวร (ไม่คำนวณซ้ำอีก)

**ต้อง floor ที่ 0 เสมอ** (`Math.max(0, ...)`) — ห้ามส่งค่าติดลบให้ farmer เห็น (จะแปลงเป็นบาทติดลบ
ในหน้า dashboard ซึ่งดูเหมือนเกษตรกรติดหนี้ ทั้งที่จริงคือแค่ยังไม่มีข้อมูลพอที่จะพิสูจน์ว่าทำ AWD จริง)

กฎบังคับ:
- `totalCreditTco2e` มาจาก `awd`/water-management-category เท่านั้น — **ห้าม**คำนวณจาก `gas.ch4Ppm`/`gas.co2Ppm`
- `thresholdsCm` (รวม `awdTarget`) ต้องมาจาก response นี้เสมอ — frontend ไม่ hardcode
- `awd.sensorOffsetCm` ต้องมาจาก `device.sensorOffsetCm` จริง (ส่วนที่ 2)
- `creditIsInternalApproximation`/`creditDisclaimer` ต้องมาด้วยเสมอ (เหมือน `gas.disclaimer`) — ห้าม
  นำเสนอเป็นตัวเลขที่ยื่น TGO ได้จริง

### `GET /v1/plots/:plotId/awd-cycles`
ประวัติรอบ AWD: `{ "data": [{ "id", "cycleNumber", "phase", "startTime", "endTime", "waterManagementCategory", "sfWApplied", "status", "dataQualityCoveragePct" }] }`

---

## ส่วนที่ 4: Endpoints ใหม่ที่ต้องสร้าง — Seasons, Milestones, Admin

### `GET /v1/seasons/:seasonId/milestones`
ประวัติ milestones เรียงใหม่→เก่า

### `POST /v1/seasons/:seasonId/milestones/record`
บันทึก milestone. Body: `{ "milestoneType": "tillering", "recordedDate": "2026-07-24T10:00:00.000Z" }`
`milestoneType`: `seedling` | `tillering` | `booting` | `heading` | `harvest`
Backend ดึง `co2Ppm`/`ch4Ppm`/`soilMoisturePct`/`waterLevelCm` ล่าสุดของ device มาใส่อัตโนมัติ

**เมื่อ `milestoneType === 'harvest'`:** ต้อง trigger การคำนวณเครดิตจริงครั้งสุดท้าย (ส่วนที่ 5) แล้ว
"แช่แข็ง" ไว้ที่ `season` (`finalCreditTco2e`, `finalizedAt`, `status='completed'`) — ต้อง idempotent
(เรียกซ้ำแล้วไม่คำนวณซ้ำ ไม่สร้างข้อมูลซ้ำ)

**ต้องเช็ค ownership ก่อนเสมอ:** endpoint นี้ต้องยืนยันว่า `season` เป็นของ `plot` ที่ผู้ใช้คนนี้เป็นเจ้าของ
จริง (`plot.farmerUserId === req.userId`) ก่อนบันทึกอะไรทั้งสิ้น — โดยเฉพาะ `harvest` ที่ตอนนี้เป็น
action ที่ **แก้กลับไม่ได้** (แช่แข็งเครดิตถาวร) ถ้าไม่เช็คจะมีคนไปกด harvest ให้ season ของคนอื่นได้

### Admin — **ยังไม่มีอยู่จริงเลย ต้องสร้างใหม่ทั้งหมด**

ตรวจ swagger แล้วไม่มี path ไหนขึ้นต้นด้วย `/v1/admin` เลยสักตัว ต้องสร้างใหม่ 3 endpoint:

**`GET /v1/admin/users`**
`{ "data": [{ "id", "name", "email", "role", "banned", "createdAt" }] }` — เฉพาะ role !== admin

**`GET /v1/admin/devices`**
**สำคัญ:** `Device` ไม่มี field owner (ส่วนที่ 1) endpoint นี้ต้อง join กับ `UserDeviceLink` → `User` แล้ว
แนบ `ownerName`/`ownerEmail` ให้ด้วย ไม่งั้นแอดมินดูไม่ออกว่า device ไหนเป็นของใคร:
```json
{ "data": [{ "id", "modelName", "version", "latitude", "longitude", "mcc", "mnc", "ownerName": "สมชาย ใจดี", "ownerEmail": "somchai@example.com", "createdAt", "updatedAt" }] }
```
(`ownerName`/`ownerEmail` เป็น `null` ถ้ายังไม่มีใครผูก)

**`GET /v1/admin/telemetry`**
Query: `skip`, `limit` (default 50, max 500), `deviceId?` — ข้าม ownership check เพราะเป็น admin

---

## ส่วนที่ 5: สูตรคำนวณเครดิต (verified กับ mock server แล้ว)

**หลักการ:** ห้ามใช้ `ch4Ppm`/`co2Ppm` จาก sensor คำนวณเครดิตเด็ดขาด — เครดิตคำนวณจาก **หมวดหมู่การ
จัดการน้ำ** เท่านั้น ผ่านสูตร IPCC Tier 1 (มาตรฐาน T-VER-P-METH-13-08)

### ค่าคงที่

```
EC_B = 0.1952   // kgCH4/rai/day, baseline emission factor

SFW: continuous_flooding=1.00, single_drainage=0.71, multiple_drainage=0.55 (=AWD)
SFP: flood_gt_30d=2.41, no_flood_lt_180d_or_short=1.00, no_flood_gt_180d=0.89, no_flood_gt_365d_or_rotation=0.59
CFOA: none=0, plow_under_lt_30d=1.00, plow_under_gt_30d=0.19, green_manure=0.45, farm_manure=0.21, compost=0.17

GWP_CH4 = 27       // IPCC AR6 default — ยังไม่ใช่ค่าที่ อบก. ประกาศทางการ ต้องยืนยันภายหลัง
SEASON_DAYS = 120  // สมมติฐานความยาวฤดูปลูกเฉลี่ย — ยังไม่ได้มาจากวันที่ปลูกจริงต่อฤดู
Ud = 0.15          // ตัวลดความไม่แน่นอน (uncertainty deduction) 15%
```

### ขั้นตอนคำนวณ

```
sfw = SFW[waterMgmtKey] ?? SFW.continuous_flooding
sfp = SFP[preSeasonWaterKey] ?? SFP.no_flood_lt_180d_or_short

cfoa = CFOA[organicMaterialKey] ?? 0
sfo  = cfoa === 0 ? 1 : (1 + roaKgPerRai * 0.00625 * cfoa) ^ 0.59

efCh4        = EC_B * sfw * sfp * sfo                 // kgCH4/rai/day
totalCh4Kg   = efCh4 * areaRai * SEASON_DAYS
tco2ePerSeason         = totalCh4Kg * GWP_CH4 / 1000
estimatedTco2ePerYear  = tco2ePerSeason * 2
carbonCreditsPerSeason = tco2ePerSeason * (1 - Ud)     // = tco2ePerSeason * 0.85
```

`roaKgPerRai` (อัตราการใส่วัสดุอินทรีย์) ยังไม่มี field เฉพาะใน schema — mock server ใช้
`fertilizerAmountKgPerRai` เป็น proxy ชั่วคราว ควรออกแบบ field แยกให้ถูกต้อง ไม่ผูกกับปุ๋ยเคมีปนกัน

### ⚠️ `/credit-estimate` คือ "ค่าประมาณล่วงหน้า" ไม่ใช่เครดิตจริง — แยกจาก `dashboard.totalCreditTco2e`

สูตรข้างบน (`/credit-estimate`) คำนวณจาก **baseline เพียงอย่างเดียว** — เป็นการคาดการณ์ล่วงหน้าตอน
สมัคร ไม่ใช่ผลจริงจากฤดูกาลนั้น หลักการคำนวณเครดิตจริงคือ:

```
ER = (Baseline - Project - N2O) × (1 - Ud)
```

`dashboard.totalCreditTco2e` implement ตามหลักการนี้แล้ว (mock server, ดู
`docs/superpowers/specs/2026-07-26-real-season-credit-calculation-design.md` สำหรับ design เต็ม) — มี
เครดิต 2 ระดับที่ต้องแยกกันชัด:

| | สถานะ | คำนวณจาก |
|---|---|---|
| 1. ค่าประมาณล่วงหน้า (`/credit-estimate`) | ทำแล้ว | Baseline อย่างเดียว, ไม่มี N2O, ไม่มี Project จริง |
| 2. เครดิตจริงสิ้นสุดฤดู (`dashboard.totalCreditTco2e`) | **ทำแล้ว** | Baseline − Project (จาก AWD cycle จริงตลอดฤดู) − N2O |

Response ของ `/credit-estimate` ต้องมี `isRoughEstimate: true` และ `disclaimer` เสมอ (ดูตัวอย่างส่วนที่ 3)
Response ของ `dashboard` ต้องมี `creditIsInternalApproximation: true` และ `creditDisclaimer` เสมอเช่นกัน

**Project (ระดับ 2) คำนวณยังไง:** ดึง telemetry ทั้งฤดู (`Season.seedDate` ถึงตอนนี้/ถึงวัน harvest) มา
"ตัดรอบ AWD" — นับจำนวนครั้งที่ระดับน้ำลงต่ำกว่า `awdTarget` (-15ซม.) 2 ค่าติดกัน (กัน sensor noise) แล้ว
กลับขึ้นมาขังน้ำเหนือ `soilSurface` (0ซม.) 2 ค่าติดกันอีกครั้ง (ปิดรอบสมบูรณ์) จำนวนรอบที่ปิดสมบูรณ์
จัดหมวดหมู่ทั้งฤดูเป็น 1 ค่า (เหมือน baseline): 0 รอบ = `continuous_flooding`, 1 รอบ = `single_drainage`,
2+ รอบ = `multiple_drainage` แล้วใช้หมวดหมู่นี้แทน `baselineWaterMgmt` ในสูตรเดียวกันด้านบน (SFP/SFo ใช้
ค่า baseline เดิมทั้งคู่) เพื่อได้ `Project_tco2e` มาหักลบกับ `Baseline_tco2e`

**N2O:**
```
N2O_tco2e = fertilizerNKgPerRai × 0.46(สมมติ% ไนโตรเจนปุ๋ยยูเรีย) × areaRai × EF1(0.003) × 44/28 × GWP_N2O(273) / 1000
```
`EF1=0.003` (kgN2O-N/kgN, IPCC 2019 Refinement นาข้าว) และ `GWP_N2O=273` (IPCC AR6) เป็น default ที่
**ยังไม่ยืนยันกับ TGO** เหมือน `GWP_CH4` — ต้องระบุเป็นข้อจำกัดตรงๆ เวลายื่นเอกสารให้ TGO ไม่ใช่นำเสนอเป็น
ค่าจริง `fertilizerNKgPerRai` มาจาก `POST /confirm` (ส่วนที่ 3) — ต้อง validate เป็น `0 ≤ x ≤ 200`

**สำคัญ — ผลลัพธ์สุดท้ายต้อง floor ที่ 0 เสมอ** (`Math.max(0, totalCreditTco2e)`) ทั้งค่า live (ระหว่างฤดู)
และค่า frozen (หลังเก็บเกี่ยว) — ไม่งั้น farmer จะเห็นเครดิตติดลบ (แปลงเป็นบาทติดลบในหน้า dashboard)

---

## ส่วนที่ 6: ยังไม่ยืนยัน / ต้องคุยเพิ่ม

- ความหมาย `Telemetry.status` (swagger จริงบอก `type: string, format: binary` — mock ใช้ string `"[1]"`)
  ยังไม่ใช้ใน response ไหนข้างบน ต้องตกลง encoding ให้ตรงกันถ้าจะใช้จริง

## ส่วนนี้ไม่ต้องสน เป็นส่วนเอกสาร
- ค่า `GWP_CH4 = 27`, `GWP_N2O = 273`, `EF1 = 0.003` ต้องยืนยันกับค่าที่ อบก. ประกาศใช้จริงสำหรับ T-VER
- `SEASON_DAYS = 120` (ใช้เฉพาะ `/credit-estimate` ตอนยังไม่รู้ความยาวฤดูจริง) ระดับ 2 (`dashboard`) ใช้
  วันจริงจาก `seedDate` แล้ว ไม่ใช้ค่าคงที่นี้
- สมมติฐาน `chemicalNPercent = 0.46` (ปุ๋ยเคมีเป็นยูเรีย 46-0-0) — เกษตรกรอาจใช้สูตรปุ๋ยอื่น
- `SFP`/`SFo` ของฤดูปัจจุบัน (ระดับ 2) ใช้ค่า baseline เดิมทั้งคู่ — ยังไม่มีจุดเก็บข้อมูลว่าฤดูนี้ต่างจาก
  baseline ในสองมิตินี้หรือไม่ ถ้าต้องการแม่นขึ้นอีกต้องเก็บข้อมูลเพิ่มเป็น sub-project ถัดไป
- ระดับ 2 เป็น "ค่าประมาณดีขึ้น" ระดับ internal เท่านั้น ไม่ใช่ระดับยื่น TGO — ดู
  `docs/superpowers/specs/2026-07-26-real-season-credit-calculation-design.md` สำหรับรายละเอียด/ข้อจำกัด
