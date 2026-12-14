// เกณฑ์คะแนนและชื่อรูปประกอบที่แก้ผ่านหน้าเว็บได้ (เมนู "เกณฑ์คะแนนและรูปประกอบ" ในหน้าจัดการข้อมูล ของ superadmin)
// และสำเนาเกณฑ์ที่ล็อกไว้กับรอบตรวจตอนกด "เริ่มตรวจ" (migration 022)
//
// เกณฑ์ชุดนี้มี 5 อย่าง แยกตามแบบตรวจ
//   unfit_threshold     คะแนนรวมต่ำกว่านี้ = ไม่ควรใช้งานต่อ        (chk_forms)
//   tor_min_age_months  รถอายุเกินกี่เดือนต้องตรวจ ตรอ.           (chk_forms)
//   bands AGE           ช่วงอายุรถ (เดือน) -> คะแนน                (chk_scorebands)
//   bands MILEAGE       ช่วงเลขไมล์ (กม.) -> คะแนน                 (chk_scorebands)
//   photo_slots         ชื่อ คำแนะนำ ช่องบังคับ ของรูปประกอบ รถยนต์ 8 / จักรยานยนต์ 6 ช่อง (chk_forms, migration 026, 027)
//                       ไม่เกี่ยวกับคะแนน แต่ล็อกตอนเริ่มตรวจเหมือนกัน PDF เก่าจึงใช้ชื่อเดิม
// หมวด ข้อย่อย และคะแนนเต็ม ไม่อยู่ในนี้ เพราะพิมพ์อยู่ในแบบฟอร์ม PDF แก้ผ่านเว็บไม่ได้
// (ดู edit_vehicle_inspection.txt)
//
// หลักการล็อกเกณฑ์
//   - กด "เริ่มตรวจ" -> คัดลอกเกณฑ์ปัจจุบันเก็บไว้ที่ chk_inspections.criteria_snapshot
//   - ทุกจุดที่คิดคะแนนของรอบนั้น ใช้ loadTemplateFor() ซึ่งเอาสำเนามาทับเกณฑ์ปัจจุบัน
//   - แก้เกณฑ์ภายหลัง จึงมีผลเฉพาะรอบที่เริ่มตรวจหลังจากนั้น
//   - ใช้สำเนาเฉพาะเมื่อ form_id ในสำเนาตรงกับแบบตรวจปัจจุบันของรถ
//     (ถ้ารถถูกเปลี่ยนแบบตรวจหลังเริ่มตรวจ เกณฑ์ของแบบเก่าใช้กับหมวดของแบบใหม่ไม่ได้)
const sequelize = require("../config/database");
const { ChkForm, ChkScoreBand } = require("../models");
const { loadTemplate } = require("./templateService");
const { photoSlotsOf, normalizeSlotsInput, validateSlots } = require("./photoSlots");

const BAND_TYPES = ["AGE", "MILEAGE"];

// ---------- สำเนาเกณฑ์ ----------

// ดึงเกณฑ์ชุดที่แก้ได้ออกจาก template (รูปแบบเดียวกับที่ scoring.js ใช้)
function criteriaOf(template) {
  return {
    form_id: template.form.id,
    unfit_threshold: Number(template.form.unfit_threshold),
    tor_min_age_months: Number(template.form.tor_min_age_months),
    bands: template.bands.map((b) => ({
      band_type: b.band_type,
      over_value: b.over_value === null ? null : Number(b.over_value),
      up_to_value: b.up_to_value === null ? null : Number(b.up_to_value),
      score: Number(b.score),
    })),
    photo_slots: photoSlotsOf(template),
  };
}

// สำเนาเกณฑ์ปัจจุบันของแบบตรวจ ใช้ตอนกด "เริ่มตรวจ"
async function snapshotForForm(formId) {
  const template = await loadTemplate(formId);
  return template ? criteriaOf(template) : null;
}

// ค่าจากคอลัมน์ JSON อาจได้มาเป็นข้อความหรือ object ขึ้นกับไดรเวอร์ จึงรับทั้งสองแบบ
function parseSnapshot(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch (e) {
    return null;
  }
}

// เอาสำเนาเกณฑ์ของรอบตรวจมาทับเกณฑ์ปัจจุบันใน template
// สำเนาไม่มี / เสีย / คนละแบบตรวจ -> ใช้เกณฑ์ปัจจุบันตามเดิม
function applySnapshot(template, rawSnapshot) {
  const snap = parseSnapshot(rawSnapshot);
  if (!template || !snap || Number(snap.form_id) !== Number(template.form.id)) return template;
  if (!Array.isArray(snap.bands)) return template;

  return {
    ...template,
    form: {
      ...template.form,
      unfit_threshold: Number(snap.unfit_threshold),
      tor_min_age_months: Number(snap.tor_min_age_months),
      // สำเนาที่ไม่มีช่องรูป (ไม่ควรมีหลัง migration 026) ใช้ชื่อปัจจุบัน
      photo_slots: Array.isArray(snap.photo_slots) ? snap.photo_slots : template.form.photo_slots,
    },
    bands: snap.bands.map((b) => ({
      band_type: b.band_type,
      over_value: b.over_value === null ? null : Number(b.over_value),
      up_to_value: b.up_to_value === null ? null : Number(b.up_to_value),
      score: Number(b.score),
    })),
    criteria_locked: true,
  };
}

