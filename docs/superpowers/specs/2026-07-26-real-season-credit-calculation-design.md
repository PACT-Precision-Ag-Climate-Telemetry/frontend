# เครดิตจริงสิ้นสุดฤดู (Real Season Credit Calculation) — Design

## เป้าหมาย

เติมเทอม **Project** ที่ขาดอยู่ในสูตร `ER = (Baseline − Project − N2O) × (1 − Ud)` ให้
`dashboard.totalCreditTco2e` เป็นตัวเลขที่มีความหมายจริง แทนที่จะ hardcode เป็น `0` เสมอ

**ระดับความแม่นยำ:** ค่าประมาณที่ดีขึ้นสำหรับใช้งานภายใน (internal) — **ยังไม่ใช่ตัวเลขระดับยื่น TGO**
ค่าคงที่บางตัว (EF1, GWP_N2O) เป็น default มาตรฐานสากลที่ยังไม่ผ่านการยืนยันกับ TGO เหมือนกับ `GWP_CH4`
ที่มีอยู่แล้วในระบบปัจจุบัน

**ขอบเขตนอกเหนือจากนี้ (ไม่รวมใน spec นี้):** ความแม่นยำระดับยื่นเอกสารจริง, การยืนยันค่าคงที่กับ TGO,
UI ใหม่สำหรับแสดงรอบ AWD แบบละเอียด (ใช้ endpoint ที่มีอยู่แล้วพอ)

---

## สถาปัตยกรรม

ระบบทำงานแบบ **stateless recompute** — ไม่มี state machine สะสมระหว่างการรับ telemetry แต่ละครั้ง
ทุกครั้งที่มีการขอดู dashboard หรือบันทึก milestone "harvest" ระบบจะดึง telemetry ทั้งหมดของฤดูนั้น
(ตั้งแต่ `Season.seedDate` ถึงตอนนี้) มารันฟังก์ชัน `classifySeason()` ใหม่ทั้งหมด ไม่เก็บ cursor/offset ใดๆ

เหตุผลที่เลือกแบบนี้แทนการอัปเดตแบบ incremental ตอนรับ telemetry: **ปัจจุบันไม่มี endpoint ไหนรับ
telemetry เข้าระบบเลย** (ตรวจสอบทั้ง mock server และ swagger จริงของเพื่อนแล้ว มีแต่ endpoint อ่าน) จึงไม่มี
"จุด hook" ให้ทำงานตอนข้อมูลเข้ามาใหม่ การรันซ้ำทุกครั้งที่ dashboard ถูกเรียก (โดย frontend poll ทุก 5
วิอยู่แล้ว) ให้ผลลัพธ์เดียวกันโดยไม่ต้องพึ่งจุด hook ที่ยังไม่มีอยู่จริง และข้อมูลทั้งฤดู (~รายชั่วโมง ไม่กี่
พันแถว) เล็กพอที่จะ scan ใหม่ทุกครั้งได้โดยไม่มีปัญหาประสิทธิภาพ

เมื่อเกษตรกรบันทึก milestone `harvest` ระบบรันฟังก์ชันเดียวกันเป็นครั้งสุดท้าย บันทึกผลลง
`Season.finalCreditTco2e`/`finalizedAt` แล้ว "แช่แข็ง" ไว้ — นับจากนั้น `dashboard.totalCreditTco2e`
จะอ่านค่าที่แช่แข็งแทนการคำนวณสดทุกครั้ง

---

## Data Model ที่ต้องเพิ่ม

### `Season` (เพิ่ม field)

```
fertilizerNKgPerRai: Float?   // ไนโตรเจนที่ใช้ฤดูนี้ (มาจาก dropdown ที่ ScreenS3)
finalCreditTco2e:    Float?   // ค่าที่แช่แข็งแล้วตอนเก็บเกี่ยว — null = ยังไม่จบฤดู
finalizedAt:         DateTime? // เวลาที่แช่แข็ง
```

### `AwdCycle` (ใช้ schema เดิมที่มีอยู่แล้ว ไม่ต้องเพิ่ม field)

ปัจจุบันไม่มีที่ไหนเขียนแถวลงตารางนี้เลย (ตรวจสอบโค้ดแล้ว) — spec นี้ทำให้ endpoint `/awd-cycles` (ที่คืน
array ว่างเปล่าเสมอในปัจจุบัน) มีข้อมูลจริงเป็นผลพลอยได้

---

