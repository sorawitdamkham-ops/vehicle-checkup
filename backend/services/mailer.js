// ประตูเดียวที่ส่งอีเมลออกจากระบบ
//
// ทุกจุดที่ต้องแจ้งเตือนให้เรียกผ่านไฟล์นี้ ห้ามเรียก nodemailer ตรงๆ
// เหตุผล: วันหน้าถ้าย้ายไป SMTP ของ กฟผ. หรือเปลี่ยนไปใช้ช่องทางอื่น
// แก้ที่ไฟล์นี้ไฟล์เดียว ไม่ต้องตามแก้ทุกจุดที่แจ้งเตือน
//
// กฎเหล็ก: ฟังก์ชันในไฟล์นี้ "ห้าม throw" ออกไปข้างนอกเด็ดขาด
// เพราะทุกจุดที่เรียกใช้เป็นงานที่สำคัญกว่าการแจ้งเตือน (ลงนาม/ส่งผลตรวจ)
// ถ้าเมลส่งไม่ออกแล้วทำให้ลงนามไม่ได้ ถือว่าเสียมากกว่าได้
const nodemailer = require("nodemailer");
const { envValue, envBool } = require("../config/env");

// ตั้งเวลารอไว้ไม่ให้นาน เพราะผู้ใช้กำลังรอหน้าเว็บอยู่
const TIMEOUT_MS = 10000;

let transporter = null;
let warnedDisabled = false;

function config() {
  return {
    enabled: envBool("MAIL_ENABLED", false),
    host: envValue("SMTP_HOST"),
    port: Number(envValue("SMTP_PORT", "587")),
    user: envValue("SMTP_USER"),
    pass: envValue("SMTP_PASS"),
    fromName: envValue("SMTP_FROM_NAME", "ระบบตรวจสภาพยานพาหนะ กฟผ."),
    fromEmail: envValue("SMTP_FROM_EMAIL") || envValue("SMTP_USER"),
  };
}

function getTransporter() {
  if (transporter) return transporter;

  const c = config();
  transporter = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    // 465 = SSL ตั้งแต่เชื่อมต่อ, 587 = ต่อธรรมดาแล้วยกระดับเป็น TLS (STARTTLS)
    secure: c.port === 465,
    auth: { user: c.user, pass: c.pass },
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
  return transporter;
}

function isConfigured() {
  const c = config();
  return Boolean(c.enabled && c.host && c.user && c.pass && c.fromEmail);
}

/**
 * ส่งอีเมล 1 ฉบับ
 * คืนค่าเป็น { sent, reason } เสมอ ไม่เคยโยน error ออกมา
 *
 * @param {object} mail
 * @param {string} mail.to       อีเมลปลายทาง
 * @param {string} mail.subject  หัวข้อ
 * @param {string} mail.text     เนื้อหาแบบข้อความล้วน (เผื่อโปรแกรมอ่านเมลที่ไม่รองรับ HTML)
 * @param {string} mail.html     เนื้อหาแบบ HTML
 */
async function sendMail({ to, subject, text, html }) {
  if (!to) return { sent: false, reason: "ไม่มีอีเมลปลายทาง" };

  const c = config();

  if (!c.enabled) {
    // ปิดสวิตช์ไว้ (เช่นตอนทดสอบเรื่องอื่น) เตือนครั้งเดียวพอ ไม่ให้ log รก
    if (!warnedDisabled) {
      console.info("[mailer] MAIL_ENABLED=false ระบบจะไม่ส่งอีเมล");
      warnedDisabled = true;
    }
    return { sent: false, reason: "ปิดการส่งอีเมลไว้" };
  }

  if (!isConfigured()) {
    console.warn("[mailer] ตั้งค่า SMTP ไม่ครบใน .env จึงไม่ส่งอีเมล");
    return { sent: false, reason: "ตั้งค่า SMTP ไม่ครบ" };
  }

  try {
    const info = await getTransporter().sendMail({
      from: `"${c.fromName}" <${c.fromEmail}>`,
      to,
      subject,
      text,
      html,
    });
    console.info(`[mailer] ส่งถึง ${to} แล้ว (${subject})`);
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    // ตั้งใจกลืน error ไว้ตรงนี้ ไม่ให้กระทบงานหลักที่เรียกใช้
    console.error(`[mailer] ส่งถึง ${to} ไม่สำเร็จ:`, error.message);
    return { sent: false, reason: error.message };
  }
}

/**
 * ส่งหลายฉบับพร้อมกัน ใช้ตอนแจ้งผู้ลงนามหลายคนทีเดียว
 * ฉบับไหนพังก็ไม่กระทบฉบับอื่น
 */
async function sendMany(mails) {
  const results = await Promise.all(mails.map((m) => sendMail(m)));
  return {
    sent: results.filter((r) => r.sent).length,
    failed: results.filter((r) => !r.sent).length,
    results,
  };
}

// ตรวจการเชื่อมต่อ SMTP ใช้ตอนทดสอบการตั้งค่า
async function verify() {
  if (!isConfigured()) return { ok: false, reason: "ตั้งค่า SMTP ไม่ครบหรือปิดสวิตช์ไว้" };
  try {
    await getTransporter().verify();
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

module.exports = { sendMail, sendMany, verify, isConfigured };
