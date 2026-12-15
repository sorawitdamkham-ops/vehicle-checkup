// ค่าตั้งกลางของการทดสอบอัตโนมัติ (ใช้ทั้ง playwright.config.js, สคริปต์ล้างฐาน และไฟล์เทสต์)
//
// หลักการ: เทสต์ไม่แตะฐานข้อมูลและเซิร์ฟเวอร์ที่ใช้งานอยู่เลย
// - ฐานข้อมูลแยกชื่อ <DEV_DB_NAME>_e2e สร้างใหม่จาก migration + seed ทุกครั้งที่รัน
// - เปิด backend และ frontend ชุดที่สองคนละพอร์ต (3101 / 8181) ใช้กับเทสต์อย่างเดียว
// - ปิดการส่งอีเมล (DEV_MAIL_ENABLED=false) และผู้ใช้จาก seed ใช้อีเมล @example.com ทั้งหมด
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const BACKEND_DIR = path.join(ROOT, "backend");
const FRONTEND_DIR = path.join(ROOT, "frontend");

// อ่าน backend/.env เพื่อเอาชื่อผู้ใช้/รหัสผ่านฐานข้อมูล (ไม่แก้ไฟล์นี้)
require("dotenv").config({ path: path.join(BACKEND_DIR, ".env") });

if ((process.env.NODE_ENV || "development") === "production") {
  throw new Error("ห้ามรันเทสต์อัตโนมัติบนเครื่องที่ตั้ง NODE_ENV=production");
}

const SOURCE_DB = process.env.DEV_DB_NAME || "vehicle_checkup";
const DB_NAME = process.env.E2E_DB_NAME || `${SOURCE_DB}_e2e`;

// กันพลาดชั้นแรก: ชื่อฐานของเทสต์ต้องลงท้าย _e2e และต้องไม่ใช่ฐานที่ใช้งานจริง
if (!/_e2e$/.test(DB_NAME) || DB_NAME === SOURCE_DB) {
  throw new Error(`ชื่อฐานข้อมูลของเทสต์ต้องลงท้ายด้วย _e2e (ได้ ${DB_NAME})`);
}

const API_PORT = Number(process.env.E2E_API_PORT || 3101);
const WEB_PORT = Number(process.env.E2E_WEB_PORT || 8181);
const API_URL = `http://localhost:${API_PORT}/api/v1/checkup`;
const WEB_URL = `http://localhost:${WEB_PORT}/checkupapp/`;

// รหัสผ่านของผู้ใช้ทุกคนในฐานทดสอบ (ส่งให้ seed ผ่าน SEED_DEMO_PASSWORD)
const PASSWORD = "E2e#Test2026";

// บทบาทในเทสต์ ตรงกับผู้ใช้ที่ seed สร้าง (database/seed/demo.js)
// O0001 = กพน-ห. (superadmin) / O0002 = อสน. (ฝ่ายเจ้าของรถทดสอบ) / O0003 = อสก. (คนละฝ่าย)
const USERS = {
  S1: { usercode: "100001", role: "superadmin" },
  S2: { usercode: "100002", role: "superadmin" },
  A1: { usercode: "200001", role: "admin" }, // ผู้ตรวจ ฝ่าย อสน.
  A2: { usercode: "200002", role: "admin" }, // ผู้ลงนาม ฝ่าย อสน.
  A3: { usercode: "300001", role: "admin" }, // คนละฝ่าย (อสก.)
  LOGIN: { usercode: "200003", role: "admin" }, // ใช้ทดสอบเข้า/ออกจากระบบ
  LOCK: { usercode: "200005", role: "admin" }, // ใช้ทดสอบล็อกบัญชี
  NO_EMAIL: { usercode: "300002", role: "admin" }, // reset-db ลบอีเมลออก (ทดสอบขอ OTP)
  INACTIVE: { usercode: "300003", role: "admin" }, // reset-db ปิดใช้งาน (ทดสอบขอ OTP)
  NO_ACCESS: { usercode: "300004", role: "admin" }, // reset-db ถอดสิทธิ์รายปี (ทดสอบขอ OTP และเข้าสู่ระบบ)
};

// รหัสที่ไม่มีในระบบ (ทดสอบขอ OTP)
const UNKNOWN_USERCODE = "999999";

const OWNER_ORG = "O0002";

// ลิงก์ฟอร์มแจ้งปัญหาที่เทสต์ส่งให้หน้าเว็บ (ไม่ใช่ลิงก์จริง เทสต์ไม่ได้เปิดไปที่นั่น)
const FEEDBACK_URL = "https://forms.example.com/e2e-feedback";

// รถทดสอบที่สคริปต์ล้างฐานเพิ่มให้ (ทะเบียนขึ้นต้น "ทดสอบ" ไม่ซ้ำกับรถจาก seed)
const VEHICLES = {
  MAIN: { plate_no: "ทดสอบ 1001", form_id: 1, ageYears: 3 }, // ยังไม่ถึงเกณฑ์ ตรอ. (7 ปี) → ผู้อนุมัติคนสุดท้ายกรอกคะแนน
  RETURN: { plate_no: "ทดสอบ 1002", form_id: 1, ageYears: 10 }, // ถึงเกณฑ์ ตรอ. → ผู้ตรวจเลือกผ่าน/ไม่ผ่าน
  OTHER: { plate_no: "ทดสอบ 1003", form_id: 4, ageYears: 2 }, // รถจักรยานยนต์ ใช้ทดสอบสิทธิ์ข้ามฝ่าย
  // ใช้ใน 07-concurrency (หลายคนกดพร้อมกัน)
  C_START: { plate_no: "ทดสอบ 2001", form_id: 1, ageYears: 3 }, // 2 คนกดเริ่มตรวจพร้อมกัน
  C_APPROVE: { plate_no: "ทดสอบ 2002", form_id: 1, ageYears: 3 }, // 2 คนกดอนุมัติพร้อมกัน
  C_PHOTO_A: { plate_no: "ทดสอบ 2003", form_id: 1, ageYears: 3 }, // แนบรูปพร้อมกัน (A1)
  C_PHOTO_B: { plate_no: "ทดสอบ 2004", form_id: 2, ageYears: 3 }, // แนบรูปพร้อมกัน (A2)
};

const authFile = (role) => path.join(__dirname, ".auth", `${role}.json`);

module.exports = {
  ROOT,
  BACKEND_DIR,
  FRONTEND_DIR,
  SOURCE_DB,
  DB_NAME,
  API_PORT,
  WEB_PORT,
  API_URL,
  WEB_URL,
  PASSWORD,
  USERS,
  UNKNOWN_USERCODE,
  OWNER_ORG,
  FEEDBACK_URL,
  VEHICLES,
  authFile,
};
