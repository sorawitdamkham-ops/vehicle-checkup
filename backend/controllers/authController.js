const bcrypt = require("bcryptjs");
const ChkUser = require("../models/chk_user");
const ChkOrganize = require("../models/chk_organize");
const { checkAccess, currentAccessYear } = require("../services/accessYear");

// ── ค่าคงที่ ────────────────────────────────────────────
const MAX_FAILED = 5;                 // ล็อกบัญชีหลังผิดกี่ครั้ง
const LOCK_MINUTES = 15;              // ล็อกนานกี่นาที
const MIN_PASSWORD_LEN = 8;           // ความยาวรหัสผ่านขั้นต่ำ

// ── POST /auth/login ─────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { usercode, password } = req.body;

    if (!usercode || !password) {
      return res.status(400).json({ message: "กรุณากรอกรหัสผู้ใช้และรหัสผ่าน" });
    }

    // ดึง user พร้อม password_hash (scope withPassword)
    const user = await ChkUser.scope("withPassword").findOne({
      where: { usercode },
      include: [{ model: ChkOrganize, as: "organization", attributes: ["name"] }],
    });

    if (!user) {
      return res.status(401).json({ message: "รหัสผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" });
    }

    // ตรวจว่าถูกปิดใช้งานหรือไม่
    if (!user.is_active) {
      return res.status(403).json({ message: "บัญชีนี้ถูกระงับการใช้งาน" });
    }

    // ตรวจว่าถูกล็อกอยู่หรือไม่
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const remaining = Math.ceil((new Date(user.locked_until) - new Date()) / 60000);
      return res.status(423).json({
        message: `บัญชีถูกล็อกชั่วคราว กรุณารอ ${remaining} นาที`,
      });
    }

    // ตรวจรหัสผ่าน
    const valid = await bcrypt.compare(password, user.password_hash);

    if (!valid) {
      // เพิ่มจำนวนล็อกอินผิด
      const newCount = user.failed_login_count + 1;
      const updates = { failed_login_count: newCount };

      if (newCount >= MAX_FAILED) {
        updates.locked_until = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
        updates.failed_login_count = 0; // รีเซ็ตนับใหม่หลังปลดล็อก
      }

      await ChkUser.unscoped().update(updates, { where: { user_id: user.user_id } });

      if (newCount >= MAX_FAILED) {
        return res.status(423).json({
          message: `ใส่รหัสผ่านผิดครบ ${MAX_FAILED} ครั้ง บัญชีถูกล็อก ${LOCK_MINUTES} นาที`,
        });
      }

      return res.status(401).json({
        message: `รหัสผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (เหลืออีก ${MAX_FAILED - newCount} ครั้ง)`,
      });
    }

    // ── รหัสผ่านถูกแล้ว ตรวจสิทธิ์ใช้งานของปีนี้ ──────────
    // superadmin ผ่านตลอด ส่วนคนอื่นต้องมีชื่อใน chk_user_year ของปีนั้น
    const access = await checkAccess(user);

    if (!access.allowed) {
      return res.status(403).json({
        message: `บัญชีนี้ไม่มีสิทธิ์ใช้งานระบบในปี ${access.year} กรุณาติดต่อผู้ดูแลระบบ`,
        code: "NO_ACCESS_THIS_YEAR",
        year: access.year,
      });
    }

    // ── ล็อกอินสำเร็จ ──────────────────────────────────
    // รีเซ็ต failed count + ล็อก + อัปเดตเวลาล็อกอิน
    await ChkUser.unscoped().update(
      { failed_login_count: 0, locked_until: null, last_login_at: new Date() },
      { where: { user_id: user.user_id } },
    );

    // สร้าง session object (ไม่ส่ง password_hash กลับ)
    // กำหนดข้อมูลที่จะส่งกลับ
    const sessionUser = {
      user_id: user.user_id,
      usercode: user.usercode,
      name: user.name,
      position: user.position,
      orgid: user.orgid,
      // chk_organize มีคอลัมน์ชื่อ name (เดิมอ่าน orgname ซึ่งไม่มี จึงได้ "" ตลอด)
      orgname: user.organization?.name || "",
      role: user.role,
      must_change_password: !!user.must_change_password,
      // ปีที่ใช้ตัดสินสิทธิ์ตอนล็อกอิน (ไว้แสดง/ตรวจสอบ)
      access_year: access.year,
      // ปีตามปฏิทิน/ปีงบ ณ ตอนล็อกอิน middleware ใช้เทียบว่าข้ามปีไปแล้วหรือยัง
      year_checked: currentAccessYear(),
    };

    req.session.user = sessionUser;

    // บันทึก session ก่อนส่งผล
    req.session.save((err) => {
      if (err) {
        console.error("Session save error:", err);
        return res.status(500).json({ message: "เกิดข้อผิดพลาดภายในระบบ" });
      }
      // ส่ง response กลับไปให้ frontend
      return res.json(sessionUser);
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "เกิดข้อผิดพลาดภายในระบบ" });
  }
};

