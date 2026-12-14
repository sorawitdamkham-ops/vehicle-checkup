// รัน:  npm run seed         (แบบตรวจ + ข้อมูลตัวอย่าง ใช้ตอนพัฒนา)
//       npm run seed:forms   (เฉพาะแบบตรวจ: แบบ 01-04 ช่วงคะแนน หมวด ข้อย่อย ใช้กับฐานใหม่และเครื่องจริง)
//       seed:forms คือคำสั่งเดียวกับ npm run seed -- --ref-only (ตั้งชื่อใหม่ 2026-12-14 ให้สื่อว่าสร้างแบบตรวจ)
require("dotenv").config();
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs"); // เวอร์ชัน JS ล้วน ไม่ต้อง build บน Windows
const { BANDS, CATEGORIES, CHECKLISTS, FORM_DEFS } = require("./templates");
const { ORGS, buildUsers, buildVehicles } = require("./demo");

const isProduction = (process.env.NODE_ENV || "development") === "production";
const PREFIX = isProduction ? "PROD" : "DEV";
const env = (key, def = "") => process.env[`${PREFIX}_${key}`] ?? def;

const refOnly = process.argv.includes("--ref-only");
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || "ChangeMe#2026";
const UNFIT_THRESHOLD = 45.0;

// ---------- ข้อมูลอ้างอิง: แบบตรวจ ช่วงคะแนน หมวด ข้อย่อย ----------
async function seedTemplates(conn) {
    for (const f of FORM_DEFS) {
        // แบบตรวจ: id คงที่ 1-4 ถ้ามีแล้วแค่อัปเดตชื่อ
        await conn.query(
            `INSERT INTO chk_forms (id, form_title, version, status, tor_min_age_months, unfit_threshold)
       VALUES (?, ?, 1, 1, ?, ?)
       ON DUPLICATE KEY UPDATE form_title = VALUES(form_title)`,
            [f.id, f.title, f.torMinAgeMonths, UNFIT_THRESHOLD]
        );

        // ช่วงคะแนน (ข้ามถ้าแบบนี้มีแล้ว)
        const [[b]] = await conn.query("SELECT COUNT(*) AS n FROM chk_scorebands WHERE form_id = ?", [f.id]);
        if (Number(b.n) === 0) {
            const rows = [];
            for (const type of ["AGE", "MILEAGE"]) {
                for (const [over, upTo, score] of BANDS[f.kind][type]) rows.push([f.id, type, over, upTo, score]);
            }
            await conn.query(
                "INSERT INTO chk_scorebands (form_id, band_type, over_value, up_to_value, score) VALUES ?",
                [rows]
            );
        }

        // หมวดและข้อย่อย (ข้ามถ้าแบบนี้มีแล้ว)
        const [[i]] = await conn.query("SELECT COUNT(*) AS n FROM chk_inspectionitems WHERE form_id = ?", [f.id]);
        if (Number(i.n) === 0) {
            for (const c of CATEGORIES) {
                const [res] = await conn.query(
                    `INSERT INTO chk_inspectionitems (item_name, total_score, form_id, status, item_type, sort_order)
           VALUES (?, ?, ?, 1, ?, ?)`,
                    [c.name, c.total, f.id, c.type, c.sort]
                );
                const names = CHECKLISTS[f.kind][c.sort];
                if (!names) continue; // หมวด 1-2 ไม่มีข้อย่อย
                const subRows = names.map((name, idx) => [name, res.insertId, 0, idx + 1]);
                subRows.push(["อื่นๆ", res.insertId, 1, names.length + 1]); // แถว "อื่นๆ" ท้ายหมวดเสมอ
                await conn.query(
                    "INSERT INTO chk_inspectionsubitems (subitem_name, item_id, is_other, sort_order) VALUES ?",
                    [subRows]
                );
            }
        }
    }
}

