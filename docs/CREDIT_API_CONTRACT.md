# Credit Calculation API — Contract for Backend

> Endpoint ที่ frontend AgriCarbon ต้องเรียกสำหรับส่วนคำนวณคาร์บอนเครดิต (plot/season/AWD/credit)
> เพิ่มเติมจาก `API_ENDPOINTS.md` เดิม (auth/device/telemetry/admin — ใช้ของเดิมได้เลย ไม่ต้องแก้)
>
> รายละเอียดสูตร/ค่าคงที่: `docs/superpowers/specs/2026-07-24-credit-calculation-backend-design.md`
>
> Convention เดียวกับ `API_ENDPOINTS.md`: auth = Better Auth session cookie, field = camelCase,
> response = `{ "data": ... }` (GET) หรือ `{ "message": ... }` (mutation), prefix `/v1/user/...`

---

## 1. Plots

### `POST /v1/user/plots`
สร้างแปลง + baseline (เรียกตอน S4) — `farmerUserId` มาจาก session เท่านั้น ห้ามรับจาก body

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
  "seedMonth": 5,
  "seedYear": 2026,
  "baselineWaterMgmt": "multiple_drainage",
  "baselinePreSeasonWater": "flood_gt_30d",
  "baselineOrganicMaterial": "plow_under_lt_30d",
  "baselineFertilizer": { "chemicalKgPerRai": 50, "chemicalNPercent": 46, "organicKgPerRai": 0, "organicType": null }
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
{ "data": { "id": 1, "farmerUserId": "user-id", "deviceId": null, "plotName": "แปลงนาของสมชาย", "areaRai": 15, "riceVariety": "กข43", "status": "pending", "createdAt": "2026-07-24T10:00:00.000Z" } }
```

### `GET /v1/user/plots`
รายการแปลงของ user ปัจจุบัน (S5, S6, S8, SelectPlot)

`{ "data": [{ "id", "plotName", "areaRai", "riceVariety", "status", "deviceId" }] }`

### `GET /v1/user/plots/:plotId/credit-estimate`
ประมาณเครดิต (S4, S5)

```json
{ "data": { "plotId": 1, "areaRai": 15, "estimatedTco2ePerYear": 9.0, "estimatedTco2ePerSeason": 4.5, "carbonCreditsPerSeason": 2.5, "details": { "waterManagementCategory": "multiple_drainage", "sfw": 0.55, "sfp": 1.00, "sfo": 0.81 } } }
```

### `POST /v1/user/plots/:plotId/confirm`
ผูก device + สร้าง season (S5)

Body: `{ "deviceId": "device-id", "seasonName": "นาปี 2569 - สมชาย" }`

```json
{ "message": "ยืนยันแปลงนาสำเร็จ", "data": { "plotId": 1, "seasonId": 1, "deviceId": "device-id" } }
```
Errors: 404 ไม่พบ device / 400 device ถูกผูกแปลงอื่นแล้ว (unique constraint บน `plot.device_id`)

### `GET /v1/user/plots/:plotId/dashboard`
Dashboard aggregate — poll ทุก 5 วิ (S6, S7) — **endpoint สำคัญที่สุด**

```json
{
  "data": {
    "plotId": 1, "plotName": "แปลงนาของสมชาย", "areaRai": 15, "riceVariety": "กข43",
    "seasonId": 1, "seasonName": "นาปี 2569 - สมชาย",
    "totalCreditTco2e": 4.08, "creditCalculationBasis": "awd_water_category",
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
    "alerts": [{ "id": 1, "deviceId": "device-id", "alertType": "low_battery", "severity": "warning", "message": "แบตเตอรี่ต่ำ 15%", "isRead": false, "createdAt": "2026-07-24T10:00:00.000Z" }],
    "lastUpdated": "2026-07-24T15:30:00.000Z"
  }
}
```

กฎบังคับ (จาก `CLAUDE.md`):
- `totalCreditTco2e` มาจาก `awd`/water-management-category เท่านั้น — **ห้าม**คำนวณจาก `gas.ch4Ppm`/`gas.co2Ppm`
- `thresholdsCm` (รวม `awdTarget`) ต้องมาจาก response นี้เสมอ — frontend ไม่ hardcode
- ไม่มี `soilPh`/`soilEc`/`soilTempC`/`weather` — ฮาร์ดแวร์ไม่มีเซนเซอร์พวกนี้

### `GET /v1/user/plots/:plotId/awd-cycles`
ประวัติรอบ AWD (S6): `{ "data": [{ "id", "cycleNumber", "phase", "startTime", "endTime", "waterManagementCategory", "sfWApplied", "status", "dataQualityCoveragePct" }] }`

---

## 2. Seasons & Milestones

### `GET /v1/user/seasons/:seasonId/milestones`
ประวัติ milestones (S7) เรียงใหม่→เก่า

### `POST /v1/user/seasons/:seasonId/milestones/record`
บันทึก milestone (S7). Body: `{ "milestoneType": "tillering", "recordedDate": "2026-07-24T10:00:00.000Z" }`
`milestoneType`: `seedling` | `tillering` | `booting` | `heading` | `harvest`
Backend ดึง `co2Ppm`/`ch4Ppm`/`soilMoisturePct`/`waterLevelCm` ล่าสุดของ device มาใส่อัตโนมัติ

---

## 3. Admin

ไม่มี endpoint ใหม่ — Admin dashboard ใช้ `/v1/admin/users`, `/v1/admin/devices`,
`/v1/admin/telemetry*` ของ `API_ENDPOINTS.md` เดิมทั้งหมด (ตัด stat เครดิต/แปลง/ฤดูกาลออกจาก
Admin Overview)

---

## 4. ใช้ของเดิมได้เลย ไม่ต้องทำใหม่

Auth (`/api/auth/*`, `GET /user`), Device (`/v1/user/devices*`), Admin ทั้งหมด

---

## 5. ยังไม่ยืนยัน

- ความหมาย `telemetry_v1.status` — ยังไม่ใช้ในทุก response ข้างต้น
- ต้องเพิ่ม `device.sensor_offset_cm` ใน schema `device`
