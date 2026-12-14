// กฎและตัวแปลงข้อมูลรถ
// แยกออกมาจาก controller เพื่อให้หน้า CRUD (5.3) กับตัวนำเข้า Excel (5.5)
// ใช้กฎชุดเดียวกัน ไม่ต้องเขียนซ้ำสองที่แล้วหลุดไม่ตรงกัน

// เลข กฟผ. ขึ้นต้นด้วย 2 หลักที่บอกประเภท ตรงกับ id ของแบบตรวจพอดี
//   01-xxxx -> แบบ 1   02-xxxx -> แบบ 2   03-xxxx -> แบบ 3   04-xxxx -> แบบ 4 (จักรยานยนต์)
const ASSET_PREFIX_TO_FORM = { "01": 1, "02": 2, "03": 3, "04": 4 };

// สถานะรถ (ตรงกับ COMMENT ของคอลัมน์ chk_vehicles.status, migration 014)
//   1 ใช้งาน       ตรวจตามปกติ และเป็นสถานะเดียวที่โผล่ในรายการสร้างแผนตรวจ
//   2 จำหน่าย      ตัดบัญชีแล้ว คนบันทึก ตัวนำเข้าห้ามแก้ค่านี้
//   3 ระงับการใช้งานชั่วคราว (เดิมเรียก "พักการตรวจ") ผู้ดูแลตั้งเอง หรือตัวนำเข้าตั้งให้เมื่อไม่อยู่ในบัญชีรอบล่าสุด ยังไม่ตัดบัญชี กลับมาเป็น 1 ได้
const VEHICLE_STATUS = { ACTIVE: 1, DISPOSED: 2, PAUSED: 3 };
const VEHICLE_STATUS_LABEL = { 1: "ใช้งาน", 2: "จำหน่าย", 3: "ระงับการใช้งานชั่วคราว" };
const VALID_STATUSES = [VEHICLE_STATUS.ACTIVE, VEHICLE_STATUS.DISPOSED, VEHICLE_STATUS.PAUSED];

const clean = (v) => String(v === undefined || v === null ? "" : v).trim();

// แปลงค่าสถานะที่รับมาให้เป็นค่าที่ใช้ได้ ค่าที่ไม่รู้จักถือเป็น "ใช้งาน"
const toStatus = (value) => (VALID_STATUSES.includes(Number(value)) ? Number(value) : VEHICLE_STATUS.ACTIVE);

// เดาแบบตรวจจากเลข กฟผ. ใช้เป็นค่าเริ่มต้นเท่านั้น ผู้ใช้แก้ทับได้
// คืน null ถ้ารูปแบบไม่ตรง จะได้ไม่เดามั่ว
function guessFormId(assetNo) {
  const match = /^\s*(\d{2})\s*-/.exec(clean(assetNo));
  if (!match) return null;
  return ASSET_PREFIX_TO_FORM[match[1]] || null;
}

// แปลงวันที่เป็น YYYY-MM-DD
// รับได้ทั้ง 2026-05-12 (ค.ศ.) และ 12/05/2569 (วัน/เดือน/ปี พ.ศ. แบบในไฟล์ Excel)
function toIsoDate(value) {
  const text = clean(value);
  if (!text) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) return isRealDate(+iso[1], +iso[2], +iso[3]) ? text : null;

  const thai = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (thai) {
    const day = +thai[1];
    const month = +thai[2];
    let year = +thai[3];

    // ปีมากกว่า 2400 ถือว่าเป็น พ.ศ. แปลงเป็น ค.ศ.
    if (year > 2400) year -= 543;

    if (!isRealDate(year, month, day)) return null;
    return `${year}-${pad(month)}-${pad(day)}`;
  }

  return null;
}

const pad = (n) => String(n).padStart(2, "0");

function isRealDate(year, month, day) {
  if (!year || !month || !day) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
  );
}

