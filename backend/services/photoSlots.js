// ชื่อ คำแนะนำ และช่องบังคับของรูปประกอบการตรวจ
// จำนวนช่องตามประเภทรถ (2026-12-03, migration 027)
//   แบบ 01-03 รถยนต์       8 ช่อง: 1-5 เดิม / 6 หน้าปัดเลขไมล์ (บังคับ) / 7-8 กระบะ / ห้องโดยสาร (ไม่บังคับ)
//   แบบ 04   รถจักรยานยนต์ 6 ช่อง: 1-5 เดิม / 6 หน้าปัดเลขไมล์ (บังคับ) แทนกล่องท้าย/ตะแกรงเดิม
//   รอบตรวจที่เริ่มก่อนเปลี่ยน ล็อกไว้ 6 ช่องชุดเดิม ยังเป็น 6 ช่องตามที่ล็อก (ดู photoSlotsOf)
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
// จำนวนช่องของแบบตรวจกำหนดด้วยค่าตั้งต้นข้างล่าง แก้ผ่านหน้าเว็บได้แค่ชื่อ คำแนะนำ และช่องบังคับ
// ใบรายงาน PDF วางรูปทั้งหมดในหน้าเดียว (8 ช่อง = 2 คอลัมน์ 4 แถว)
//
// CAR_SLOTS / MOTO_SLOTS ข้างล่างเป็นค่าตั้งต้น ใช้เมื่อแบบตรวจยังไม่มีค่าในฐานข้อมูล
// (เช่น ฐานข้อมูลใหม่ที่ seed ก่อน หรือค่าในฐานข้อมูลเสีย) migration 027 ก็ใส่ช่องใหม่ชุดเดียวกันนี้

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
    name: "ภาพหน้าปัดเลขไมล์",
    hint: "ถ่ายหน้าปัดให้อ่านเลขไมล์ได้ชัด ตรงกับเลขที่กรอกในหน้าบันทึกผล",
    required: true,
  },
  {
    index: 7,
    name: "กระบะ / ห้องโดยสาร",
    hint: "ถ่ายกระบะ (พื้นและฝาท้าย) หรือห้องโดยสาร รถที่ไม่มีส่วนนี้เว้นได้",
    required: false,
  },
  {
    index: 8,
    name: "กระบะ / ห้องโดยสาร",
    hint: "รูปเพิ่มเติมของกระบะหรือห้องโดยสาร (มุมอื่น) ถ้าไม่จำเป็นเว้นได้",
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
    name: "ภาพหน้าปัดเลขไมล์",
    hint: "ถ่ายหน้าปัดให้อ่านเลขไมล์ได้ชัด ตรงกับเลขที่กรอกในหน้าบันทึกผล",
    required: true,
  },
];

// แบบตรวจที่เป็นรถจักรยานยนต์ (ดู database/seed/templates.js: id 4 = รถจักรยานยนต์)
const MOTO_FORM_IDS = [4];

// ช่องมากที่สุดของทุกแบบตรวจ (ใช้เป็นเพดานกันค่าผิดปกติ จำนวนจริงดูที่ slotCountFor)
const MAX_SLOT_COUNT = Math.max(CAR_SLOTS.length, MOTO_SLOTS.length);
const NAME_MAX = 50; // ชื่อใต้รูปใน PDF มีบรรทัดเดียว ยาวเกินจะโดนตัดท้าย
const HINT_MAX = 150;

function defaultSlotsFor(formId) {
  return MOTO_FORM_IDS.includes(Number(formId)) ? MOTO_SLOTS : CAR_SLOTS;
}

// จำนวนช่องรูปของแบบตรวจ (ชุดปัจจุบัน) รถยนต์ 8 / รถจักรยานยนต์ 6
function slotCountFor(formId) {
  return defaultSlotsFor(formId).length;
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

// เลขช่องที่ใช้ได้ในรายการที่ส่งมา เรียงจากน้อยไปมาก ไม่ซ้ำ (1 ถึงเพดาน)
function indexesOf(list) {
  const set = new Set(
    list
      .map((s) => Number(s && s.index))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_SLOT_COUNT),
  );
  return [...set].sort((a, b) => a - b);
}

// ชุดช่องที่ใช้ได้จริงเรียงตามเลข
//   ปกติ (แบบตรวจปัจจุบัน): จำนวนช่องตามค่าตั้งต้นของแบบตรวจ ชื่อจากฐานข้อมูลทับตามเลขช่อง
//   exact (รอบตรวจที่ล็อกชื่อไว้แล้ว): ใช้ช่องตามที่ล็อกไว้เท่านั้น
//     รอบที่เริ่มก่อนเพิ่มเป็น 8 ช่อง ล็อกไว้ 6 ช่อง ต้องยังเป็น 6 ช่อง ไม่โดนเติมช่อง 7-8
// ช่องไหนชื่อว่าง ใช้ค่าตั้งต้นของเลขช่องนั้นแทน
function normalizeSlots(raw, formId, { exact = false } = {}) {
  const defaults = defaultSlotsFor(formId);
  const list = parseSlots(raw) || [];
  const lockedIndexes = exact ? indexesOf(list) : [];
  const indexes = lockedIndexes.length ? lockedIndexes : defaults.map((d) => d.index);

  return indexes.map((index) => {
    const def = defaults.find((d) => d.index === index)
      || { index, name: `ภาพประกอบช่องที่ ${index}`, hint: "", required: false };
    const found = list.find((s) => s && Number(s.index) === index);
    const name = found ? cleanText(found.name) : "";
    if (!name) return { ...def };
    return {
      index,
      name,
      hint: cleanText(found.hint),
      required: found.required === true || found.required === 1,
    };
  });
}

// ช่องรูปของรอบตรวจ template ต้องมาจาก loadTemplateFor() (ใช้ชื่อที่ล็อกไว้ตอนเริ่มตรวจ)
// template ที่เอาสำเนามาทับแล้ว (criteria_locked) ใช้จำนวนช่องตามที่ล็อกไว้
function photoSlotsOf(template) {
  return normalizeSlots(template?.form?.photo_slots, template?.form?.id, {
    exact: template?.criteria_locked === true,
  });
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

// ตรวจชุดช่องที่หน้าเกณฑ์ส่งมา จำนวนต้องเท่ากับของแบบตรวจนั้นพอดี (รถยนต์ 8 / รถจักรยานยนต์ 6)
function validateSlots(slots, errors, formId) {
  const count = slotCountFor(formId);
  if (slots.length !== count) {
    errors.push(`รูปประกอบของแบบตรวจนี้ต้องมี ${count} ช่องพอดี`);
    return;
  }
  const indexes = slots.map((s) => s.index).sort((a, b) => a - b);
  if (indexes.some((n, i) => n !== i + 1)) {
    errors.push(`เลขช่องรูปต้องเป็น 1-${count} ไม่ซ้ำกัน`);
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
  MAX_SLOT_COUNT,
  NAME_MAX,
  HINT_MAX,
  defaultSlotsFor,
  slotCountFor,
  normalizeSlots,
  photoSlotsOf,
  normalizeSlotsInput,
  validateSlots,
};