// โหลดแบบตรวจของรอบตรวจ โดยใช้เกณฑ์ที่ล็อกไว้ตอนเริ่มตรวจ
// ทุกจุดที่คิดคะแนนของรอบตรวจที่มีอยู่แล้วต้องเรียกตัวนี้ ไม่ใช่ loadTemplate ตรง ๆ
async function loadTemplateFor(formId, rawSnapshot) {
  return applySnapshot(await loadTemplate(formId), rawSnapshot);
}

// ---------- อ่านเกณฑ์ปัจจุบันให้หน้าแก้ไข ----------

// คะแนนเต็มของหมวดอายุ/ระยะทาง และคะแนนเต็มรวม ใช้ตรวจค่าที่ส่งมา
function limitsOf(template) {
  const ageMile = template.items.find((i) => i.item_type === "AGE_MILE");
  return {
    band_max: ageMile ? Number(ageMile.total_score) : 0,
    total_max: template.items.reduce((sum, i) => sum + Number(i.total_score || 0), 0),
  };
}

async function listCriteria() {
  const forms = await ChkForm.findAll({ where: { status: 1 }, order: [["id", "ASC"]] });
  const out = [];
  for (const f of forms) {
    const template = await loadTemplate(f.id);
    if (!template) continue;
    out.push({ form_title: f.form_title, ...criteriaOf(template), limits: limitsOf(template) });
  }
  return out;
}

// ---------- ตรวจค่าก่อนบันทึก ----------

const isInt = (v) => Number.isInteger(v);
const twoDecimals = (v) => Number.isFinite(v) && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const UNIT = { AGE: "เดือน", MILEAGE: "กม." };
const NAME = { AGE: "ช่วงอายุยานพาหนะ", MILEAGE: "ช่วงเลขไมล์" };

// ช่วงคะแนนต้องต่อกันพอดี ทุกค่าต้องตกช่วงเดียวเท่านั้น
//   ช่วงแรกไม่มีขอบล่าง (over_value = null)
//   ช่วงถัดไปเริ่มที่ขอบบนของช่วงก่อนหน้า (over_value = up_to_value ของช่วงก่อน)
//   ช่วงสุดท้ายไม่มีขอบบน (up_to_value = null)
//   ขอบบนต้องมากกว่าขอบล่าง และเป็นจำนวนเต็มไม่ติดลบ
function validateBands(type, bands, bandMax, errors) {
  const label = NAME[type];
  if (!Array.isArray(bands) || bands.length < 1) {
    errors.push(`${label}: ต้องมีอย่างน้อย 1 ช่วง`);
    return;
  }
  if (bands.length > 20) errors.push(`${label}: มีได้ไม่เกิน 20 ช่วง`);

  bands.forEach((b, i) => {
    const row = `${label} ช่วงที่ ${i + 1}`;
    const first = i === 0;
    const last = i === bands.length - 1;

    if (first && b.over_value !== null) errors.push(`${row}: ช่วงแรกต้องเริ่มตั้งแต่ 0`);
    if (!first && b.over_value !== bands[i - 1].up_to_value) {
      errors.push(`${row}: ต้องเริ่มต่อจากช่วงก่อนหน้าพอดี`);
    }
    if (last && b.up_to_value !== null) errors.push(`${row}: ช่วงสุดท้ายต้องไม่มีเพดาน ("ขึ้นไป")`);
    if (!last) {
      if (!isInt(b.up_to_value) || b.up_to_value < 0) {
        errors.push(`${row}: ขอบบนต้องเป็นจำนวนเต็ม 0 ขึ้นไป (${UNIT[type]})`);
      } else if (b.over_value !== null && b.up_to_value <= b.over_value) {
        errors.push(`${row}: ขอบบนต้องมากกว่าขอบล่าง`);
      }
    }
    if (!twoDecimals(b.score) || b.score < 0 || b.score > bandMax) {
      errors.push(`${row}: คะแนนต้องอยู่ระหว่าง 0-${bandMax} (ทศนิยมไม่เกิน 2 ตำแหน่ง)`);
    }
  });
}