// ตรวจข้อมูลรถก่อนบันทึก คืน array ของข้อความที่ผิด (ว่าง = ผ่าน)
function validateVehicle(input, { isNew = true } = {}) {
  const errors = [];

  if (!clean(input.plate_no)) errors.push("กรุณากรอกทะเบียนยานพาหนะ");
  if (clean(input.plate_no).length > 20) errors.push("ทะเบียนยานพาหนะยาวเกิน 20 ตัวอักษร");
  if (clean(input.plate_province).length > 50) errors.push("จังหวัดยาวเกิน 50 ตัวอักษร");
  if (clean(input.asset_no).length > 30) errors.push("เลข กฟผ. ยาวเกิน 30 ตัวอักษร");
  if (clean(input.color).length > COLOR_MAX) errors.push(`สียาวเกิน ${COLOR_MAX} ตัวอักษร`);

  // หมายเลขคัสซีเป็นตัวระบุรถตอนนำเข้าซ้ำ (ไม่ซ้ำและไม่เปลี่ยน) จึงบังคับกรอก
  if (!clean(input.chassis_no)) errors.push("กรุณากรอกหมายเลขคัสซี");
  if (clean(input.chassis_no).length > 50) errors.push("หมายเลขคัสซียาวเกิน 50 ตัวอักษร");

  if (!clean(input.orgid)) errors.push("กรุณาเลือกฝ่ายที่สังกัด");

  const formId = Number(input.form_id);
  if (!Number.isInteger(formId) || formId < 1) errors.push("กรุณาเลือกแบบตรวจ");

  if (clean(input.first_use_date) && !toIsoDate(input.first_use_date)) {
    errors.push("วันจดทะเบียนไม่ถูกต้อง (ใช้รูปแบบ วัน/เดือน/ปี พ.ศ. หรือ ปี-เดือน-วัน ค.ศ.)");
  }

  const status = Number(input.status);
  if (input.status !== undefined && !VALID_STATUSES.includes(status)) {
    errors.push("สถานะต้องเป็น ใช้งาน ระงับการใช้งานชั่วคราว หรือ จำหน่าย");
  }

  if (!isNew && !input.vehicle_id) errors.push("ไม่พบรหัสยานพาหนะที่จะแก้ไข");

  return errors;
}

// แปลงข้อมูลที่รับมาให้อยู่ในรูปที่บันทึกลงตารางได้
function toVehicleRow(input) {
  return {
    asset_no: clean(input.asset_no) || null,
    plate_no: clean(input.plate_no),
    plate_province: clean(input.plate_province),
    chassis_no: clean(input.chassis_no) || null,
    engine_no: clean(input.engine_no) || null,
    brand: clean(input.brand) || null,
    model: clean(input.model) || null,
    vehicle_type: clean(input.vehicle_type) || null,
    color: clean(input.color) || null,
    fuel_type: clean(input.fuel_type) || null,
    first_use_date: toIsoDate(input.first_use_date),
    form_id: Number(input.form_id),
    orgid: clean(input.orgid),
    unit_id: input.unit_id ? Number(input.unit_id) : null,
    status: toStatus(input.status),
    note: clean(input.note) || null,
  };
}

// รายการลักษณะ/ประเภทรถที่พบในข้อมูลจริง ใช้เป็นตัวเลือกแนะนำ
// เป็นข้อความอิสระ พิมพ์เองได้ ไม่ได้บังคับให้เลือกจากรายการนี้
// สีรถ เป็นข้อความอิสระ รายการนี้เป็นแค่ตัวเลือกแนะนำ (หน้าจัดการยานพาหนะ / หน้าบันทึกผล)
const COLOR_MAX = 50;
const VEHICLE_COLOR_SUGGESTIONS = [
  "ขาว", "ดำ", "เทา", "บรอนซ์เงิน", "บรอนซ์ทอง", "น้ำตาล", "แดง", "ส้ม", "เหลือง",
  "เขียว", "ฟ้า", "น้ำเงิน", "ชมพู", "ม่วง",
];

const VEHICLE_TYPE_SUGGESTIONS = [
  "รถเก๋ง",
  "รถตรวจการณ์",
  "รถพยาบาล",
  "รถยนต์นั่ง 2 ตอน 2 แถว",
  "รถยนต์นั่ง 2 ตอน ท้ายบรรทุก",
  "รถนั่ง 2 แถวโดยสารที่มีที่นั่งไม่เกิน 12 ที่นั่ง",
  "รถตู้โดยสารที่มีที่นั่งไม่เกิน 12 ที่นั่ง",
  "รถยนต์โดยสารที่มีที่นั่งไม่เกิน 10 ที่นั่ง",
  "รถยนต์โดยสารที่มีที่นั่งเกิน 12 ที่นั่ง แต่ไม่เกิน 30 ที่นั่ง",
  "รถยนต์โดยสารที่มีที่นั่งเกิน 30 ที่นั่งขึ้นไป",
  "รถบรรทุกขนาดเบา ที่มีล้อไม่เกิน 4 ล้อ",
  "กระบะบรรทุก",
  "รถตู้บรรทุก",
  "รถบรรทุกเฉพาะกิจ",
  "รถดับเพลิง",
  "รถช่าง/รถบัสบรรทุกเครื่องมือ",
  "รถจักรยานยนต์",
];

module.exports = {
  guessFormId,
  toIsoDate,
  toStatus,
  validateVehicle,
  toVehicleRow,
  VEHICLE_TYPE_SUGGESTIONS,
  VEHICLE_COLOR_SUGGESTIONS,
  COLOR_MAX,
  ASSET_PREFIX_TO_FORM,
  VEHICLE_STATUS,
  VEHICLE_STATUS_LABEL,
  VALID_STATUSES,
};
