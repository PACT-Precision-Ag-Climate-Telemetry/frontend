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

Body: `{ "deviceId": "device-id", "seasonName": "นาปี 2569 - สมชาย" }`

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
    "totalCreditTco2e": 0, "creditCalculationBasis": "awd_water_category",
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
    "alerts": [],
    "lastUpdated": "2026-07-24T15:30:00.000Z"
  }
}
```

`totalCreditTco2e` ยังเป็น `0` ตอนนี้ตามการออกแบบปัจจุบัน — ดูส่วนที่ 5 ("เครดิตจริงสิ้นสุดฤดู" ยังไม่มี
design เลย เป็นงานถัดไปที่ต้อง scope แยก ไม่ใช่ bug)

กฎบังคับ:
- `totalCreditTco2e` มาจาก `awd`/water-management-category เท่านั้น — **ห้าม**คำนวณจาก `gas.ch4Ppm`/`gas.co2Ppm`
- `thresholdsCm` (รวม `awdTarget`) ต้องมาจาก response นี้เสมอ — frontend ไม่ hardcode
- `awd.sensorOffsetCm` ต้องมาจาก `device.sensorOffsetCm` จริง (ส่วนที่ 2)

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

### ⚠️ นี่คือ "ค่าประมาณ" ไม่ใช่เครดิตจริง

สูตรข้างบนคำนวณจาก **baseline เพียงอย่างเดียว** — หลักการคำนวณเครดิตจริงคือ:

```
ER = (Baseline - Project - N2O) × (1 - Ud)
```

ต้องมีค่า **Project** (ปริมาณปล่อยจริงที่วัดได้ตลอดฤดูกาล จากหมวดหมู่น้ำจริงทุก AWD cycle) มาหักลบกับ
Baseline — **ส่วนนี้ยังไม่มีการออกแบบ/implement เลยที่ไหน** ดังนั้นมีเครดิต 2 ระดับที่ต้องแยกกันชัด:

| | สถานะ | คำนวณจาก |
|---|---|---|
| 1. ค่าประมาณล่วงหน้า (`/credit-estimate`) | ทำแล้ว | Baseline อย่างเดียว, ไม่มี N2O, ไม่มี Project จริง |
| 2. เครดิตจริงสิ้นสุดฤดู (`dashboard.totalCreditTco2e`) | **ยังไม่มี design เลย** ปัจจุบัน hardcode `0` | Baseline − Project (จาก AWD cycle จริงตลอดฤดู) − N2O |

Response ของ `/credit-estimate` ต้องมี `isRoughEstimate: true` และ `disclaimer` เสมอ (ดูตัวอย่างส่วนที่ 3)

**N2O:** ยังไม่มีจุดเก็บข้อมูลปุ๋ยไนโตรเจนจริงจากเกษตรกร ใช้ default ไปก่อนได้ แต่ต้องระบุเป็นข้อจำกัดตรงๆ
เวลายื่นเอกสารให้ TGO ไม่ใช่นำเสนอเป็นค่าจริง

---

## ส่วนที่ 6: ยังไม่ยืนยัน / ต้องคุยเพิ่ม

- ความหมาย `Telemetry.status` (swagger จริงบอก `type: string, format: binary` — mock ใช้ string `"[1]"`)
  ยังไม่ใช้ใน response ไหนข้างบน ต้องตกลง encoding ให้ตรงกันถ้าจะใช้จริง
- ค่า `GWP_CH4 = 27` ต้องยืนยันกับค่าที่ อบก. ประกาศใช้จริงสำหรับ T-VER
- `SEASON_DAYS = 120` ควรพิจารณาคำนวณจาก `seedDate` ถึงวันเก็บเกี่ยวจริงแทนค่าคงที่
- ระดับ 2 "เครดิตจริงสิ้นสุดฤดู" (ส่วนที่ 5) — ยังไม่มี design เลย ต้องเปิด spec แยกต่างหากเมื่อพร้อม
