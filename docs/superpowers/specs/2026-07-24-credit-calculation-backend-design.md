# Credit-Calculation Backend — เอกสารออกแบบ

สถานะ: อนุมัติแล้ว | วันที่: 2026-07-24 | API contract แยกไว้ที่ `docs/CREDIT_API_CONTRACT.md`

## 1. เป้าหมาย

Backend คำนวณคาร์บอนเครดิตของ AgriCarbon ตาม `CLAUDE.md` — จำแนกหมวดหมู่การจัดการน้ำจาก sensor
แล้วคำนวณเครดิตตาม **T-VER-P-METH-13-08** (Enhanced Good Practices in Paddy Rice Field)

**ไม่ใช่ scope ของเรา** (เพื่อนทำแล้วที่ `PACT-Precision-Ag-Climate-Telemetry/backend`): auth
(Better Auth), device registry, telemetry ingestion (RabbitMQ → `telemetry_v1`)

## 2. การเชื่อมต่อระบบ

เขียนเพิ่มใน repo เดียวกับเพื่อน (Express + Prisma + Postgres เดียวกัน) ไม่แยก service

**Contract:** RabbitMQ consumer ของเพื่อนเรียกฟังก์ชันนี้ทันทีหลัง insert `telemetry_v1`:

```ts
onTelemetryIngested(telemetry: {
  device_id: string
  water_level: number          // ระยะดิบจากเซนเซอร์ถึงผิวน้ำ, cm (§4)
  methane_level: number | null
  carbon_dioxide_level: number | null
  soil_moisture_level: number | null
  created_at: Date
})
```

## 3. Schema ที่ต้องเพิ่ม

เพิ่มจากที่มีอยู่แล้ว (`user`, `account`, `session`, `verification`, `device`, `user_device`,
`telemetry_v1`):

- **`device.sensor_offset_cm`** (float, default `15.0`, มาตรฐาน IRRI) — ไม่มีให้ default 15.0
  + log warning
- **`plot`** — `id, device_id (FK unique, 1:1), farmer_user_id (FK→user), plot_name, area_rai,
  rice_variety, planting_method, water_source, status, created_at` (ไม่มี lat/lng — อ่านจาก
  `device.latitude/longitude`)
- **`plot_baseline`** (หรือคอลัมน์ใน `plot`, ตัดสินใจตอน implementation) —
  `baseline_water_mgmt`, `baseline_pre_season_water`, `baseline_organic_material` (§6) —
  พฤติกรรมทำนาเดิมก่อนเข้าโครงการ ใช้คำนวณ BE
- **`season`** — `id, plot_id, season_name, seed_date, harvest_date, status, current_awd_phase,
  current_water_level_cm, straw_management, fertilizer_type, fertilizer_amount_kg_per_rai,
  created_at`
- **`awd_cycle`** — `id, plot_id, season_id, cycle_number, phase, start_time, end_time,
  min_water_level_cm, max_water_level_cm, water_management_category, sf_w_applied, status,
  data_quality_coverage_pct`
- **`milestone`**, **`credit_record`**/emission-daily, **`alert`** — รอออกแบบละเอียดใน
  implementation plan

## 4. การตีความค่าระดับน้ำ

`telemetry_v1.water_level` = **ระยะดิบ** จากเซนเซอร์ถึงผิวน้ำ ยังไม่แปลงเครื่องหมาย — backend
(ไม่ใช่ firmware) เป็นคนแปลง:

```
water_level_cm = device.sensor_offset_cm - telemetry.water_level
// + = น้ำท่วมเหนือผิวดิน, 0 = ผิวดิน, - = ต่ำกว่าผิวดิน (โซนตัดสิน AWD)
```

"น้ำแห้ง" = **10-15 ซม. ใต้ผิวดิน** (ช่วง ไม่ใช่ -15 ตายตัว) — ถ้าระบายไม่ถึง 10-15 ซม. ต้องใช้ SFw
ของ "ระบาย 1 ครั้ง" แทน "หลายครั้ง/AWD" (หลักความอนุรักษ์) — ต้องเขียนกฎนี้ในตรรกะจำแนกหมวดหมู่

`telemetry_v1.status` (array) — ถือเป็น sensor status flag ของเพื่อน ไม่ใช้ใน pipeline นี้ ไม่บล็อกงาน

