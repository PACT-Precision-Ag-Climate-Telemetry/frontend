# AgriCarbon

แพลตฟอร์มคาร์บอนเครดิตสำหรับนาข้าวไทย ใช้เทคนิค **Alternate Wetting and Drying (AWD)** ลดการปล่อย
ก๊าซมีเทนจากนาข้าว แล้วแปลงเป็นคาร์บอนเครดิตตามมาตรฐาน **T-VER-P-METH-13-08** ของ TGO

จุดต่างคือใช้ **ฮาร์ดแวร์ IoT วัดข้อมูลจริงจากแปลงนา** (ระดับน้ำ, CH₄, CO₂, ความชื้นดิน) เป็นหลักฐาน
ประกอบ MRV แทนการอ้างค่า default ของ IPCC ล้วนๆ

> **ก่อนแก้โค้ดที่เกี่ยวกับการคำนวณเครดิต อ่าน [`CLAUDE.md`](CLAUDE.md) ก่อน** — ในนั้นมีกฎโดเมนที่ห้าม
> ละเมิด เช่น **ห้ามนำค่า ppm จากเซนเซอร์ก๊าซไปคำนวณเครดิตเด็ดขาด** (ระเบียบวิธีไม่รับ) ตัวเลขเครดิต
> คำนวณจากหมวดหมู่การจัดการน้ำที่จำแนกจากระดับน้ำเท่านั้น

---

## โครงสร้าง repo

| ไดเรกทอรี | คืออะไร |
|---|---|
| `frontend/` | React 18 + Vite + Tailwind — แอปเกษตรกรและหน้า admin |
| `mock-server/` | Node + Express + Prisma/SQLite — backend |
| `docs/` | API contract และเอกสารส่งมอบ |
| `docs/superpowers/` | spec + plan ย้อนหลังของแต่ละรอบงาน |

**`mock-server/` ไม่ใช่ test fixture** แม้ชื่อจะว่า mock — ในนั้นคือตรรกะโดเมนหลักของโปรเจกต์จริง
(สูตร IPCC Tier 1, การจำแนกหมวดหมู่การจัดการน้ำจาก telemetry, rule-based advisory engine, schema)
ถ้าคุณกำลังสร้าง backend ตัวจริง ให้ใช้ไฟล์ในนี้เป็น reference implementation

ไฟล์ที่ควรอ่านก่อนถ้าจะทำ backend จริง:

- `mock-server/src/credit.js` — ค่าคงที่ IPCC (SFw/SFp/CFOA) และสูตรคำนวณ ER
- `mock-server/src/awdCycles.js` — จำแนกฤดูเป็นหมวดหมู่การจัดการน้ำจาก telemetry ดิบ
- `mock-server/src/advisory.js` — decision table 6 ขั้นของคำแนะนำการให้น้ำ
- `mock-server/prisma/schema.prisma` — โครงสร้างข้อมูลทั้งหมด

---

## สิ่งที่ต้องมี

- **Node.js 20 ขึ้นไป** (พัฒนาและทดสอบบน 22.12) — ต่ำกว่านี้จะพังเพราะโค้ดใช้ `fetch` ในตัว,
  `node --test` และ `node --watch`
- npm

---

## ติดตั้งและรัน

ต้องเปิด **2 เทอร์มินัลพร้อมกัน** — frontend เรียก API จาก backend ตลอดเวลา ถ้าเปิดแค่ frontend
จะเจอ `Failed to fetch` ทุกหน้า

### 1. Backend (`mock-server/`)

```bash
cd mock-server
npm install
cp .env.example .env        # ค่า default ใช้ได้เลย ไม่ต้องแก้
npx prisma migrate dev      # สร้าง SQLite DB + ตาราง
npm run seed                # ใส่ device และข้อมูลตัวอย่าง
npm run dev                 # http://localhost:4000
```

ไฟล์ DB จะไปอยู่ที่ `mock-server/prisma/prisma/mock.db` (ซ้อน `prisma/` สองชั้นจริงๆ เพราะ Prisma
ตีความ path ใน `DATABASE_URL` เทียบกับตำแหน่งไฟล์ schema) ใช้งานได้ปกติ ไม่ต้องแก้ — บอกไว้เผื่อ
หาไฟล์ไม่เจอ ถ้าอยากเริ่มใหม่หมดให้ลบไฟล์นี้แล้วรัน `npx prisma migrate dev` กับ `npm run seed` ซ้ำ

### 2. Frontend (`frontend/`)

```bash
cd frontend
npm install
cp .env.example .env.local  # ค่า default ใช้ได้เลย
npm run dev                 # http://localhost:5173
```

เปิด http://localhost:5173

---

## เข้าใช้งานครั้งแรก

**ผู้ใช้ที่ seed ไว้ (`somchai@example.com`, `admin@example.com`) ล็อกอินไม่ได้** — seed สร้างแค่แถว
user ไม่ได้สร้างรหัสผ่าน (Better Auth เก็บรหัสผ่านแยกในตาราง `account`) ทั้งสองมีไว้เป็นข้อมูลตัวอย่าง
เฉยๆ