// แปลงค่าที่หน้าเว็บส่งมาให้เป็นตัวเลข/ null ก่อนตรวจ
function normalizeInput(body) {
  const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
  const bandsOf = (type) =>
    (Array.isArray(body.bands?.[type]) ? body.bands[type] : []).map((b) => ({
      band_type: type,
      over_value: num(b.over_value),
      up_to_value: num(b.up_to_value),
      score: num(b.score),
    }));
  return {
    unfit_threshold: num(body.unfit_threshold),
    tor_min_age_months: num(body.tor_min_age_months),
    bands: { AGE: bandsOf("AGE"), MILEAGE: bandsOf("MILEAGE") },
    // null = หน้าเว็บไม่ได้ส่งช่องรูปมา คงชื่อเดิมไว้
    photo_slots: normalizeSlotsInput(body.photo_slots),
  };
}

// formId ใช้ตรวจจำนวนช่องรูป (รถยนต์ 8 / รถจักรยานยนต์ 6)
function validateCriteria(input, limits, formId) {
  const errors = [];
  if (!twoDecimals(input.unfit_threshold) || input.unfit_threshold < 0 || input.unfit_threshold > limits.total_max) {
    errors.push(`เกณฑ์ไม่ควรใช้งานต่อ ต้องอยู่ระหว่าง 0-${limits.total_max} (ทศนิยมไม่เกิน 2 ตำแหน่ง)`);
  }
  if (!isInt(input.tor_min_age_months) || input.tor_min_age_months < 1 || input.tor_min_age_months > 600) {
    errors.push("อายุยานพาหนะที่ต้องตรวจ ตรอ. ต้องเป็นจำนวนเต็ม 1-600 เดือน");
  }
  BAND_TYPES.forEach((type) => validateBands(type, input.bands[type], limits.band_max, errors));
  if (input.photo_slots) validateSlots(input.photo_slots, errors, formId);
  return errors;
}

// ---------- บันทึก ----------

// บันทึกเกณฑ์ใหม่ของแบบตรวจ + เก็บประวัติ ในทรานแซกชันเดียว
// ไม่แตะรอบตรวจที่เริ่มไปแล้ว (มีสำเนาของตัวเอง)
async function saveCriteria(formId, body, userId) {
  const template = await loadTemplate(formId);
  if (!template) return { status: 404, message: "ไม่พบแบบตรวจนี้" };

  const input = normalizeInput(body || {});
  const errors = validateCriteria(input, limitsOf(template), formId);
  if (errors.length) return { status: 400, message: "ข้อมูลเกณฑ์ไม่ถูกต้อง", errors };

  const before = criteriaOf(template);
  const after = {
    form_id: Number(formId),
    unfit_threshold: input.unfit_threshold,
    tor_min_age_months: input.tor_min_age_months,
    bands: [...input.bands.AGE, ...input.bands.MILEAGE],
    photo_slots: (input.photo_slots || before.photo_slots)
      .slice()
      .sort((a, b) => a.index - b.index),
  };

  await sequelize.transaction(async (t) => {
    await ChkForm.update(
      {
        unfit_threshold: after.unfit_threshold,
        tor_min_age_months: after.tor_min_age_months,
        photo_slots: after.photo_slots,
      },
      { where: { id: formId }, transaction: t },
    );
    // แทนทั้งชุด ช่วงคะแนนต้องต่อกันเป็นชุดเดียว แก้ทีละแถวจะผ่านสภาพที่ไม่สมบูรณ์ระหว่างทาง
    await ChkScoreBand.destroy({ where: { form_id: formId }, transaction: t });
    await ChkScoreBand.bulkCreate(
      after.bands.map((b) => ({ form_id: Number(formId), ...b })),
      { transaction: t },
    );
    await sequelize.query(
      `INSERT INTO chk_criteria_logs (form_id, changed_by, before_json, after_json)
       VALUES (:formId, :userId, :before, :after)`,
      {
        replacements: {
          formId: Number(formId),
          userId: userId || null,
          before: JSON.stringify(before),
          after: JSON.stringify(after),
        },
        transaction: t,
      },
    );
  });

  return { status: 200, message: "บันทึกเรียบร้อย มีผลกับรอบตรวจที่เริ่มหลังจากนี้", criteria: after };
}

// ประวัติล่าสุด ให้หน้าแก้ไขแสดงว่าใครแก้เมื่อไร
async function recentLogs(limit = 20) {
  const [rows] = await sequelize.query(
    `SELECT l.log_id, l.form_id, l.changed_at, u.name AS changed_by_name, u.usercode
       FROM chk_criteria_logs l
       LEFT JOIN chk_users u ON u.user_id = l.changed_by
      ORDER BY l.changed_at DESC, l.log_id DESC
      LIMIT :limit`,
    { replacements: { limit } },
  );
  return rows;
}

module.exports = {
  criteriaOf,
  snapshotForForm,
  applySnapshot,
  loadTemplateFor,
  listCriteria,
  validateCriteria,
  normalizeInput,
  saveCriteria,
  recentLogs,
};