## 5. Pipeline การคำนวณ

```
telemetry.water_level (ดิบ) → computeWaterLevelCm(raw, sensor_offset_cm) → water_level_cm
  → updateAwdCycle(plot, water_level_cm, timestamp)   [event-driven ทุก onTelemetryIngested]
  → เปิด/ปิด awd_cycle, อัปเดต season.current_*
  → classifyWaterManagementCategory(closedCycles) → water_management_category → SFw (§6)
```

สูตรเครดิต (ต่อฤดูกาล หรือ running estimate — รายละเอียดใน implementation plan):

```
EF_CH4,s,i = Ec,B × SFw × SFp × SFo
SFo = (1 + Σ(ROA_om × 0.00625 × CFOA_om))^0.59
CH4_SOIL,s,i = EF_CH4,s,i × A_s,i × L_s × 10⁻³ × GWP_CH4

BE_s = Σᵢ (CH4_SOIL,BL,s,i × CF) + N2O_SOIL,BL,s,i
PE_s = Σᵢ  CH4_SOIL,PJ,s,i         + N2O_SOIL,PJ,s,i

ER_y = (BE_y - PE_y - LE_y) × (1 - Ud)     // LE_y = 0, ไม่พิจารณาการรั่วไหล
```

`CF` คูณฝั่ง baseline เท่านั้น `SFw`/`SFp`/`SFo` คำนวณ 2 รอบ: จากประวัติทำนาเดิม (→BE) และจาก
ฤดูปัจจุบัน (→PE)

## 6. ค่าคงที่จาก T-VER-P-METH-13-08 (แนวทางที่ 3 / IPCC Tier 1)

ที่มา: PDF `T-VER-P-METH-13-08 Version 01` (25 ก.ย. 2567) — อ่านตรงจากไฟล์ ไม่ได้เดา

| พารามิเตอร์ | ค่า | ที่มา |
|---|---|---|
| CF (baseline เท่านั้น) | 0.89 | UNFCCC/FCCC/SBSTA/2015/L.13 |
| Ec,B (CH₄ ขังตลอด ไม่ใส่วัสดุอินทรีย์) | 0.1952 kgCH₄/ไร่/วัน | IPCC 2019 Vol.4 Ch.5 Table 5.11 |
| SFw: ต่อเนื่อง/ระบาย1ครั้ง/ระบายหลายครั้ง(AWD) | 1.00 / 0.71 / 0.55 | IPCC Table 5.12 (ตรงกับ CLAUDE.md) |
| SFp: ขัง>30วัน / ไม่ขัง<180วันหรือขังสั้น<30วัน / ไม่ขัง>180วัน / ไม่ขัง>365วันหรือสลับพืช | 2.41 / 1.00 / 0.89 / 0.59 | IPCC Table 5.13 |
| CFOA: ไถกลบ<30วัน/>30วัน/ปุ๋ยคอก/ปุ๋ยหมัก/ปุ๋ยพืชสด | 1.00 / 0.19 / 0.21 / 0.17 / 0.45 | IPCC Table 5.14 |
| Ud (แนวทางที่ 3) | 15% | ตายตัว |
| เกณฑ์น้ำแห้ง | 10-15 ซม. ใต้ผิวดิน | หน้า 26 |
| EF_N2O,Direct: ขังตลอด / ระบาย≥1ครั้ง | 0.003 / 0.005 ตัน N2O-N/ตัน N | IPCC Ch.11 Table 11.1 |
| Frac_GASF/GASM/EF_ATD/Frac_LEACH/EF_LEACH | 0.11/0.21/0.010/0.24/0.011 | IPCC Ch.11 Table 11.3 |

**N2O:** จะไม่ใช้ conservative default ตลอดไป — เพิ่มแบบสอบถามปุ๋ยจริง (§7) เพื่อคำนวณ M_SN/M_ON
ตามสูตรจริง ระหว่างที่ยังไม่มีข้อมูลนี้ ใช้ default ข้างต้นไปก่อน (เปิดเผยเป็นข้อจำกัด ไม่นำเสนอ
ราวกับวัดจริง ตาม CLAUDE.md)

## 7. หน้าจอ frontend ใหม่ — ประวัติทำนา (baseline history)

หน้าใหม่ (ไม่เลื่อนเลข S2/S3) route `/register/baseline` ระหว่าง S1 กับ S2:

```
Login → S1 → [ใหม่] ประวัติทำนา → S2 → S3 (เตรียมฤดูนี้) → S4 → S5 → S6...
```

`StepBar` เพิ่ม step `history` ("ประวัติทำนา") ระหว่าง `farmer`/`plot` ปรับ fill-bar เป็น 5 ขั้นตอน

Field (พฤติกรรมเดิม**ก่อน**เข้าโครงการ — ไม่ใช่แผนฤดูนี้):

| คำถาม | Component | ตัวเลือก |
|---|---|---|
| การจัดการน้ำระหว่างฤดู (เดิม) | ChipGrid 3 | ขังตลอดฤดู / ระบาย 1 ครั้ง / ระบายหลายครั้ง |
| การจัดการน้ำก่อนฤดู (เดิม) | ChipGrid/Dropdown 4 | ขัง>30วัน / ไม่ขัง<180วันหรือขังสั้น<30วัน / ไม่ขัง>180วัน / ไม่ขัง>365วันหรือสลับพืช |
| วัสดุอินทรีย์ปรับปรุงดิน (เดิม) | Dropdown+BottomSheet 6 | ไม่ใส่ / ไถกลบ<30วัน / ไถกลบ>30วัน / ปุ๋ยพืชสด / ปุ๋ยคอก / ปุ๋ยหมัก |

ใช้ component เดิมทั้งหมด (`Chip`/`ChipGrid`, `DropdownTrigger`+`BottomSheet`, `TopBar`, tip box)
คำตอบ map เป็น `SF_BL,w`/`SF_BL,p`/`SF_BL,o` (ตาราง §6) ส่งเป็น `baselineWaterMgmt`,
`baselinePreSeasonWater`, `baselineOrganicMaterial` ตอนสร้าง plot ที่ S4 (ดู `CREDIT_API_CONTRACT.md`)

### แบบสอบถามปุ๋ย (สำหรับ N2O จริง)

เก็บข้อมูลปุ๋ยไนโตรเจน 2 ชุด: พฤติกรรมเดิม (คู่กับหน้าประวัติทำนา) + ฤดูปัจจุบัน (คู่กับ S3)

| field | ใช้คำนวณ | หน่วย |
|---|---|---|
| ชนิด+ปริมาณปุ๋ยเคมี | `M_SN` | ตัน N ของปุ๋ยเคมีต่อไร่ |
| ชนิด+ปริมาณปุ๋ยอินทรีย์ | `M_ON` | ตัน N ของปุ๋ยอินทรีย์ต่อไร่ |

ถามเป็นหน่วยที่เกษตรกรตอบได้จริง (กก./ไร่) backend แปลงเป็นตัน N/ไร่เอง (ใช้ %N มาตรฐานต่อสูตรปุ๋ย)
ไม่ต้องรอฟีเจอร์นี้เสร็จก่อนเริ่มงานส่วนอื่น — ระหว่างนี้ใช้ `EF_N2O,Direct` default จาก §6

**หมายเหตุ:** `CLAUDE.md` เรียก S3 ว่า "baseline" ผิด — เนื้อหาจริงของ S3 คือข้อมูลฤดูปัจจุบัน
(project scenario) StepBar label "เตรียมนา" ถูกต้องอยู่แล้ว มีแค่ข้อความบรรยาย flow ใน
`CLAUDE.md` ที่ต้องแก้ให้พูดถึงหน้า baseline history ใหม่

## 8. Admin

ไม่มี endpoint/ตารางใหม่ฝั่งเรา — Admin dashboard ใช้ API ของเพื่อนล้วน (`/v1/admin/users`,
`/v1/admin/devices`, `/v1/admin/telemetry*`) ตัด stat เครดิต/แปลง/ฤดูกาลออกจาก Admin Overview

## 9. ประเด็นเปิด (ไม่บล็อกงาน)

1. `telemetry_v1.status` — ปล่อยผ่าน ถือเป็น sensor status flag ไม่ใช้ตอนนี้
2. `milestone`/`alert`/credit-record schema — รอ implementation plan
3. ไม่มี git repo ในโปรเจกต์นี้ (ผู้ใช้ปฏิเสธ `git init` ที่เสนอไว้ก่อนหน้า) — เอกสารนี้ไม่ได้ commit