## อัลกอริทึม: ตัดรอบ AWD จริงจาก telemetry

**หลักการจัดหมวดหมู่:** เหมือน baseline คือจัดเป็น **1 หมวดหมู่ต่อทั้งฤดู** (ไม่ใช่ time-weighted เฉลี่ย
หลายหมวดหมู่) นับจาก "จำนวนครั้งที่ระบายน้ำ" ตลอดฤดู ตรงกับหลักการ IPCC Tier 1 ที่ SFw เป็นค่าระดับฤดู

```
classifySeason(telemetryRows, device.sensorOffsetCm, thresholdsCm):
  waterLevelCm[i] = device.sensorOffsetCm - telemetryRows[i].waterLevel   // เรียงตามเวลา
  cycles = []
  openCycle = null

  for i in telemetryRows (เรียงเวลา, i เริ่มจาก index ที่ 2 เป็นต้นไป):
    ถ้า openCycle == null
       และ waterLevelCm[i] < thresholdsCm.awdTarget (-15)
       และ waterLevelCm[i-1] < thresholdsCm.awdTarget:     // ต้องต่ำกว่าเกณฑ์ 2 ค่าติดกันเพื่อกัน sensor noise
      openCycle = { startTime: telemetryRows[i-1].createdAt, minWaterLevelCm: waterLevelCm[i] }

    ถ้า openCycle != null
       และ waterLevelCm[i] >= thresholdsCm.soilSurface (0)
       และ waterLevelCm[i-1] >= thresholdsCm.soilSurface:  // กลับขึ้นมาขังน้ำ 2 ค่าติดกันเช่นกัน (สมมาตรกับฝั่งเปิด)
      openCycle.endTime = telemetryRows[i-1].createdAt
      openCycle.maxWaterLevelCm = waterLevelCm[i]
      cycles.push(openCycle)   // รอบนี้ "ปิดสมบูรณ์แล้ว" นับเข้าเกณฑ์จำแนกหมวดหมู่
      openCycle = null
    else if openCycle != null:
      openCycle.minWaterLevelCm = min(openCycle.minWaterLevelCm, waterLevelCm[i])

  closedCount = cycles.length   // openCycle ที่ยังไม่ปิด (ถ้ามี) ไม่นับ — ฤดูยังไม่จบ ยังสรุปไม่ได้

  category =
    closedCount === 0 ? 'continuous_flooding'
    : closedCount === 1 ? 'single_drainage'
    : 'multiple_drainage'

  return { category, cycles, closedCount }
```

**หมายเหตุการออกแบบ:**
- ถ้า telemetry มีน้อยกว่า 2 แถว หรือทุกค่าไม่เคยต่ำกว่า awdTarget เลย → `closedCount = 0` →
  `continuous_flooding` (ค่า conservative ที่สุด ปลอดภัยไว้ก่อนถ้าข้อมูลไม่พอ)
- รอบที่เปิดค้างอยู่ (ยังไม่กลับมาขังน้ำ) ไม่นับเป็นรอบที่ปิดสมบูรณ์ — เกณฑ์นี้ทำให้ตัวเลขเครดิตขยับขึ้นได้
  อย่างเดียวระหว่างฤดู (ไม่มีทางลดลง) จนกว่าจะแช่แข็งตอนเก็บเกี่ยว

---

## สูตรคำนวณ ER

