// กฎและตัวช่วยเรื่องข้อมูลผู้ใช้
// แยกจาก controller เพื่อให้หน้า CRUD (5.4) กับตัวนำเข้ารายชื่อ (5.6) ใช้กฎชุดเดียวกัน

const crypto = require("crypto");

const ROLES = ["superadmin", "admin"];
const MIN_PASSWORD_LEN = 8;

const clean = (v) => String(v === undefined || v === null ? "" : v).trim();

// รหัสผ่านชั่วคราว: อ่านออกง่าย ไม่มีตัวที่สับสน (0 O o 1 l I)
// ผู้ใช้ถูกบังคับเปลี่ยนตอนล็อกอินครั้งแรกอยู่แล้ว
const SAFE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

function generateTempPassword(length = 10) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += SAFE_CHARS[bytes[i] % SAFE_CHARS.length];
  return out;
}

function isValidEmail(email) {
  const value = clean(email);
  if (!value) return true; // ไม่บังคับกรอก
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 255;
}

// ตรวจข้อมูลผู้ใช้ก่อนบันทึก คืน array ข้อความที่ผิด (ว่าง = ผ่าน)
function validateUser(input, { isNew = true } = {}) {
  const errors = [];

  const usercode = clean(input.usercode);
  if (!usercode) errors.push("กรุณากรอกรหัสพนักงาน");
  if (usercode.length > 20) errors.push("รหัสพนักงานยาวเกิน 20 ตัวอักษร");

  if (!clean(input.name)) errors.push("กรุณากรอกชื่อ-สกุล");
  if (clean(input.name).length > 255) errors.push("ชื่อ-สกุลยาวเกินไป");

  if (!isValidEmail(input.email)) errors.push("รูปแบบอีเมลไม่ถูกต้อง");
  if (clean(input.tel).length > 20) errors.push("เบอร์โทรยาวเกิน 20 ตัวอักษร");
  if (clean(input.position).length > 255) errors.push("ตำแหน่งยาวเกินไป");

  if (!clean(input.orgid)) errors.push("กรุณาเลือกฝ่ายที่สังกัด");

  if (!ROLES.includes(clean(input.role))) {
    errors.push("สิทธิ์ต้องเป็น superadmin หรือ admin");
  }

  if (input.is_active !== undefined && ![0, 1].includes(Number(input.is_active))) {
    errors.push("สถานะบัญชีต้องเป็น ใช้งาน หรือ ปิดใช้งาน");
  }

  if (!isNew && !input.user_id) errors.push("ไม่พบรหัสผู้ใช้ที่จะแก้ไข");

  return errors;
}

// แปลงข้อมูลที่รับมาให้อยู่ในรูปที่บันทึกลงตารางได้ (ไม่รวมรหัสผ่าน)
function toUserRow(input) {
  return {
    usercode: clean(input.usercode),
    name: clean(input.name),
    position: clean(input.position) || null,
    tel: clean(input.tel) || null,
    email: clean(input.email) || null,
    orgid: clean(input.orgid),
    unit_id: input.unit_id ? Number(input.unit_id) : null,
    role: clean(input.role),
    is_active: Number(input.is_active) === 0 ? 0 : 1,
  };
}

// ปีสิทธิ์ใช้งานต้องเป็น พ.ศ. ที่สมเหตุสมผล
function validateAccessYear(year) {
  const value = Number(year);
  if (!Number.isInteger(value)) return "ปีต้องเป็นตัวเลข";
  if (value < 2500 || value > 2700) return "ปีต้องเป็น พ.ศ. เช่น 2569";
  return null;
}

module.exports = {
  ROLES,
  MIN_PASSWORD_LEN,
  generateTempPassword,
  isValidEmail,
  validateUser,
  toUserRow,
  validateAccessYear,
};
