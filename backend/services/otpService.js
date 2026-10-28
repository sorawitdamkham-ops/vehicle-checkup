// OTP สำหรับลืมรหัสผ่าน
//
// หลักการที่ยึด
//   1. เก็บเป็น hash ไม่เก็บเลขตรง ๆ  ถ้าฐานข้อมูลหลุด คนเห็นก็เอาไปใช้ไม่ได้
//   2. หมดอายุเร็ว                    ลดช่วงเวลาที่เมลค้างในกล่องแล้วมีคนอื่นเห็น
//   3. จำกัดจำนวนครั้งที่กรอกผิด        6 หลักมีล้านแบบก็จริง แต่บอตยิงได้วินาทีละพัน
//   4. ใช้ได้ครั้งเดียว                 กันคนที่เห็นเมลย้อนหลังเอาไปใช้ซ้ำ
//   5. จำกัดการ "ขอ" ไม่ใช่แค่การ "กรอก"
//      ข้อนี้สำคัญเป็นพิเศษกับระบบเรา เพราะ Gmail ฟรีส่งได้ราว 500 ฉบับ/วัน
//      ถ้าใครกดขอรัว ๆ โควตาหมด อีเมลแจ้งผู้ลงนามจะส่งไม่ออกไปด้วย
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { Op } = require("sequelize");
const { ChkOtp } = require("../models");

const OTP_LENGTH = 6;
const EXPIRE_MINUTES = 10; // อายุของ OTP
const MAX_ATTEMPTS = 5; // กรอกผิดได้กี่ครั้งก่อนยกเลิกใบนั้น
const COOLDOWN_SECONDS = 60; // ขอใหม่ได้ทุกกี่วินาที
const MAX_PER_HOUR = 5; // ขอได้กี่ครั้งต่อชั่วโมงต่อบัญชี

// สุ่มเลข 6 หลักแบบที่เดาทางไม่ได้
// ใช้ crypto ไม่ใช้ Math.random เพราะ Math.random เดาลำดับถัดไปได้ถ้ารู้ค่าก่อนหน้า
function generateCode() {
  const max = 10 ** OTP_LENGTH;
  return String(crypto.randomInt(0, max)).padStart(OTP_LENGTH, "0");
}

const minutesAgo = (n) => new Date(Date.now() - n * 60 * 1000);

/**
 * ตรวจว่าขอ OTP ใหม่ได้หรือยัง
 * คืน { ok } หรือ { ok: false, reason, waitSeconds }
 */
async function checkRateLimit(userId, purpose) {
  const last = await ChkOtp.findOne({
    where: { user_id: userId, purpose },
    order: [["created_at", "DESC"]],
  });

  if (last) {
    const elapsed = (Date.now() - new Date(last.created_at).getTime()) / 1000;
    if (elapsed < COOLDOWN_SECONDS) {
      return {
        ok: false,
        reason: "ขอรหัสถี่เกินไป",
        waitSeconds: Math.ceil(COOLDOWN_SECONDS - elapsed),
      };
    }
  }

  const recent = await ChkOtp.count({
    where: { user_id: userId, purpose, created_at: { [Op.gte]: minutesAgo(60) } },
  });
  if (recent >= MAX_PER_HOUR) {
    return { ok: false, reason: "ขอรหัสเกินจำนวนที่กำหนดในหนึ่งชั่วโมง", waitSeconds: null };
  }

  return { ok: true };
}

/**
 * ออก OTP ใบใหม่ (ยกเลิกใบเก่าที่ยังไม่ใช้ทั้งหมด)
 * คืนเลข OTP ตัวจริงกลับไปให้ผู้เรียกเอาไปใส่อีเมล — ที่อื่นต้องไม่เก็บค่านี้ไว้
 */
async function issueOtp(userId, purpose, requestIp) {
  // ใบเก่าที่ยังไม่ใช้ต้องตายทันทีที่ออกใบใหม่
  // ไม่งั้นจะมี OTP ที่ใช้ได้พร้อมกันหลายใบ ซึ่งเพิ่มโอกาสเดาถูก
  await ChkOtp.update(
    { used_at: new Date() },
    { where: { user_id: userId, purpose, used_at: null } },
  );

  const code = generateCode();
  const row = await ChkOtp.create({
    user_id: userId,
    purpose,
    otp_hash: await bcrypt.hash(code, 10),
    expires_at: new Date(Date.now() + EXPIRE_MINUTES * 60 * 1000),
    request_ip: requestIp || null,
  });

  return { code, otpId: row.otp_id, expiresAt: row.expires_at, expireMinutes: EXPIRE_MINUTES };
}

/**
 * ตรวจ OTP ที่ผู้ใช้กรอกมา
 * ถ้าถูกต้องจะปิดใบนั้นทันที (ใช้ได้ครั้งเดียว)
 *
 * คืน { ok: true } หรือ { ok: false, reason, attemptsLeft }
 */
async function verifyOtp(userId, purpose, code) {
  const row = await ChkOtp.findOne({
    where: { user_id: userId, purpose, used_at: null },
    order: [["created_at", "DESC"]],
  });

  if (!row) return { ok: false, reason: "ไม่พบรหัสที่ยังใช้ได้ กรุณาขอรหัสใหม่" };

  if (new Date(row.expires_at).getTime() < Date.now()) {
    await row.update({ used_at: new Date() });
    return { ok: false, reason: "รหัสหมดอายุแล้ว กรุณาขอรหัสใหม่" };
  }

  if (row.attempt_count >= MAX_ATTEMPTS) {
    await row.update({ used_at: new Date() });
    return { ok: false, reason: "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณาขอรหัสใหม่" };
  }

  const match = await bcrypt.compare(String(code || ""), row.otp_hash);

  if (!match) {
    const attempts = row.attempt_count + 1;
    // นับครั้งที่ผิดก่อน แล้วค่อยดูว่าเกินหรือยัง
    // ถ้าเกินให้ปิดใบนี้ทิ้งเลย ผู้ใช้ต้องขอใหม่
    const exhausted = attempts >= MAX_ATTEMPTS;
    await row.update({
      attempt_count: attempts,
      used_at: exhausted ? new Date() : null,
    });
    return {
      ok: false,
      reason: exhausted
        ? "กรอกรหัสผิดเกินจำนวนที่กำหนด กรุณาขอรหัสใหม่"
        : "รหัสไม่ถูกต้อง",
      attemptsLeft: exhausted ? 0 : MAX_ATTEMPTS - attempts,
    };
  }

  // ถูกต้อง -> ปิดใบนี้ทันที กระบวนการ OTP จบตรงนี้
  await row.update({ used_at: new Date() });
  return { ok: true };
}

module.exports = {
  issueOtp,
  verifyOtp,
  checkRateLimit,
  OTP_LENGTH,
  EXPIRE_MINUTES,
  MAX_ATTEMPTS,
  COOLDOWN_SECONDS,
};
