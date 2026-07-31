# Update Endpoints (TOR) — สิ่งที่ backend ต้องเพิ่มจากสโคป TOR

> แยกไฟล์นี้ออกจาก `API_ENDPOINTS.md` เดิม (ที่เป็น contract ของสเปคเพื่อนอยู่แล้ว) เพื่อไม่ให้สับสน —
> ไฟล์นี้คือสิ่งที่**เพิ่มเข้ามาใหม่**จากการวิเคราะห์สโคป TOR เทียบกับ frontend ปัจจุบัน (2026-07-30)
> ยังไม่ใช่ contract ที่ยืนยันกับ backend แล้ว เอาไปคุยกับเพื่อนต่อได้เลย
>
> Convention เดียวกับ `API_ENDPOINTS.md`: field = camelCase, response = `{ "data": ... }` (GET) หรือ
> `{ "message": ... }` (mutation), prefix `/v1/...`

---

## ยืนยันแล้ว ไม่ต้องรอ backend เพิ่ม

- `GET /v1/user/devices/{deviceId}/telemetry` — **ยืนยันแล้ว (2026-07-30):** รับ query `from`/`to`
  (ISO date) กรองช่วงวันที่ได้ — ใช้ทำหน้าค้นหา/export ข้อมูลย้อนหลัง (TOR 5.4.10) ฝั่ง frontend
  สร้างได้เลย

---

## เหลือ 3 เรื่องที่ยังต้องมี backend เพิ่ม

(audit log — TOR 5.4.6/5.6.7 — พักไว้ก่อนตามที่ตกลงกัน ไม่รวมในไฟล์นี้)

### 1. คำแนะนำการให้น้ำ (irrigation advisory) — TOR 5.3.6–5.3.8

เพิ่ม field ใหม่ใน `GET /v1/plots/:plotId/dashboard` response (endpoint เดิมใน `API_ENDPOINTS.md`
ส่วนที่ 3) — ไม่ใช่ endpoint แยก เพราะ dashboard poll ทุก 5 วิอยู่แล้ว:

```json
{
  "advisory": {
    "action": "should_stop",
    "reasonText": "ระดับน้ำต่ำกว่าเกณฑ์ AWD แล้ว 3 วันติดต่อกัน ควรหยุดให้น้ำเพื่อเข้าสู่ช่วงแห้ง",
    "variablesUsed": [
      { "label": "ระดับน้ำปัจจุบัน", "value": "-16.2 ซม." },
      { "label": "เกณฑ์ AWD", "value": "-15 ซม." },
      { "label": "จำนวนวันที่ต่ำกว่าเกณฑ์ติดต่อกัน", "value": "3 วัน" }
    ],
    "insufficientData": false
  }
}
```

- `action` enum (ครบ 6 หมวดตาม TOR 5.3.7): `not_yet_needed` | `prepare` | `irrigate_now` |
  `should_stop` | `watch_overflow` | `check_data_or_device`
- เมื่อข้อมูลไม่พอ (`insufficientData: true`) → `action` ต้องเป็น `check_data_or_device` เสมอ และ
  frontend จะไม่แสดงคำแนะนำเชิง action ใดๆ (ตาม TOR 5.3.8 "ไม่สร้างคำแนะนำเมื่อข้อมูลไม่เพียงพอ") —
  ต้อง**ไม่ใช้ default/fallback เป็น action อื่น** เมื่อ sensor ขาดหาย
- `variablesUsed` ใช้แสดงเหตุผลใน UI (ปุ่ม "ดูเหตุผล" คล้าย pattern disclaimer ที่มีอยู่แล้วในระบบ) —
  ต้องมาด้วยเสมอเมื่อ `insufficientData: false`
- **ห้าม**ผูก logic นี้เข้ากับตัวคำนวณเครดิต (`totalCreditTco2e`) โดยตรง — เป็นคนละ pipeline กัน แค่ใช้
  ข้อมูล water level ชุดเดียวกัน

#### Logic คำนวณ `action` — เช็คตามลำดับนี้ (top-to-bottom, เจอข้อไหนก่อนใช้ข้อนั้น หยุดทันที)

ใช้หลัก debounce เดียวกับ `awdCycles.js` (เช็คค่า 2 ค่าล่าสุดติดกัน ไม่ใช่ค่าล่าสุดค่าเดียว) กัน sensor
noise ทำให้คำแนะนำสั่นไปมา