```
actualSeasonDays = จำนวนวันจริงจาก Season.seedDate ถึง "ตอนนี้" (หรือถึงเวลาบันทึก harvest ตอนแช่แข็ง)
                    — แม่นกว่าค่าคงที่ SEASON_DAYS=120 เดิมที่ /credit-estimate ยังใช้ต่อไป (เพราะตอนนั้น
                    ยังไม่รู้ความยาวฤดูจริง)

Baseline_tco2e = (EC_B × SFW[plot.baselineWaterMgmt] × SFP[plot.baselinePreSeasonWater]
                  × computeSfo(plot.baselineOrganicMaterial, plot.fertilizerAmountKgPerRai))
                 × areaRai × actualSeasonDays × GWP_CH4 / 1000

Project_tco2e  = (EC_B × SFW[category จาก classifySeason]
                  × SFP[plot.baselinePreSeasonWater] × computeSfo(...เหมือนกัน...))
                 × areaRai × actualSeasonDays × GWP_CH4 / 1000

  // SFP และ SFo ใช้ค่าเดียวกับ baseline ทั้งคู่ (ยังไม่มีจุดเก็บข้อมูลว่าฤดูนี้จัดการน้ำก่อนปลูก/ฟาง
  // ต่างจาก baseline หรือไม่ — ต่างกันแค่ SFw ที่มาจากข้อมูลจริงที่วัดได้)

N2O_tco2e = (season.fertilizerNKgPerRai ?? 0) × 0.46 × areaRai × EF1 × 44/28 × GWP_N2O / 1000
  // 0.46 = สมมติฐานร้อยละไนโตรเจนในปุ๋ยเคมี (เหมือนสมมติฐานเดิมของ baselineFertilizer.chemicalNPercent)
  // EF1 = 0.003 kgN2O-N/kgN (IPCC 2019 Refinement, ค่านาข้าว) — ยังไม่ยืนยันกับ TGO
  // GWP_N2O = 273 (IPCC AR6) — ยังไม่ยืนยันกับ TGO เหมือน GWP_CH4=27 เดิม

Ud = 0.15   // ค่าเดิมที่ใช้อยู่แล้ว

totalCreditTco2e = (Baseline_tco2e − Project_tco2e − N2O_tco2e) × (1 − Ud)
```

`season.fertilizerNKgPerRai` มาจาก dropdown ที่เพิ่งเพิ่มใน `ScreenS3.jsx` (`state.fertilizerChemicalRange`)
— แปลงเป็นตัวเลขตัวแทนช่วงตอนส่งใน `POST /plots/:plotId/confirm`:

```
ไม่ใส่              → 0
น้อยกว่า 25 กก./ไร่   → 12.5
25–50 กก./ไร่        → 37.5
50–75 กก./ไร่        → 62.5
มากกว่า 75 กก./ไร่    → 87.5
```

---

## การเปลี่ยนแปลง API (mock server)

### `POST /plots/:plotId/confirm`
เพิ่ม `fertilizerNKgPerRai` ใน body (optional, default `0`) — บันทึกลง `Season.fertilizerNKgPerRai` ตอน
สร้าง Season

### `GET /plots/:plotId/dashboard`
```
totalCreditTco2e = season.finalCreditTco2e ?? computeLiveEr(plot, season, telemetryToDate)
```
`computeLiveEr()` = ดึง telemetry ทั้งฤดู (ตั้งแต่ `season.seedDate` ถึงตอนนี้) → รัน `classifySeason()`
(หัวข้อ "อัลกอริทึม") → ใส่ผลลัพธ์เข้าสูตร ER (หัวข้อ "สูตรคำนวณ ER") — ฟังก์ชันเดียวกันเป๊ะกับที่ endpoint
milestones/record เรียกตอนแช่แข็ง ต่างกันแค่ไม่บันทึกผลลง `finalCreditTco2e`

ถ้ายังไม่จบฤดู (`finalCreditTco2e == null`) คำนวณสดทุกครั้งที่เรียก (stateless, ตามหัวข้อสถาปัตยกรรม)

### `POST /seasons/:seasonId/milestones/record`
เมื่อ `milestoneType === 'harvest'` **และ** `season.finalizedAt == null`:
1. รัน `classifySeason()` กับ telemetry ทั้งหมดของฤดู (ถึงเวลาบันทึก milestone นี้)
2. บันทึก `AwdCycle` แถวใหม่สำหรับทุกรอบที่ตัดได้ (เขียนทับของเก่าถ้ามี ป้องกันรัน harvest ซ้ำสร้างซ้ำซ้อน)
3. คำนวณ ER ตามสูตรข้างบน บันทึกลง `Season.finalCreditTco2e` + `finalizedAt = now()`
4. ตั้ง `Season.status = 'completed'`

ถ้า `season.finalizedAt` มีค่าอยู่แล้ว (เก็บเกี่ยวซ้ำ) — ข้ามขั้นตอนคำนวณซ้ำ บันทึก milestone ตามปกติเฉยๆ

### `GET /plots/:plotId/awd-cycles`
ไม่เปลี่ยน endpoint — แต่จะเริ่มมีข้อมูลจริงคืนมา (เดิมว่างเปล่าเสมอเพราะไม่มีใครเขียนแถวลงตาราง)

---

## Frontend ที่ต้องแก้

- `ScreenS5.jsx` — ส่ง `fertilizerNKgPerRai` (แปลงจาก `state.fertilizerChemicalRange` ตาม mapping ข้างบน)
  ใน `confirmPlot()` body
