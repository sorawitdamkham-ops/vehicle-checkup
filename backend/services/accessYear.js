// สิทธิ์ใช้งานรายปี
// กฎ: superadmin ใช้งานได้ทุกปี ส่วนคนอื่นต้องมีแถวใน chk_user_year ของ "ปีปัจจุบัน"
//     เทียบตรงปีเท่านั้น (=) ปีไหนก็ปีนั้น ไม่มีการผ่อนผันหรือใช้สิทธิ์ข้ามปี
//
// ตั้งค่าได้ที่ .env (ไม่ตั้งก็ใช้ calendar)
//   ACCESS_YEAR_MODE = calendar (ใช้อยู่ตอนนี้) | fiscal
//       calendar = ปีปฏิทิน ค.ศ. + 543
//       fiscal   = ปีงบประมาณ เริ่ม 1 ต.ค. เรียกชื่อตามปีที่สิ้นสุด
//                  (1 ต.ค. 2569 - 30 ก.ย. 2570 คือปีงบ 2570)
//                  เขียนรองรับไว้เผื่อเปลี่ยนไปใช้ภายหลัง ยังไม่เปิดใช้

const ChkUserYear = require("../models/chk_user_year");
const { withContact } = require("../config/support");

// ข้อความเมื่อไม่มีสิทธิ์ปีนี้ ใช้ทั้งตอนเข้าสู่ระบบและตอนขอ OTP ให้ผู้ใช้เห็นเหมือนกัน
// ไม่บอกปี (หัวหน้ากองสั่ง 2026-12-03)
const NO_ACCESS_MESSAGE = withContact("บัญชีนี้ไม่มีสิทธิ์การใช้งาน");

const MODE = (process.env.ACCESS_YEAR_MODE || "calendar").toLowerCase();

const FISCAL_START_MONTH = 10; // ตุลาคม

// ปีปัจจุบันที่ใช้ตัดสินสิทธิ์ คำนวณล้วน ไม่แตะฐานข้อมูล
function currentAccessYear(date = new Date()) {
  const thaiYear = date.getFullYear() + 543;

  if (MODE !== "fiscal") return thaiYear;

  return date.getMonth() + 1 >= FISCAL_START_MONTH ? thaiYear + 1 : thaiYear;
}

// ตรวจว่าผู้ใช้คนนี้ใช้งานระบบได้ในปีนี้หรือไม่
// คืน { allowed, year, bypass }   bypass = true เมื่อเป็น superadmin
async function checkAccess(user, date = new Date()) {
  const year = currentAccessYear(date);

  if (user.role === "superadmin") {
    return { allowed: true, year, bypass: true };
  }

  const granted = await ChkUserYear.findOne({
    where: { user_id: user.user_id, year },
  });

  return { allowed: !!granted, year, bypass: false };
}

module.exports = {
  currentAccessYear,
  checkAccess,
  NO_ACCESS_MESSAGE,
  ACCESS_YEAR_MODE: MODE,
};
