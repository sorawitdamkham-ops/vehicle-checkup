# วิธีติดตั้งและรันระบบตรวจสภาพยานพาหนะ (vehicle-checkup)

ข้อมูลที่ได้จาก `npm run seed` เป็นข้อมูลสมมติทั้งหมด ไม่มีข้อมูลจริงของหน่วยงาน

## สิ่งที่ต้องมี

- Git
- Node.js 18 ขึ้นไป (พัฒนาด้วย v22)
- MySQL 8

## 1. Clone

```bash
git clone https://github.com/sorawitdamkham-ops/vehicle-checkup.git
cd vehicle-checkup
```

## 2. สร้างฐานข้อมูล

สร้างฐานเปล่า (ชื่อต้องตรงกับ `DEV_DB_NAME` ใน `backend/.env`)

```sql
CREATE DATABASE vehicle_checkup CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

ต้องเป็น `utf8mb4` เท่านั้น เพื่อไม่ให้ภาษาไทยในฐานข้อมูลเพี้ยน

## 3. Backend

```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

แก้ `backend/.env` อย่างน้อย 2 ค่า

| ค่า | ใส่อะไร |
| `DEV_DB_PASSWORD` | รหัสผ่าน MySQL |
| `SESSION_SECRET` | ข้อความสุ่มยาว ๆ เช่นผลจาก `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

สร้างตารางและข้อมูลตั้งต้น แล้วเปิดเซิร์ฟเวอร์

```bash
npm run migrate   # สร้างตารางทั้งหมด (รัน backend/database/migrations ตามลำดับเลข)
npm run seed      # แบบตรวจ ข้อตรวจ ช่วงคะแนน + ข้อมูลตัวอย่าง (หน่วยงาน ผู้ใช้ รถ)
npm start         # http://localhost:3000
```

- `migrate` จำไว้ว่าไฟล์ไหนรันแล้ว (ตาราง `schema_migrations`) รันซ้ำได้ไม่เสียหาย
- `seed` เช็กข้อมูลที่มีอยู่ก่อนเพิ่ม รันซ้ำได้ ข้อมูลไม่ซ้ำ
- ถ้ารันโดยไม่มีข้อมูลตัวอย่าง (เฉพาะแบบตรวจ) ใช้ `npm run seed -- --ref-only`

## 4. Frontend

เปิด terminal อีกหน้าต่าง

```bash
cd frontend
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run serve
```

เปิดใช้งานที่ **http://localhost:8080/checkupapp/** (ต้องมี `/checkupapp/` ต่อท้าย)

## 5. เข้าสู่ระบบ

| บัญชี | รหัสพนักงาน | รหัสผ่าน |
| ผู้ดูแลระบบ (superadmin) | `100001`, `100002`, `100003` | `ChangeMe#2026` |
| ผู้ใช้ (admin) | หน่วยงานละ 5 คน: `200001`-`200005`, `300001`-`300005`, `400001`-`400005`, `500001`-`500005` | `ChangeMe#2026` |

- รหัสผ่านตั้งต้นเปลี่ยนได้ด้วยตัวแปร `SEED_DEMO_PASSWORD` ตอนรัน seed
- บัญชี admin ต้องมี **สิทธิ์ใช้งานรายปี** ของปีปัจจุบันก่อนจึงจะเข้าระบบได้
  ให้เข้าด้วย superadmin แล้วเพิ่มที่เมนู **จัดการข้อมูล → ผู้ใช้งาน**
- superadmin ใช้งานได้ทุกปี ไม่ต้องเพิ่มสิทธิ์

## 6. ค่าตั้งอื่นที่ควรรู้

**อีเมล (OTP ตั้งรหัสผ่าน และแจ้งเตือนการลงนาม)**
ปิดไว้เป็นค่าเริ่มต้น (`DEV_MAIL_ENABLED=false`) ถ้าจะใช้ ให้ใส่ `DEV_SMTP_*` ใน `backend/.env`
(Gmail ต้องใช้ App Password) แล้วตั้ง `DEV_MAIL_ENABLED=true`

**เปิดจากมือถือในวง wifi เดียวกัน**
ไม่ต้องแก้โค้ด แก้ `.env` 2 ไฟล์ให้เป็น IP ของเครื่องที่รันระบบ แล้วรีสตาร์ททั้งสองฝั่ง

- `frontend/.env` → `VUE_APP_API_BASE_URL=http://<IP>:3000/api/v1/checkup`
- `backend/.env` → `DEV_FRONTEND_BASE_URL=http://<IP>:8080/checkupapp/` (ใช้ทั้ง CORS และลิงก์ในอีเมล)

**เพิ่มหรือแก้โครงสร้างฐานข้อมูล**
สร้างไฟล์ใหม่ใน `backend/database/migrations/` เลขต่อจากไฟล์ล่าสุด เช่น `027_xxx.sql`
แล้วรัน `npm run migrate` (อย่าแก้ไฟล์ migration ที่รันไปแล้ว)

## 7. ทดสอบ

```bash
# ทดสอบสูตรคะแนน (backend)
cd backend
npm run test:scoring

# ทดสอบทั้งระบบผ่านเบราว์เซอร์ (Playwright) ใช้ฐานข้อมูลแยก <DEV_DB_NAME>_e2e ไม่แตะฐานหลัก
cd e2e
npm install
npx playwright install chromium
npm test
```

รายละเอียดชุดทดสอบอยู่ใน [e2e/README.md](e2e/README.md)

## โครงสร้างโปรเจกต์

```
backend/    Express + Sequelize (API อยู่ใต้ /api/v1/checkup)
  database/migrations/   ไฟล์ SQL สร้าง/แก้ตาราง
  database/seed/         ข้อมูลตั้งต้นและข้อมูลตัวอย่าง
frontend/   Vue 3 + Tailwind (vue-cli)
e2e/        ชุดทดสอบ Playwright
```