- `ScreenS6.jsx` (dashboard) — ไม่ต้องแก้อะไร เพราะยังอ่าน `data.totalCreditTco2e` ตัวเดิม แค่ค่าที่ได้จะไม่
  เป็น `0` ตลอดไปอีกต่อไป

---

## Edge Cases

| กรณี | พฤติกรรม |
|---|---|
| Telemetry ไม่มีเลย หรือมีแต่ไม่พอ (< 2 แถว) | `closedCount = 0` → `continuous_flooding` (conservative ที่สุด) |
| Device ไม่เคยผูก (`plot.deviceId == null`) | ข้าม Project, ใช้ `continuous_flooding` เป็นค่า Project (เท่ากับ Baseline → เครดิตจาก Project = 0) |
| กด milestone harvest ซ้ำสองครั้ง | ครั้งที่สองไม่คำนวณซ้ำ (เช็ค `finalizedAt`) |
| `fertilizerNKgPerRai` ไม่ได้ส่งมา (client เก่า) | default `0` → N2O = 0 (ไม่ error) |
| รอบ AWD เปิดค้างอยู่ตอนเก็บเกี่ยว (น้ำยังแห้งอยู่ ไม่ทันกลับมาขังก่อนเก็บเกี่ยว) | ไม่นับรอบนั้น (ไม่ปิดสมบูรณ์) — conservative |

---

## Testing

1. **Unit test `classifySeason()`** (`test/mock-server/src/awdCycles.test.js` ใหม่):
   - Telemetry ว่างเปล่า/แถวเดียว → `continuous_flooding`
   - จำลอง 1 รอบสมบูรณ์ (ลงต่ำกว่า -15 ติด 2 ค่า, ขึ้นเหนือ 0 ติด 2 ค่า) → `single_drainage`, `cycles.length === 1`
   - จำลอง 2 รอบสมบูรณ์ → `multiple_drainage`
   - รอบที่เปิดค้างไม่ปิด (จบ telemetry ตอนยังต่ำกว่า -15) → ไม่นับเข้า `closedCount`
   - ค่าติดกันแค่ 1 ค่า (ไม่ครบ 2) ต่ำกว่าเกณฑ์ แล้วกลับขึ้นทันที → ไม่นับเป็นการเปิดรอบ (กัน noise)

2. **Unit test สูตร ER** (ต่อยอด `credit.test.js` เดิม):
   - Pin ค่าตัวอย่าง 1 ชุด (Baseline=multiple_drainage, Project ตัดได้=single_drainage,
     fertilizerNKgPerRai=37.5) → ตรวจ `totalCreditTco2e` ตรงกับค่าที่คำนวณมือไว้

3. **Integration test เส้นทาง harvest** — mock server test เดิม (ถ้ามี) หรือ manual curl:
   - Seed telemetry จำลอง 1 รอบ AWD → เรียก milestones/record (harvest) → เช็ค `Season.finalCreditTco2e`
     ไม่เป็น null และ `AwdCycle` มีแถวใหม่ 1 แถว → เรียกซ้ำ → ค่าไม่เปลี่ยน (idempotent)

---

## สิ่งที่ยังไม่ยืนยัน (ต้องคุยกับ TGO/เพื่อนภายหลัง)

- `EF1 = 0.003` kgN2O-N/kgN และ `GWP_N2O = 273` — ค่า default IPCC 2019 Refinement ยังไม่ผ่านการยืนยัน
- สมมติฐาน `chemicalNPercent = 0.46` (ปุ๋ยเคมีที่ใช้เป็นยูเรีย 46-0-0) — เกษตรกรอาจใช้สูตรปุ๋ยอื่น
- `SFP`/`SFo` ของฤดูปัจจุบันใช้ค่า baseline เดิมทั้งคู่ (ยังไม่มีจุดเก็บข้อมูลว่าฤดูนี้ต่างจาก baseline
  หรือไม่ในสองมิตินี้) — ถ้าต้องการแม่นขึ้นอีก ต้องเก็บข้อมูลเพิ่มเป็น sub-project ถัดไป
- ค่านี้เป็น "ค่าประมาณดีขึ้น" ระดับ internal เท่านั้น — เมื่อจะยื่น TGO จริง ต้องมีรอบตรวจสอบความแม่นยำแยก
  ต่างหาก (ดู `docs/API_ENDPOINTS.md` ส่วนที่ 5)
