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
// ตรวจว่ามี session.user หรือไม่ (แทน passport isAuthenticated)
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

// ── blockIfMustChangePassword ───────────────────────────
// ถ้าผู้ใช้ยังไม่ได้เปลี่ยนรหัสชั่วคราว → บล็อกทุก endpoint ยกเว้น change-password + logout
const blockIfMustChangePassword = (req, res, next) => {
  if (!req.session?.user) {
    return next(); // ยังไม่ login → ปล่อยไปให้ requireAuth จัดการ
  }

  if (req.session.user.must_change_password) {
    // อนุญาตเฉพาะ change-password กับ logout
    const allowed = ["/auth/change-password", "/auth/logout", "/auth/check"];
    const path = req.path;
    if (allowed.some((p) => path.endsWith(p))) {
      return next();
    }
    return res.status(403).json({
      message: "กรุณาเปลี่ยนรหัสผ่านก่อนใช้งานระบบ",
      must_change_password: true,
    });
  }

  return next();
};

module.exports = {
  requireAuth,          // แทน authMiddleware เดิม
  isYearExpired,
  requireRole,
  blockIfMustChangePassword,

  // alias เพื่อ backward-compatible กับโค้ดเดิมที่ require { authMiddleware }
  authMiddleware: requireAuth,
};
