//เอาไว้รันไฟล์ .sql
// ตัวรัน migration: รันไฟล์ .sql ในโฟลเดอร์ migrations ตามลำดับชื่อ
//จะได้ไม่ต้องคัดลอกสคริปต์ไปรันใน workbench เอง
// และจำไว้ว่าไฟล์ไหนรันแล้ว (ตาราง schema_migrations) จะไม่รันซ้ำ
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

// ใช้กติกาเดียวกับ config/env.js: DEV_xxx หรือ PROD_xxx ตาม NODE_ENV
const isProduction = (process.env.NODE_ENV || "development") === "production";
const PREFIX = isProduction ? "PROD" : "DEV";
const env = (key, def = "") => process.env[`${PREFIX}_${key}`] ?? def;

async function main() {
    const conn = await mysql.createConnection({
        host: env("DB_HOST", "localhost"),
        port: Number(env("DB_PORT", 3306)),
        user: env("DB_USER"),
        password: env("DB_PASSWORD"),
        database: env("DB_NAME"),
        charset: "utf8mb4",
        multipleStatements: true, // ให้รันไฟล์ SQL ที่มีหลายคำสั่งในครั้งเดียวได้
    });

    // ตารางที่ใช้จำว่าไฟล์ไหนรันแล้ว
    await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   VARCHAR(255) NOT NULL,
      applied_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (filename)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

    const [rows] = await conn.query("SELECT filename FROM schema_migrations");
    const applied = new Set(rows.map((r) => r.filename));

    const dir = path.join(__dirname, "migrations");
    const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith(".sql"))
        .sort(); // เรียงตามชื่อ จึงต้องตั้งชื่อขึ้นต้นด้วยเลข 001, 002, ...

    let count = 0;
    for (const file of files) {
        if (applied.has(file)) continue; // รันไปแล้ว ข้าม

        console.log("running:", file);
        // ตัด BOM (อักขระล่องหนที่ Notepad บางทีใส่ไว้หน้าไฟล์) ออก ไม่งั้น SQL พัง
        const sql = fs.readFileSync(path.join(dir, file), "utf8").replace(/^\uFEFF/, "");
        await conn.query(sql);
        await conn.query("INSERT INTO schema_migrations (filename) VALUES (?)", [file]);
        console.log("done:   ", file);
        count++;
    }

    console.log(count ? `Applied ${count} migration(s).` : "Nothing to apply. Database is up to date.");
    await conn.end();
}

main().catch((err) => {
  console.error("migration failed:");
  console.error("code:", err.code);
  console.error("message:", err.message);
  if (err.errors) err.errors.forEach((e) => console.error(" -", e.code, e.message));
  process.exit(1);
});