```
input ที่ต้องใช้:
  levels            = ค่า water_level_cm 8 ค่าล่าสุด เรียงเวลา (ใหม่→เก่า) — ยิ่งเยอะกว่า 2 ค่าที่ debounce
                       ใช้ตรงๆ เพราะข้อ 4 ต้องมองย้อนไกลกว่านั้นเพื่อยืนยันว่า "เพิ่งผ่านช่วงแห้งมาจริง"
  latestTelemetryAt = เวลาที่ได้ telemetry ล่าสุด
  latestBatteryLevel = battery % ล่าสุด (null ได้ถ้าอุปกรณ์ไม่รายงาน)
  thresholds = { floodMax, soilSurface, awdTarget, criticalDry, prepareBufferCm }  // prepareBufferCm ใหม่ ดูข้อ 2

1. ถ้า (now - latestTelemetryAt) > 6 ชั่วโมง หรือมีข้อมูลน้อยกว่า 2 ค่า
   หรือ (latestBatteryLevel != null และ latestBatteryLevel < 15)
   → action = check_data_or_device, insufficientData = true  ⟵ หยุด ไม่เช็คข้อถัดไป
   (reasonText แยก 3 แบบตามสาเหตุจริง — ดูตาราง reasonText ด้านล่าง)

2. ถ้า levels[0] (ล่าสุด) > thresholds.floodMax
   → action = watch_overflow

3. ถ้า levels[0] และ levels[1] (2 ค่าล่าสุดติดกัน) <= thresholds.awdTarget
   → action = irrigate_now

4. ถ้า levels[0] และ levels[1] (2 ค่าล่าสุดติดกัน) >= thresholds.soilSurface
   และมีค่าใดค่าหนึ่งใน levels[2..7] <= thresholds.awdTarget (เคยแห้งถึงเกณฑ์มาก่อนจริงๆ ไม่ใช่แค่ขังน้ำเฉยๆ)
   → action = should_stop
   **สำคัญ:** ห้ามใช้ตาราง AwdCycle เพื่อหา "รอบล่าสุดที่ปิด" — ระบบนี้ persist แถว AwdCycle เฉพาะตอน
   บันทึก milestone "harvest" เท่านั้น (ดู `finalizeSeason`) ตารางนี้จะว่างเปล่าตลอดทั้งฤดูกาลที่ยังไม่เก็บ
   เกี่ยว ซึ่งเป็นช่วงเวลาเดียวที่คำแนะนำนี้มีประโยชน์ — ต้องคำนวณ "เพิ่งปิดรอบ" จาก telemetry ดิบโดยตรง
   ตามที่เขียนไว้ข้างบน (ใช้จำนวน reading ย้อนหลังแทนการตัดที่เวลานาฬิกา ก็เพียงพอแล้ว)

5. ถ้า levels[0] > thresholds.awdTarget
   และ levels[0] <= thresholds.awdTarget + thresholds.prepareBufferCm
   → action = prepare

6. นอกเหนือจากทุกข้อข้างบน (อยู่ในโซนน้ำปกติ ไม่ใกล้เกณฑ์ไหนเลย)
   → action = not_yet_needed
```

- `insufficientData` เป็น `true` เฉพาะข้อ 1 เท่านั้น ข้ออื่น (2-6) เป็น `false` เสมอ
- ต้องเช็คตามลำดับเป๊ะๆ ห้ามสลับ — ข้อ 3 กับข้อ 4 แยกกันชัดเจนอยู่แล้วในทางค่า (ข้อ 3 คือ `<= awdTarget`,
  ข้อ 4 คือ `>= soilSurface` ซึ่ง `awdTarget < soilSurface` เสมอตาม validation ของ threshold) จึงไม่มีทาง
  ตรงกันสองข้อพร้อมกันจริงๆ แต่ให้เรียงเช็คตามลำดับนี้เผื่อไว้เสมอ

#### `reasonText` — ใช้ template นี้ตรงๆ ห้ามแต่งคำใหม่ (แทนค่าตัวแปรจริงในวงเล็บ)