ให้**สมัครสมาชิกใหม่ผ่านหน้าเว็บ** ที่ `/login` → แท็บ "สมัครสมาชิก" (รหัสผ่านอย่างน้อย 8 ตัวอักษร)
แล้วระบบจะพาเข้า flow ลงทะเบียนแปลงนา 5 ขั้น ตอนผูกอุปกรณ์ให้เลือก `device-demo-0002` ซึ่ง seed
ตั้งใจปล่อยว่างไว้ให้ claim ได้

### ถ้าต้องการสิทธิ์ admin

ยังไม่มี UI สำหรับเลื่อนสิทธิ์ ต้องแก้ในฐานข้อมูลตรงๆ:

```bash
cd mock-server && npx prisma studio
```

เปิดตาราง `user` หา user ที่เพิ่งสมัคร แล้วแก้ช่อง `role` เป็น `admin` จากนั้น logout/login ใหม่
แล้วเข้า `/admin` ได้ (หน้านี้แก้ threshold ระดับน้ำที่ระบบใช้จำแนก AWD ได้จริง)

---

## จำลองข้อมูลให้แดชบอร์ดขยับ

ข้อมูลจาก seed เป็นค่านิ่ง ถ้าอยากเห็นแดชบอร์ดเปลี่ยนสถานะ AWD และตัวเลขเครดิตเดินจริง:

```bash
cd mock-server
npm run simulate                          # default: device-demo-0002 ทุก 2 วินาที
npm run simulate -- --device=device-demo-0001 --interval=5000
```

สคริปต์เขียน telemetry เป็นรอบ ระบายน้ำ/เติมน้ำสลับกัน และเร่งอายุฤดูกาลให้เร็วขึ้นทีละวันต่อ tick
(ไม่งั้นตัวเลขเครดิตจะไม่ขยับ เพราะมันคิดจากจำนวนวันจริงตั้งแต่วันหว่าน) กด Ctrl+C เพื่อหยุด

---

## รันเทส

```bash
cd mock-server && npm test     # 32 tests
```

**ฝั่ง frontend ยังไม่มี test framework** — การเปลี่ยนแปลง UI ตรวจด้วยการเปิดเบราว์เซอร์ดูเท่านั้น

---

## ข้อจำกัดที่รู้ตัว

สิ่งเหล่านี้ยังไม่เสร็จโดยตั้งใจ อย่าเสียเวลาไล่หาสาเหตุ:

- **Google login ใช้ไม่ได้** — ปุ่มมีอยู่จริงแต่ต่อไม่ครบทั้งสองฝั่ง ต้องทำทั้ง (1) ใส่
  `VITE_GOOGLE_CLIENT_ID` ใน `frontend/.env.local` และ (2) เพิ่ม `socialProviders.google`
  ใน `mock-server/src/auth.js` ซึ่งยังไม่มีเลย — ใส่แค่ฝั่งเดียวจะยังพังอยู่ ระหว่างนี้ใช้
  email/password ได้ตามปกติ
- **การแจ้งเตือน (alerts) ว่างเสมอ** — `GET /v1/user/plots/:plotId/dashboard` ส่ง `alerts: []`
  ค้างไว้ ทั้งที่ frontend มีคอมโพเนนต์รอรับอยู่แล้ว ยังไม่มีตารางเก็บประวัติ (TOR 5.3.10)
- **ค่า N2O ยังไม่ใช่ค่าที่วัดจริง** — มาจากช่วงที่เกษตรกรเลือกแล้วแปลงเป็นค่ากลาง และสมมติว่าใช้ยูเรีย
  46-0-0 ทุกคน ต้องระบุเป็นข้อจำกัดตอนยื่นเอกสารให้ TGO ไม่ใช่นำเสนอเป็นค่าจริง
- **ข้อมูลภูมิอากาศเป็นข้อมูลเสริมเท่านั้น** — ดึงจาก Open-Meteo มาวิเคราะห์แนวโน้ม ไม่เคยเข้าสูตร
  คำนวณเครดิต เช่นเดียวกับค่า ppm จากเซนเซอร์ก๊าซ

---

## แก้ปัญหาที่เจอบ่อย

| อาการ | สาเหตุ |
|---|---|
| `Failed to fetch` ทุกหน้า | mock-server ไม่ได้รัน — เปิดเทอร์มินัลที่สองแล้ว `npm run dev` ใน `mock-server/` |
| `Parameter client_id is not set correctly` | กดปุ่ม Google login ซึ่งยังต่อไม่ครบ (ดูหัวข้อข้อจำกัด) ใช้ email/password แทน |
| ล็อกอินด้วย `somchai@example.com` ไม่ผ่าน | ผู้ใช้ที่ seed ไว้ไม่มีรหัสผ่าน ต้องสมัครใหม่เอง |
| แดชบอร์ดว่าง ไม่มีกราฟ | แปลงยังไม่ได้ผูกอุปกรณ์ หรืออุปกรณ์ยังไม่มี telemetry — ลอง `npm run simulate` |
| CORS error ในคอนโซล | `CORS_ORIGIN` ใน `mock-server/.env` ไม่ตรงกับพอร์ตที่ Vite รันจริง |
