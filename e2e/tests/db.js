// อ่านฐานทดสอบตรง ๆ เพื่อตรวจว่าข้อมูลในฐานถูกต้อง (ใช้กับเทสต์ที่ดูจากหน้าจออย่างเดียวไม่พอ)
// ต่อเฉพาะฐาน _e2e และใช้แค่ SELECT
const mysql = require("mysql2/promise");
const E = require("../e2e.config");

async function query(sql, params = []) {
  const conn = await mysql.createConnection({
    host: process.env.DEV_DB_HOST || "localhost",
    port: Number(process.env.DEV_DB_PORT || 3306),
    user: process.env.DEV_DB_USER,
    password: process.env.DEV_DB_PASSWORD,
    database: E.DB_NAME,
    charset: "utf8mb4",
  });
  try {
    const [rows] = await conn.query(sql, params);
    return rows;
  } finally {
    await conn.end();
  }
}

// แผนของรถคันนี้ (ปีล่าสุด) พร้อมรอบตรวจ
async function planOf(plateNo) {
  const rows = await query(
    `SELECT p.id AS plan_id, p.statusid, v.form_id
       FROM chk_checkupplan p JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
      WHERE v.plate_no = ? ORDER BY p.id DESC LIMIT 1`,
    [plateNo],
  );
  return rows[0] || null;
}

// เขียนฐานทดสอบตรง ๆ ใช้เตรียมสถานการณ์ที่สร้างผ่านหน้าเว็บไม่ได้
// เช่น ข้อมูลของปีที่ผ่านไปแล้ว (09-year-snapshot) ต่อได้เฉพาะฐาน _e2e เท่านั้น
async function execute(sql, params = []) {
  if (!/_e2e$/.test(E.DB_NAME)) throw new Error(`ไม่ยอมเขียนฐาน ${E.DB_NAME}: ต้องเป็นฐาน _e2e`);
  return query(sql, params);
}

module.exports = { query, planOf, execute };
