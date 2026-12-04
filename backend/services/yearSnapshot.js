// บันทึกรายชื่อรถของปีปัจจุบันลงตาราง chk_vehicle_year (migration 028)
//
// ทำไมต้องมี
//   แดชบอร์ดของปีที่ผ่านไปแล้วต้องคงที่ (ตกลงกับผู้ใช้ 2026-12-03)
//   แต่ตารางรถเก็บแค่ข้อมูลปัจจุบัน จึงต้องจดไว้ระหว่างปีว่าปีนี้มีรถคันไหน อยู่หน่วยงานไหน
//
// ทำงานอย่างไร
//   ตอนเปิด backend และทุก ๆ INTERVAL_MS เขียนทับแถวของ "ปีปัจจุบัน" ด้วยข้อมูลล่าสุด
//   เขียนได้เฉพาะปีปัจจุบันเท่านั้น พอขึ้นปีใหม่แถวของปีเก่าจึงไม่ถูกแตะอีก = คงที่โดยอัตโนมัติ
//   ไม่มีปุ่มให้กดเอง (ผู้ใช้เลือกแบบอัตโนมัติอย่างเดียว)
//
// รถที่บันทึก: ใช้กติกาเดียวกับที่แดชบอร์ดนับ
//   รถใช้งาน (status 1) ทุกคัน + รถจำหน่าย/ระงับชั่วคราวที่มีแผนในปีนั้น
//
// "ปีปัจจุบัน" = ปีปฏิทินไทย (ค.ศ. + 543 ตามเวลาไทย) ตรงกับปีที่หน้าเว็บเลือกให้เป็นค่าเริ่มต้น
// และปีของแผนการตรวจ (chk_checkupplan.year)
const { sequelize } = require("../models");
const { VEHICLE_STATUS } = require("./vehicleRules");

const INTERVAL_MS = 60 * 60 * 1000; // ทุก 1 ชั่วโมง

// ปีปัจจุบัน พ.ศ. ตามเวลาไทย
function currentYear(date = new Date()) {
  const y = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric" }).format(date);
  return Number(y) + 543;
}

// เขียนทับแถวของปีปัจจุบันทั้งหมดในธุรกรรมเดียว คืนจำนวนรถที่บันทึก
async function captureCurrentYear() {
  const year = currentYear();
  return sequelize.transaction(async (t) => {
    await sequelize.query("DELETE FROM chk_vehicle_year WHERE `year` = :year", {
      replacements: { year },
      transaction: t,
    });
    const [result] = await sequelize.query(
      `INSERT INTO chk_vehicle_year (\`year\`, vehicle_id, orgid, unit_id, vehicle_status, captured_at)
       SELECT :year, v.vehicle_id, v.orgid, v.unit_id, v.status, NOW()
       FROM chk_vehicles v
       WHERE v.status = :active
          OR EXISTS (SELECT 1 FROM chk_checkupplan p WHERE p.vehicle_id = v.vehicle_id AND p.year = :year)`,
      { replacements: { year, active: VEHICLE_STATUS.ACTIVE }, transaction: t },
    );
    return { year, count: result && result.affectedRows !== undefined ? result.affectedRows : null };
  });
}

async function runOnce() {
  try {
    await captureCurrentYear();
  } catch (err) {
    if (err && err.original && err.original.code === "ER_NO_SUCH_TABLE") {
      console.error("บันทึกรายชื่อรถประจำปีไม่ได้: ยังไม่มีตาราง chk_vehicle_year (ต้องรัน npm run migrate ถึง 028)");
    } else {
      console.error("บันทึกรายชื่อรถประจำปีไม่สำเร็จ:", err.message);
    }
  }
}

// เรียกครั้งเดียวตอนเปิด backend
function startYearSnapshot() {
  runOnce();
  const timer = setInterval(runOnce, INTERVAL_MS);
  timer.unref(); // ไม่ขวางการปิดโปรแกรม
  return timer;
}

module.exports = { startYearSnapshot, captureCurrentYear, currentYear };
