// ลืมรหัสผ่าน: ขอ OTP -> ยืนยัน OTP -> ตั้งรหัสใหม่
//
// 3 จังหวะ แต่กระบวนการ OTP จบที่จังหวะที่ 2
// จังหวะที่ 3 ใช้ "ความจำใน session" เป็นตัวยืนยันว่าเพิ่งผ่าน OTP มา
// ไม่ใช้โทเคนที่ผู้ใช้ต้องกรอกเอง (ผู้ใช้ไม่ต้องรู้ว่ามีสิ่งนี้อยู่)
//
// หลักสำคัญ: ทุก endpoint ต้องไม่บอกว่ารหัสพนักงานนี้มีอยู่จริงหรือไม่
// ไม่งั้นหน้า login จะกลายเป็นเครื่องมือไล่หารหัสพนักงานที่ใช้งานได้
const bcrypt = require("bcryptjs");
const { ChkUser } = require("../models");
const otpService = require("../services/otpService");
const { sendMail } = require("../services/mailer");
const { passwordResetOtp } = require("../services/mailTemplates");

const PURPOSE = "reset";
const MIN_PASSWORD_LEN = 8;
const VERIFY_WINDOW_MINUTES = 10; // ผ่าน OTP แล้วมีเวลาตั้งรหัสใหม่กี่นาที

// ข้อความเดียวที่ตอบกลับเสมอ ไม่ว่าจะเจอบัญชีหรือไม่
const GENERIC_SENT =
  "หากรหัสพนักงานนี้มีอยู่ในระบบ เราได้ส่งรหัส OTP ไปที่อีเมลที่ลงทะเบียนไว้แล้ว "
  + "กรุณาตรวจสอบกล่องจดหมาย (รวมถึงอีเมลขยะ)";

