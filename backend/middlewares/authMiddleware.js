const { currentAccessYear } = require("../services/accessYear");

// ── isYearExpired ───────────────────────────────────────
// session ที่เปิดค้างไว้จนข้ามปี ต้องล็อกอินใหม่เพื่อให้ระบบตรวจสิทธิ์ของปีใหม่
// เทียบด้วยค่าที่คำนวณล้วน ไม่ยิงฐานข้อมูลทุก request
// (superadmin ใช้งานได้ทุกปี จึงไม่ต้องเช็ค)
const isYearExpired = (sessionUser) =>
  sessionUser.role !== "superadmin" &&
  !!sessionUser.year_checked &&
  sessionUser.year_checked !== currentAccessYear();

// ── requireAuth ──────────────────────────────────────────
// ตรวจว่ามี session.user หรือไม่
const requireAuth = (req, res, next) => {
  if (req.session && req.session.user) {
    if (isYearExpired(req.session.user)) {
      return res.status(401).json({
        message: "ขึ้นปีใหม่แล้ว กรุณาเข้าสู่ระบบอีกครั้ง",
        code: "YEAR_CHANGED",
      });
    }

    req.user = req.session.user;       // ให้ controller เข้าถึง req.user ได้เหมือนเดิม
    return next();
  }
  return res.status(401).json({ message: "กรุณาเข้าสู่ระบบ" });
};

// ── แดชบอร์ดสาธารณะ (2026-12-04) ─────────────────────────
// หัวหน้ากองให้แดชบอร์ด 2 หน้าเปิดได้โดยไม่ต้องเข้าสู่ระบบ (ลิงก์บนเว็บ อหท. ใช้ใน intranet)
// รวมหน้าต่างรายละเอียดรถและรายงาน PDF จึงเปิดเฉพาะ "การอ่าน" (GET) ที่หน้าพวกนั้นใช้
// การเขียนทุกชนิด (POST / PUT / DELETE) และ GET อื่นนอกรายการนี้ ยังต้องเข้าสู่ระบบเหมือนเดิม
//
// path นับจากหลัง BASE (/api/v1/checkup) เพราะใช้คู่กับ app.use(BASE, ...)
// เลขรอบตรวจต้องเป็นตัวเลขล้วน กันไม่ให้ไปโดนเส้นอื่นที่ขึ้นต้นเหมือนกัน เช่น /vehicle-inspection/pending-signatures
const PUBLIC_READ_PATHS = [
  /^\/dashboard\/(overview|orgs)$/, // แดชบอร์ดรวม / รายชื่อหน่วยงานในช่องค้นหา
  /^\/dashboard\/org\/[^/]+$/, // แดชบอร์ดรายหน่วยงาน
  /^\/dashboard\/vehicle\/\d+\/history$/, // ประวัติการตรวจทุกปีของยานพาหนะ 1 คัน
  /^\/plan\/year$/, // รายการปีในช่องเลือกปี
  /^\/vehicle-inspection\/\d+$/, // ผลตรวจ (รายงาน PDF)
  /^\/vehicle-inspection\/\d+\/signers$/, // ผู้ลงนาม/ผู้อนุมัติ (หน้าต่างรายละเอียดรถ + PDF)
  /^\/vehicle-inspection\/\d+\/files$/, // รูปประกอบการตรวจ (PDF)
  /^\/vehicle-inspection\/\d+\/files\/kind\/[a-z_]+$/, // รูปดัดแปลง/เอกสาร/รูปจุดชำรุด (PDF)
  /^\/uploads\/[^/]+$/, // ไฟล์รูปที่ PDF โหลดมาวาง
];

const isPublicRead = (req) =>
  (req.method === "GET" || req.method === "HEAD") && PUBLIC_READ_PATHS.some((re) => re.test(req.path));

// ── requireAuthExceptPublicRead ─────────────────────────
// ใช้แทน requireAuth ที่ index.js (ด่านรวมของทุกเส้นหลังเข้าสู่ระบบ)
//   มี session -> เหมือน requireAuth ทุกอย่าง (คนที่เข้าสู่ระบบได้สิทธิ์เดิมครบ)
//   ไม่มี session + เป็น GET ในรายการข้างบน -> ผ่านในฐานะผู้ชม (req.user = null แก้ไขอะไรไม่ได้)
//   นอกนั้น -> 401 เหมือนเดิม
const requireAuthExceptPublicRead = (req, res, next) => {
  const sessionUser = req.session && req.session.user;
  if (sessionUser && !isYearExpired(sessionUser)) return requireAuth(req, res, next);
  if (isPublicRead(req)) {
    req.user = null;
    return next();
  }
  return requireAuth(req, res, next);
};

// ── requireRole ─────────────────────────────────────────
// สร้าง middleware ตรวจบทบาท (รับ array ของ role ที่อนุญาต)
// ใช้งาน: requireRole("superadmin") หรือ requireRole("superadmin", "admin")
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.session?.user) {
      return res.status(401).json({ message: "กรุณาเข้าสู่ระบบ" });
    }
    if (!allowedRoles.includes(req.session.user.role)) {
      return res.status(403).json({ message: "ไม่มีสิทธิ์เข้าถึง" });
    }
    req.user = req.session.user;
    return next();
  };
};

module.exports = {
  requireAuth,
  requireAuthExceptPublicRead,
  isPublicRead,
  isYearExpired,
  requireRole,
};