// ── GET /auth/check ──────────────────────────────────────
exports.checkAuth = (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ message: "ยังไม่ได้เข้าสู่ระบบ" });
  }

  // session ที่เปิดค้างไว้ข้ามปี ต้องล็อกอินใหม่เพื่อตรวจสิทธิ์ของปีใหม่
  // (superadmin ใช้งานได้ทุกปี จึงไม่ต้องเช็ค)
  const user = req.session.user;

  if (
    user.role !== "superadmin" &&
    user.year_checked &&
    user.year_checked !== currentAccessYear()
  ) {
    return res.status(401).json({
      message: "ขึ้นปีใหม่แล้ว กรุณาเข้าสู่ระบบอีกครั้ง",
      code: "YEAR_CHANGED",
    });
  }

  return res.json(user);
};

// ── POST /auth/logout ────────────────────────────────────
exports.logout = (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("Logout error:", err);
      return res.status(500).json({ message: "เกิดข้อผิดพลาดขณะออกจากระบบ" });
    }
    res.clearCookie(process.env.SESSION_NAME || "connect.sid");
    return res.json({ message: "ออกจากระบบสำเร็จ" });
  });
};

// ── POST /auth/change-password ───────────────────────────
exports.changePassword = async (req, res) => {
  try {
    if (!req.session.user) {
      return res.status(401).json({ message: "ยังไม่ได้เข้าสู่ระบบ" });
    }

    const { current_password, new_password, confirm_password } = req.body;

    if (!current_password || !new_password || !confirm_password) {
      return res.status(400).json({ message: "กรุณากรอกข้อมูลให้ครบ" });
    }

    if (new_password !== confirm_password) {
      return res.status(400).json({ message: "รหัสผ่านใหม่ไม่ตรงกัน" });
    }

    if (new_password.length < MIN_PASSWORD_LEN) {
      return res.status(400).json({ message: `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD_LEN} ตัวอักษร` });
    }

    // ตรวจว่ารหัสเดิมถูกต้อง
    const user = await ChkUser.scope("withPassword").findByPk(req.session.user.user_id);

    if (!user) {
      return res.status(404).json({ message: "ไม่พบผู้ใช้งาน" });
    }

    const valid = await bcrypt.compare(current_password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ message: "รหัสผ่านเดิมไม่ถูกต้อง" });
    }

    // ห้ามตั้งรหัสเดิมซ้ำ
    const sameAsOld = await bcrypt.compare(new_password, user.password_hash);
    if (sameAsOld) {
      return res.status(400).json({ message: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม" });
    }

    // อัปเดตรหัสผ่าน
    const hash = await bcrypt.hash(new_password, 10);
    await ChkUser.unscoped().update(
      { password_hash: hash, must_change_password: 0, password_changed_at: new Date() },
      { where: { user_id: user.user_id } },
    );

    // อัปเดต session
    req.session.user.must_change_password = false;

    return res.json({ message: "เปลี่ยนรหัสผ่านสำเร็จ" });
  } catch (error) {
    console.error("Change password error:", error);
    return res.status(500).json({ message: "เกิดข้อผิดพลาดภายในระบบ" });
  }
};
