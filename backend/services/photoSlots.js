// ชื่อ คำแนะนำ และช่องบังคับของรูปประกอบการตรวจ 6 ช่อง
//
// ค่าจริงอยู่ที่ chk_forms.photo_slots แยกตามแบบตรวจ (migration 026)
// superadmin แก้ได้ที่เมนู "เกณฑ์คะแนนและรูปประกอบ" บันทึกพร้อมเกณฑ์คะแนน (criteriaService.js)
// กด "เริ่มตรวจ" แล้วชื่อชุดนั้นถูกล็อกไว้ใน chk_inspections.criteria_snapshot
// แก้ชื่อภายหลัง รอบที่เริ่มไปแล้วและ PDF เก่าจึงยังใช้ชื่อเดิม
//
// ทุกจุดที่ใช้ชื่อช่องของรอบตรวจต้องเรียก photoSlotsOf(template)
// โดย template มาจาก loadTemplateFor() ซึ่งเอาสำเนาที่ล็อกไว้มาทับแล้ว
// (getOne ส่งให้หน้าเว็บและ PDF / ด่านตรวจตอนส่งผล)
//
// required = ต้องแนบรูปก่อนส่งผล ระบุเหตุผลแทนรูปไม่ได้
// ช่องที่ required = false เว้นว่างได้ เพราะรถบางคันไม่มีส่วนนั้น
// จำนวนช่องคงที่ 6 ช่อง เพราะใบรายงาน PDF วาง 6 รูปต่อหน้าพอดี
//
// CAR_SLOTS / MOTO_SLOTS ข้างล่างเป็นค่าตั้งต้น ใช้เมื่อแบบตรวจยังไม่มีค่าในฐานข้อมูล
// (เช่น ฐานข้อมูลใหม่ที่ seed ก่อน หรือค่าในฐานข้อมูลเสีย) migration 026 ก็ใส่ชุดเดียวกันนี้

const CAR_SLOTS = [
  {
    index: 1,
    name: "ภาพด้านหน้ายานพาหนะ พร้อมแผ่นป้ายทะเบียน",
    hint: "ถ่ายตรงหน้ารถให้เห็นทั้งคัน และอ่านป้ายทะเบียนหน้าได้ชัด",
    required: true,
  },
  {
    index: 2,
    name: "ภาพด้านหลังยานพาหนะ พร้อมแผ่นป้ายทะเบียน",
    hint: "ถ่ายตรงท้ายรถให้เห็นทั้งคัน และอ่านป้ายทะเบียนหลังได้ชัด",
    required: true,
  },
  {
    index: 3,
    name: "ภาพด้านข้างด้าน \"ซ้าย\" ของยานพาหนะ",
    hint: "ให้เห็นรถทั้งคันตั้งแต่หน้าถึงท้าย",
    required: true,
  },
  {
    index: 4,
    name: "ภาพด้านข้างด้าน \"ขวา\" ของยานพาหนะ",
    hint: "ให้เห็นรถทั้งคันตั้งแต่หน้าถึงท้าย",
    required: true,
  },
  {
    index: 5,
    name: "ภาพเครื่องยนต์",
    hint: "เปิดฝากระโปรง ถ่ายให้เห็นเครื่องยนต์ทั้งหมด (รถไฟฟ้าให้ถ่ายห้องมอเตอร์)",
    required: true,
  },
  {
    index: 6,
    name: "ภาพกระบะของยานพาหนะ (ถ้ามี)",
    hint: "ให้เห็นพื้นกระบะและฝาท้าย รถที่ไม่มีกระบะเว้นช่องนี้ได้",
    required: false,
  },
];

