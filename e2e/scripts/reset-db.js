// สร้างฐานข้อมูลสำหรับเทสต์ใหม่ทั้งก้อน แล้วใส่ข้อมูลที่เทสต์ต้องใช้
//
//   npm run db:reset   ลบแล้วสร้างใหม่: migration ทุกไฟล์ → seed (ข้อมูลสมมติ) → สิทธิ์รายปี + รถทดสอบ
//   npm run db:drop    ลบฐานทดสอบและรูปที่เทสต์อัปโหลดทิ้ง (ใช้ตอนเลิกใช้)
//
// ไม่แตะฐานข้อมูลที่ใช้งานอยู่ (DEV_DB_NAME) เลย อ่านแค่ชื่อผู้ใช้/รหัสผ่านจาก backend/.env
// ฐานทดสอบชื่อ <DEV_DB_NAME>_e2e ตรวจซ้ำในไฟล์นี้อีกชั้นก่อนสั่ง DROP
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const mysql = require("mysql2/promise");
const E = require("../e2e.config");

const dropOnly = process.argv.includes("--drop");

function assertSafeName(name) {
  if (!/^[A-Za-z0-9_]+_e2e$/.test(name) || name === E.SOURCE_DB) {
    throw new Error(`ไม่ยอมลบฐาน ${name}: ชื่อฐานทดสอบต้องลงท้ายด้วย _e2e และไม่ใช่ฐานที่ใช้งานจริง`);
  }
}

function connect(database) {
  return mysql.createConnection({
    host: process.env.DEV_DB_HOST || "localhost",
    port: Number(process.env.DEV_DB_PORT || 3306),
    user: process.env.DEV_DB_USER,
    password: process.env.DEV_DB_PASSWORD,
    database,
    charset: "utf8mb4",
  });
}

// รูปที่เทสต์อัปโหลดไปอยู่ใน backend/uploads (โฟลเดอร์เดียวกับของจริง เพราะ backend เขียนลงที่นั่น)
// ชื่อไฟล์มีเวลาและเลขสุ่ม จึงไม่ทับของจริง แต่ต้องเก็บกวาดทิ้ง
// ลบเฉพาะไฟล์ที่ฐานทดสอบอ้างถึง ไม่ลบไฟล์อื่นในโฟลเดอร์
async function removeUploadedFiles(conn) {
  const [[exists]] = await conn.query(
    "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'chk_inspectionfiles'",
    [E.DB_NAME],
  );
  if (!Number(exists.n)) return 0;

  const [rows] = await conn.query(`SELECT file_path FROM \`${E.DB_NAME}\`.chk_inspectionfiles`);
  const uploadDir = path.join(E.BACKEND_DIR, "uploads");
  let removed = 0;
  for (const { file_path: filePath } of rows) {
    const name = path.basename(String(filePath || ""));
    if (!/^insp\d+-/.test(name)) continue;
    const full = path.join(uploadDir, name);
    if (path.dirname(full) !== uploadDir) continue;
    try {
      fs.unlinkSync(full);
      removed++;
    } catch {
      // ไฟล์หายไปแล้วก็ไม่เป็นไร
    }
  }
  return removed;
}

function runBackendScript(script) {
  const result = spawnSync(process.execPath, [script], {
    cwd: E.BACKEND_DIR,
    env: {
      ...process.env,
      NODE_ENV: "development",
      DEV_DB_NAME: E.DB_NAME,
      SEED_DEMO_PASSWORD: E.PASSWORD,
    },
    encoding: "utf8",
  });
  if (result.status !== 0) {
    process.stdout.write(result.stdout || "");
    process.stderr.write(result.stderr || "");
    throw new Error(`รัน ${script} ไม่สำเร็จ`);
  }
}

function dateYearsAgo(years) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  d.setMonth(d.getMonth() - 1); // ถอยอีกเดือน กันพลาดตรงขอบเกณฑ์
  return d.toISOString().slice(0, 10);
}

async function addTestData(conn) {
  // สิทธิ์ใช้งานรายปีของ admin ทุกคน ใส่ทั้งปีนี้และปีหน้า (โหมดปีงบประมาณเปลี่ยนปีเดือนตุลาคม)
  const thaiYear = new Date().getFullYear() + 543;
  await conn.query(
    `INSERT IGNORE INTO chk_user_year (user_id, year)
       SELECT user_id, ? FROM chk_users WHERE role = 'admin'
       UNION ALL
       SELECT user_id, ? FROM chk_users WHERE role = 'admin'`,
    [thaiYear, thaiYear + 1],
  );

  // บัญชีสำหรับทดสอบขอ OTP ไม่ได้: ไม่มีอีเมล / ถูกระงับ
  await conn.query("UPDATE chk_users SET email = NULL WHERE usercode = ?", [E.USERS.NO_EMAIL.usercode]);
  await conn.query("UPDATE chk_users SET is_active = 0 WHERE usercode = ?", [E.USERS.INACTIVE.usercode]);
  await conn.query(
    "DELETE y FROM chk_user_year y JOIN chk_users u ON u.user_id = y.user_id WHERE u.usercode = ?",
    [E.USERS.NO_ACCESS.usercode],
  );

  let i = 0;
  for (const v of Object.values(E.VEHICLES)) {
    i++;
    await conn.query(
      `INSERT INTO chk_vehicles
         (asset_no, plate_no, plate_province, chassis_no, engine_no, brand, model, fuel_type,
          first_use_date, form_id, orgid, status)
       VALUES (?, ?, 'กรุงเทพมหานคร', ?, ?, 'Toyota', 'E2E', 'ดีเซล', ?, ?, ?, 1)`,
      [`E2E-${i}`, v.plate_no, `E2ECHASSIS${i}`, `E2EENGINE${i}`, dateYearsAgo(v.ageYears), v.form_id, E.OWNER_ORG],
    );
  }
}

async function main() {
  assertSafeName(E.DB_NAME);

  const conn = await connect();
  const removed = await removeUploadedFiles(conn);
  await conn.query(`DROP DATABASE IF EXISTS \`${E.DB_NAME}\``);
  console.log(`ลบฐาน ${E.DB_NAME} แล้ว (ลบรูปที่เทสต์อัปโหลด ${removed} ไฟล์)`);

  if (dropOnly) {
    await conn.end();
    return;
  }

  await conn.query(`CREATE DATABASE \`${E.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await conn.end();

  runBackendScript("database/migrate.js");
  runBackendScript("database/seed/seed.js");

  const db = await connect(E.DB_NAME);
  await addTestData(db);
  await db.end();

  console.log(`สร้างฐาน ${E.DB_NAME} ใหม่เรียบร้อย (migration + seed + รถทดสอบ ${Object.keys(E.VEHICLES).length} คัน)`);
}

main().catch((err) => {
  console.error("reset-db ไม่สำเร็จ:", err.message);
  process.exit(1);
});