| `action` | `reasonText` template |
|---|---|
| `not_yet_needed` | `ระดับน้ำอยู่ในเกณฑ์ปกติ ({wl} ซม.) ยังไม่ต้องให้น้ำเพิ่ม` |
| `prepare` | `ระดับน้ำใกล้ถึงเกณฑ์ AWD แล้ว ({wl} ซม. ห่างจากเกณฑ์อีก {dist} ซม.) เตรียมเปิดน้ำได้` |
| `irrigate_now` | `ระดับน้ำถึงเกณฑ์ AWD แล้ว ({wl} ซม.) ควรให้น้ำเข้าแปลง` |
| `should_stop` | `ระดับน้ำกลับขึ้นถึงผิวดินแล้ว ({wl} ซม.) ควรหยุดให้น้ำ` |
| `watch_overflow` | `ระดับน้ำสูงกว่าเกณฑ์ท่วมขัง ({wl} ซม.) เฝ้าระวังน้ำท่วมแปลง` |
| `check_data_or_device` | สาเหตุจริง 3 แบบ (เลือกตามที่ตรงเงื่อนไขข้อ 1 — **ห้ามใช้ข้อความเดียวปนกันทั้ง 3 สาเหตุ**): `ไม่มีข้อมูลจากอุปกรณ์มานานกว่า 6 ชั่วโมง` (ข้อมูลเก่า) / `มีข้อมูลระดับน้ำน้อยเกินไปที่จะยืนยันแนวโน้ม (ต้องมีอย่างน้อย 2 ค่า)` (มีข้อมูลน้อยกว่า 2 จุด — เช่นเพิ่งผูกอุปกรณ์ใหม่) / `แบตเตอรี่อุปกรณ์ต่ำ ({battery}%)` |

`{wl}`, `{dist}`, `{battery}` = ค่าจริงจาก telemetry ขณะนั้น ทศนิยม 1 ตำแหน่ง

### 2. Threshold / rule config ที่ admin แก้ได้ — TOR 5.3.9

ตอนนี้ `thresholdsCm` (floodMax/soilSurface/awdTarget/criticalDry) และ `SFW`/`SFP`/`CFOA`
(`API_ENDPOINTS.md` ส่วนที่ 5) เป็นค่าคงที่ hardcode ฝั่ง backend ทั้งหมด — ต้องย้ายเป็นค่าที่
query/แก้ได้จริง ไม่ใช่แค่ทำ UI หลอกๆ ที่กดแล้วไม่มีผล:

**`GET /v1/admin/thresholds`**
```json
{ "data": { "floodMax": 5, "soilSurface": 0, "awdTarget": -15, "criticalDry": -20, "prepareBufferCm": 5 } }
```

**`PUT /v1/admin/thresholds`** — body เดียวกับ response ข้างบน (partial update ได้)

- `prepareBufferCm` (ใหม่ — ใช้เฉพาะ advisory ข้อ 1 ด้านบน ไม่กระทบการคำนวณเครดิต) — ระยะ (ซม.) เหนือ
  `awdTarget` ที่จะเริ่มเตือน "ควรเตรียมให้น้ำ" ก่อนถึงเกณฑ์จริง ค่า default แนะนำ = 5

Validation ที่ backend ต้องบังคับ (ไม่งั้นค่าพังแล้วกระทบการคำนวณเครดิตทั้งระบบ):
`criticalDry < awdTarget < soilSurface < floodMax` เสมอ, `prepareBufferCm > 0`

- SFw/SFp/CFOA (ตารางค่าคงที่ในสูตร IPCC Tier 1) ยังไม่ต้องทำให้แก้ได้ในรอบนี้ — ตัวเลขพวกนี้อิง
  มาตรฐาน T-VER ตรงๆ เสี่ยงเกินไปถ้าให้ admin แก้ผ่าน UI โดยไม่มีขั้นตอนอนุมัติ ควรจำกัดแค่ threshold
  ระดับน้ำ (cm) ก่อน
- เนื่องจาก audit log ยังไม่ทำ (พักไว้) — endpoint นี้ยังไม่ต้องเก็บประวัติการแก้ไข แค่ทำ overwrite
  ตรงๆ ไปก่อน ค่อยเพิ่ม log ทีหลังตอนทำ audit log จริง

### 3. RBAC 3 ระดับ — นิยามสิทธิ์ที่ยังขาด — TOR 5.4.5

`User.role` มี field อยู่แล้ว แต่ตอนนี้ backend เช็คแค่ 2 ทาง (`role === 'admin'` หรือไม่) ต้องตกลงกับ
backend ก่อนว่า role `operator` (ผู้ปฏิบัติงาน) เรียก endpoint ไหนได้/ไม่ได้ เช่น:

| Endpoint | admin | operator | viewer |
|---|---|---|---|
| `GET /v1/admin/users`, `/devices`, `/telemetry` | ✅ | ✅ | ✅ |
| `PUT /v1/admin/thresholds` (ข้อ 2) | ✅ | ❓ ต้องตกลง | ❌ |
| จัดการ user/สิทธิ์ (ยังไม่มี endpoint) | ✅ | ❌ | ❌ |

ยังไม่ต้องสร้าง endpoint ใหม่ตอนนี้ — แค่ต้องได้คำตอบว่า operator แก้ threshold ได้ไหม ก่อนจะออกแบบ
middleware (`requireAdmin` → `requireRole([...])`) ฝั่ง backend และ route guard ฝั่ง frontend