const MOTO_SLOTS = [
  {
    index: 1,
    name: "ภาพด้านหน้ารถจักรยานยนต์",
    hint: "ถ่ายตรงหน้ารถให้เห็นไฟหน้าและแฮนด์",
    required: true,
  },
  {
    index: 2,
    name: "ภาพด้านหลังรถจักรยานยนต์ พร้อมแผ่นป้ายทะเบียน",
    hint: "ถ่ายตรงท้ายรถให้อ่านป้ายทะเบียนได้ชัด และเห็นไฟท้าย",
    required: true,
  },
  {
    index: 3,
    name: "ภาพด้านข้างด้าน \"ซ้าย\"",
    hint: "ให้เห็นรถทั้งคัน ยาง และโช้คอัพ",
    required: true,
  },
  {
    index: 4,
    name: "ภาพด้านข้างด้าน \"ขวา\"",
    hint: "ให้เห็นรถทั้งคัน ยาง และโช้คอัพ",
    required: true,
  },
  {
    index: 5,
    name: "ภาพเครื่องยนต์และระบบส่งกำลัง",
    hint: "ให้เห็นเครื่องยนต์และโซ่หรือสายพาน รถสกู๊ตเตอร์ถ่ายฝั่งที่เห็นชุดเครื่อง",
    required: true,
  },
  {
    index: 6,
    name: "ภาพกล่องท้ายหรือตะแกรงบรรทุก (ถ้ามี)",
    hint: "ให้เห็นตัวกล่องหรือตะแกรงและขายึด รถที่ไม่มีเว้นช่องนี้ได้",
    required: false,
  },
];

// แบบตรวจที่เป็นรถจักรยานยนต์ (ดู database/seed/templates.js: id 4 = รถจักรยานยนต์)
const MOTO_FORM_IDS = [4];

const SLOT_COUNT = 6;
const NAME_MAX = 50; // ชื่อใต้รูปใน PDF มีบรรทัดเดียว ยาวเกินจะโดนตัดท้าย
const HINT_MAX = 150;

function defaultSlotsFor(formId) {
  return MOTO_FORM_IDS.includes(Number(formId)) ? MOTO_SLOTS : CAR_SLOTS;
}

// ค่าจากคอลัมน์ JSON อาจได้มาเป็นข้อความหรือ array ขึ้นกับไดรเวอร์
function parseSlots(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

// ชื่อ/คำแนะนำ: ยุบช่องว่างและขึ้นบรรทัดใหม่เป็นช่องว่างเดียว
const cleanText = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

// ชุดช่องที่ใช้ได้จริงเสมอ 6 ช่องเรียงตามเลข
// ช่องไหนในฐานข้อมูลหายหรือชื่อว่าง ใช้ค่าตั้งต้นของช่องนั้นแทน
function normalizeSlots(raw, formId) {
  const defaults = defaultSlotsFor(formId);
  const list = parseSlots(raw) || [];
  return defaults.map((def) => {
    const found = list.find((s) => s && Number(s.index) === def.index);
    const name = found ? cleanText(found.name) : "";
    if (!name) return { ...def };
    return {
      index: def.index,
      name,
      hint: cleanText(found.hint),
      required: found.required === true || found.required === 1,
    };
  });
}

// ช่องรูปของรอบตรวจ template ต้องมาจาก loadTemplateFor() (ใช้ชื่อที่ล็อกไว้ตอนเริ่มตรวจ)
function photoSlotsOf(template) {
  return normalizeSlots(template?.form?.photo_slots, template?.form?.id);
}

// แปลงค่าที่หน้าเว็บส่งมา (ไม่ส่งมา = null คือไม่แก้ช่องรูป)
function normalizeSlotsInput(raw) {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => ({
    index: Number(s?.index),
    name: cleanText(s?.name),
    hint: cleanText(s?.hint),
    required: s?.required === true,
  }));
}

function validateSlots(slots, errors) {
  if (slots.length !== SLOT_COUNT) {
    errors.push(`รูปประกอบต้องมี ${SLOT_COUNT} ช่องพอดี`);
    return;
  }
  const indexes = slots.map((s) => s.index).sort((a, b) => a - b);
  if (indexes.some((n, i) => n !== i + 1)) {
    errors.push(`เลขช่องรูปต้องเป็น 1-${SLOT_COUNT} ไม่ซ้ำกัน`);
    return;
  }
  slots.forEach((s) => {
    const row = `รูปช่องที่ ${s.index}`;
    if (!s.name) errors.push(`${row}: กรุณากรอกชื่อภาพ`);
    else if (s.name.length > NAME_MAX) errors.push(`${row}: ชื่อภาพยาวได้ไม่เกิน ${NAME_MAX} ตัวอักษร`);
    if (s.hint.length > HINT_MAX) errors.push(`${row}: คำแนะนำยาวได้ไม่เกิน ${HINT_MAX} ตัวอักษร`);
  });
}

module.exports = {
  CAR_SLOTS,
  MOTO_SLOTS,
  SLOT_COUNT,
  NAME_MAX,
  HINT_MAX,
  defaultSlotsFor,
  normalizeSlots,
  photoSlotsOf,
  normalizeSlotsInput,
  validateSlots,
};