// ---------- ข้อมูลตัวอย่าง: หน่วยงาน ผู้ใช้ รถ ----------
async function seedDemo(conn) {
    // หน่วยงาน (ถ้ามีรหัสนี้แล้วไม่ทำอะไร)
    for (const [costctr, name, abbr] of ORGS) {
        await conn.query(
            `INSERT INTO chk_organize (costctr, name, abbr, status)
       VALUES (?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE costctr = costctr`,
            [costctr, name, abbr]
        );
    }

    // ผู้ใช้ (ตรวจซ้ำด้วยรหัสพนักงาน จึงไม่ไปทับรหัสผ่านของคนที่เปลี่ยนแล้ว)
    // ทุกคนใช้ hash ตัวเดียวกันเพราะเป็นข้อมูลทดสอบ ของจริงต้องสุ่มรหัสรายคน
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    let newUsers = 0;
    for (const u of buildUsers()) {
        const [[exists]] = await conn.query("SELECT user_id FROM chk_users WHERE usercode = ?", [u.usercode]);
        if (exists) continue;
        await conn.query(
            `INSERT INTO chk_users
         (usercode, password_hash, name, \`position\`, tel, email, orgid, role, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [u.usercode, hash, u.name, u.position, u.tel, u.email, u.orgid, u.role]
        );
        newUsers++;
    }

    // รถ (ตรวจซ้ำด้วยทะเบียน + จังหวัด)
    let newVehicles = 0;
    for (const v of buildVehicles(60)) {
        const [[exists]] = await conn.query(
            "SELECT vehicle_id FROM chk_vehicles WHERE plate_no = ? AND plate_province = ?",
            [v.plate_no, v.plate_province]
        );
        if (exists) continue;
        await conn.query(
            `INSERT INTO chk_vehicles
         (asset_no, plate_no, plate_province, chassis_no, engine_no, brand, model, fuel_type,
          first_use_date, form_id, orgid, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [v.asset_no, v.plate_no, v.plate_province, v.chassis_no, v.engine_no, v.brand, v.model,
            v.fuel_type, v.first_use_date, v.form_id, v.orgid, v.status]
        );
        newVehicles++;
    }
    console.log(`demo: เพิ่มผู้ใช้ใหม่ ${newUsers} คน, รถใหม่ ${newVehicles} คัน`);
}

async function main() {
    // กันพลาด: เครื่องจริงห้ามใส่ข้อมูลตัวอย่าง (รหัสผ่านตัวอย่างใครๆ ก็รู้)
    if (isProduction && !refOnly) {
        console.error("NODE_ENV=production: ห้าม seed ข้อมูลตัวอย่าง ให้ใช้  npm run seed:forms");
        process.exit(1);
    }

    const conn = await mysql.createConnection({
        host: env("DB_HOST", "localhost"),
        port: Number(env("DB_PORT", 3306)),
        user: env("DB_USER"),
        password: env("DB_PASSWORD"),
        database: env("DB_NAME"),
        charset: "utf8mb4",
    });

    // ทำทั้งหมดในธุรกรรมเดียว: สำเร็จครบถึงบันทึก ถ้าพังกลางทางจะย้อนกลับทั้งหมด
    await conn.beginTransaction();
    try {
        await seedTemplates(conn);
        if (!refOnly) await seedDemo(conn);
        await conn.commit();
    } catch (err) {
        await conn.rollback();
        throw err;
    }

    console.log("--- จำนวนแถวในแต่ละตาราง ---");
    for (const t of ["chk_forms", "chk_scorebands", "chk_inspectionitems", "chk_inspectionsubitems", "chk_organize", "chk_users", "chk_vehicles"]) {
        const [[r]] = await conn.query(`SELECT COUNT(*) AS n FROM ${t}`);
        console.log(t.padEnd(24), r.n);
    }
    await conn.end();
}

main().catch((err) => {
    console.error("seed failed:");
    console.error("code:", err.code);
    console.error("message:", err.message);
    if (err.errors) err.errors.forEach((e) => console.error(" -", e.code, e.message));
    process.exit(1);
});