const clientIp = (req) =>
  (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip || null;

// ปกปิดอีเมลไว้ให้ผู้ใช้พอเดาออกว่าเป็นกล่องไหน แต่คนอื่นเอาไปใช้ไม่ได้
// somchai@gmail.com -> so*****@gmail.com
function maskEmail(email) {
  if (!email || !email.includes("@")) return null;
  const [name, domain] = email.split("@");
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${"*".repeat(Math.max(name.length - head.length, 1))}@${domain}`;
}

// ───────────────────────────────────────────────────────────
// POST /auth/forgot-password   body: { usercode }
// ส่ง OTP เข้าอีเมลที่ผูกไว้กับรหัสพนักงาน
exports.forgotPassword = async (req, res) => {
  try {
    const usercode = String(req.body?.usercode || "").trim();
    if (!usercode) {
      return res.status(400).json({ message: "กรุณากรอกรหัสพนักงาน" });
    }

    const user = await ChkUser.findOne({ where: { usercode } });

    // บัญชีที่ถูกล็อกชั่วคราวยังขอ OTP ได้
    // เพราะคนที่ลืมรหัสจริง ๆ มักกรอกผิดจนโดนล็อกก่อนแล้วค่อยนึกได้ว่ามีปุ่มนี้
    // ถ้าห้ามจะกลายเป็นทางตัน
    const usable = user && user.is_active && user.email;

    if (!usable) {
      // ไม่มีบัญชี / ปิดใช้งาน / ไม่มีอีเมล -> ตอบเหมือนกรณีสำเร็จ
      // แต่จดไว้ใน log ให้ผู้ดูแลตามได้
      if (user && !user.email) {
        console.warn(`[reset] ${usercode} ไม่มีอีเมลในระบบ ต้องให้ผู้ดูแลรีเซ็ตให้`);
      }
      return res.json({ message: GENERIC_SENT });
    }

    const limit = await otpService.checkRateLimit(user.user_id, PURPOSE);
    if (!limit.ok) {
      return res.status(429).json({
        message: limit.waitSeconds
          ? `ขอรหัสถี่เกินไป กรุณารออีก ${limit.waitSeconds} วินาที`
          : "ขอรหัสเกินจำนวนที่กำหนด กรุณาลองใหม่ในภายหลัง",
        code: "RATE_LIMITED",
        wait_seconds: limit.waitSeconds,
      });
    }

    const otp = await otpService.issueOtp(user.user_id, PURPOSE, clientIp(req));

    const mail = await sendMail({
      to: user.email,
      ...passwordResetOtp({
        name: user.name,
        code: otp.code,
        expireMinutes: otp.expireMinutes,
        maxAttempts: otpService.MAX_ATTEMPTS,
      }),
    });

    if (!mail.sent) {
      console.error(`[reset] ส่ง OTP ให้ ${usercode} ไม่สำเร็จ: ${mail.reason}`);
    }

    return res.json({
      message: GENERIC_SENT,
      // บอกแค่อีเมลที่ปกปิดไว้ ช่วยให้ผู้ใช้รู้ว่าต้องไปเปิดกล่องไหน
      email_hint: maskEmail(user.email),
      expire_minutes: otp.expireMinutes,
    });
  } catch (error) {
    console.error("forgotPassword error:", error);
    return res.status(500).json({ message: "เกิดข้อผิดพลาดภายในระบบ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /auth/verify-otp   body: { usercode, otp }
// ตรวจ OTP -> ผ่านแล้วจดไว้ใน session ว่าคนนี้ยืนยันตัวตนแล้ว
// กระบวนการ OTP จบตรงนี้ ใบนั้นถูกปิดทิ้งทันที
exports.verifyOtp = async (req, res) => {
  try {
    const usercode = String(req.body?.usercode || "").trim();
    const code = String(req.body?.otp || "").trim();

    if (!usercode || !code) {
      return res.status(400).json({ message: "กรุณากรอกรหัสพนักงานและรหัส OTP" });
    }

    const user = await ChkUser.findOne({ where: { usercode } });

    // ไม่มีบัญชีก็ตอบเหมือน OTP ผิด ไม่บอกว่าบัญชีไม่มีอยู่
    if (!user || !user.is_active) {
      return res.status(400).json({ message: "รหัส OTP ไม่ถูกต้อง", code: "INVALID_OTP" });
    }

    const result = await otpService.verifyOtp(user.user_id, PURPOSE, code);
    if (!result.ok) {
      return res.status(400).json({
        message: result.reason,
        code: "INVALID_OTP",
        attempts_left: result.attemptsLeft,
      });
    }

    // จดไว้ใน session ว่าผ่าน OTP แล้ว แทนการออกโทเคนให้ผู้ใช้ถือ
    req.session.passwordReset = {
      user_id: user.user_id,
      usercode: user.usercode,
      expires_at: Date.now() + VERIFY_WINDOW_MINUTES * 60 * 1000,
    };

    return req.session.save((err) => {
      if (err) {
        console.error("verifyOtp session save error:", err);
        return res.status(500).json({ message: "เกิดข้อผิดพลาดภายในระบบ" });
      }
      return res.json({
        message: "ยืนยันตัวตนเรียบร้อย กรุณาตั้งรหัสผ่านใหม่",
        valid_minutes: VERIFY_WINDOW_MINUTES,
      });
    });
  } catch (error) {
    console.error("verifyOtp error:", error);
    return res.status(500).json({ message: "เกิดข้อผิดพลาดภายในระบบ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /auth/reset-password   body: { new_password, confirm_password }
// ใช้ความจำใน session ที่จดไว้ตอนผ่าน OTP
exports.resetPassword = async (req, res) => {
  try {
    const ticket = req.session.passwordReset;

    if (!ticket || ticket.expires_at < Date.now()) {
      delete req.session.passwordReset;
      return res.status(401).json({
        message: "หมดเวลายืนยันตัวตน กรุณาขอรหัส OTP ใหม่",
        code: "VERIFY_EXPIRED",
      });
    }

    const { new_password, confirm_password } = req.body || {};

    // ตรวจรูปแบบรหัสใหม่ให้ผ่านก่อน จะได้ไม่เสียสิทธิ์ที่ยืนยันตัวตนมาแล้วฟรี ๆ
    if (!new_password || !confirm_password) {
      return res.status(400).json({ message: "กรุณากรอกรหัสผ่านใหม่ให้ครบ" });
    }
    if (new_password !== confirm_password) {
      return res.status(400).json({ message: "รหัสผ่านใหม่ไม่ตรงกัน" });
    }
    if (new_password.length < MIN_PASSWORD_LEN) {
      return res.status(400).json({
        message: `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD_LEN} ตัวอักษร`,
      });
    }

    const user = await ChkUser.scope("withPassword").findByPk(ticket.user_id);
    if (!user) {
      delete req.session.passwordReset;
      return res.status(404).json({ message: "ไม่พบผู้ใช้งาน" });
    }

    const sameAsOld = await bcrypt.compare(new_password, user.password_hash);
    if (sameAsOld) {
      return res.status(400).json({ message: "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม" });
    }

    await ChkUser.unscoped().update(
      {
        password_hash: await bcrypt.hash(new_password, 10),
        must_change_password: 0,
        password_changed_at: new Date(),
        // ตั้งรหัสใหม่ได้แล้วก็ปลดล็อกบัญชีให้เลย
        // คนที่ลืมรหัสมักกรอกผิดจนโดนล็อกก่อนจะมากดปุ่มนี้
        failed_login_count: 0,
        locked_until: null,
      },
      { where: { user_id: user.user_id } },
    );

    // ใช้สิทธิ์แล้วต้องทิ้งทันที กดซ้ำไม่ได้
    delete req.session.passwordReset;

    return res.json({ message: "ตั้งรหัสผ่านใหม่เรียบร้อย กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่" });
  } catch (error) {
    console.error("resetPassword error:", error);
    return res.status(500).json({ message: "เกิดข้อผิดพลาดภายในระบบ" });
  }
};
