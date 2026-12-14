// บันทึกผลการตรวจสภาพยานพาหนะ (สคีมาใหม่)
// ใช้ตัวคำนวณตัวเดียวกับ /scoring/preview (services/scoring.js)
// หน้าเว็บจึงเห็นคะแนนเท่ากับที่บันทึกลงฐานข้อมูลเสมอ

const sequelize = require("../config/database");
const {
  ChkCheckupplan,
  ChkVehicle,
  ChkInspection,
  inspectiondetails,
  inspecsubdetails,
  ChkOrganize,
  ChkOrgUnit,
  ChkForm,
  InspectionFile,
} = require("../models");
// ใช้เกณฑ์ที่ล็อกไว้กับรอบตรวจตอนเริ่มตรวจ ไม่ใช่เกณฑ์ปัจจุบัน (services/criteriaService.js)
const { loadTemplateFor } = require("../services/criteriaService");
const { photoSlotsOf } = require("../services/photoSlots");
const { scoreInspection, sanitizeAnswers } = require("../services/scoring");
const { notifyNextSigner } = require("../services/signerNotify");
const { ownerOf, unitLabelOf, labelOf } = require("../services/unitLabel");
const { canActOn, ownerLabel, forbidden, sendForbidden } = require("../services/orgAccess");
const { SUPPORT_CONTACT, withContact } = require("../config/support");

const STATUS_SAVED = 3; // บันทึกผล
const STATUS_RETURNED = 7; // ส่งกลับแก้ไข
const STATUS_DONE = 6; // เสร็จสิ้น (ผู้อนุมัติคนที่ 2 อนุมัติแล้ว = ปิดงาน)

// หมายเหตุทุกข้อถูกนำไปต่อกันในกล่อง "ข้อบกพร่องที่ตรวจพบ" 7 บรรทัดของรายงาน PDF
// วัดด้วยฟอนต์จริงได้ประมาณ 700 ตัวอักษร จึงตั้งยอดรวมเผื่อการตัดบรรทัดไว้ที่ 650
// หน้าเว็บอ่านค่าจาก getOne ตัวเลขจึงมีที่เดียว
const REMARK_MAX = 100;
const REMARK_TOTAL_MAX = 650;

// ข้อความคำรับรองเก็บไว้ที่ฝั่งเซิร์ฟเวอร์ ไม่รับจากหน้าเว็บ
// เพราะถ้ารับมาจากหน้าเว็บ จะส่งข้อความอะไรมาเก็บเป็นหลักฐานก็ได้
// หน้าเว็บอ่านค่านี้ไปแสดงผ่าน getOne จึงแสดงข้อความเดียวกับที่จะถูกบันทึกแน่นอน
const CERTIFICATION_TEXT =
  "ข้าพเจ้าขอรับรองว่าข้อมูลที่บันทึกไว้ในแบบฟอร์มนี้ถูกต้องและเป็นความจริง" +
  "ตามผลการตรวจสอบสภาพรถ";

// รวมข้อมูลรอบตรวจ + รถ + แผน ไว้ใช้ทั้ง GET และ PUT
async function loadContext(inspectionId) {
  const inspection = await ChkInspection.findByPk(inspectionId);
  if (!inspection) return { error: { code: 404, message: "ไม่พบรอบการตรวจนี้" } };

  const plan = await ChkCheckupplan.findByPk(inspection.plan_id);
  if (!plan) return { error: { code: 404, message: "ไม่พบแผนการตรวจของรอบนี้" } };

  const vehicle = await ChkVehicle.findByPk(plan.vehicle_id, {
    include: [
      { model: ChkOrganize, as: "organization", attributes: ["costctr", "name", "abbr"] },
      { model: ChkForm, as: "form", attributes: ["id", "form_title"] },
      {
        model: ChkOrgUnit,
        as: "unit",
        attributes: ["unit_id", "unit_type", "name", "abbr"],
        include: [{ model: ChkOrgUnit, as: "parent", attributes: ["unit_id", "name", "abbr"] }],
      },
    ],
  });
  if (!vehicle) return { error: { code: 404, message: "ไม่พบยานพาหนะของรอบนี้" } };

  const template = await loadTemplateFor(vehicle.form_id, inspection.criteria_snapshot);
  if (!template) return { error: { code: 404, message: "ไม่พบแบบตรวจของยานพาหนะนี้" } };

  return { inspection, plan, vehicle, template };
}

// แปลงแถวคำตอบในฐานข้อมูลให้เป็นรูปแบบเดียวกับที่ scoring.js รับ
// { [subitem_id]: { result: 1|0|null, remark: "" } }
async function loadAnswers(inspectionId) {
  const rows = await inspecsubdetails.findAll({
    include: [
      {
        model: inspectiondetails,
        as: "detail",
        attributes: [],
        where: { inspection_id: inspectionId },
        required: true,
      },
    ],
    attributes: ["subitem_id", "level_score", "remark"],
    raw: true,
  });

  const answers = {};
  for (const row of rows) {
    answers[row.subitem_id] = {
      result: row.level_score === null ? null : Number(row.level_score),
      remark: row.remark || "",
    };
  }
  return answers;
}

// ───────────────────────────────────────────────────────────
// GET /vehicle-inspection/:inspection_id
// ส่งทุกอย่างที่หน้าบันทึกผลต้องใช้: รถ แบบตรวจ ค่าที่กรอกไว้ คำตอบเดิม และคะแนนล่าสุด
exports.getOne = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { inspection, plan, vehicle, template } = ctx;
    const answers = await loadAnswers(inspectionId);
    // คนนอกฝ่ายเปิดดูได้ แต่แก้ไม่ได้ (services/orgAccess.js)
    const canAct = canActOn(req.user, vehicle.orgid);

    // คะแนน ตรอ. ที่กรอกด้วยมือ (กรณีรถยังไม่ถึงเกณฑ์ต้องตรวจ ตรอ.)
    // เก็บอยู่ใน chk_inspectiondetails ของหมวด TOR ไม่ได้มีคอลัมน์แยกใน chk_inspections
    const torItem = template.items.find((i) => i.item_type === "TOR");
    let torManualScore = null;

    if (torItem) {
      const torDetail = await inspectiondetails.findOne({
        where: { inspection_id: inspectionId, item_id: torItem.item_id },
        attributes: ["score_received", "score_source"],
      });

      if (torDetail && torDetail.score_source === "manual") {
        torManualScore = torDetail.score_received;
      }
    }

    // คะแนนจากค่าที่บันทึกไว้ (ถ้ายังไม่กรอกอะไร จะได้สถานะ pending ตามปกติ)
    const result = scoreInspection(template, {
      inspectionDate: inspection.inspection_date
        ? String(inspection.inspection_date).slice(0, 10)
        : undefined,
      firstUseDate: vehicle.first_use_date,
      ageManual:
        inspection.age_source === "manual"
          ? { years: inspection.age_years, months: inspection.age_months }
          : null,
      mileage: inspection.mile,
      torResult: inspection.tor_result,
      torManualScore,
      answers,
    });

    return res.json({
      inspection: {
        inspection_id: inspection.inspection_id,
        plan_id: inspection.plan_id,
        inspection_date: inspection.inspection_date
          ? String(inspection.inspection_date).slice(0, 10)
          : null,
        mile: inspection.mile,
        age_source: inspection.age_source,
        age_years: inspection.age_years,
        age_months: inspection.age_months,
        tor_required: inspection.tor_required,
        tor_result: inspection.tor_result,
        tor_manual_score: torManualScore,
        summary_score: inspection.summary_score,
        summary_result: inspection.summary_result,
        is_unfit: inspection.is_unfit,
        locked_at: inspection.locked_at,
        // การดัดแปลงรถ ไม่มีผลต่อคะแนน เป็นข้อมูลบันทึกไว้เท่านั้น
        is_modified: inspection.is_modified,
        modify_note: inspection.modify_note || "",
        // คำรับรองครั้งก่อน ถ้าว่างแปลว่ายังไม่เคยรับรอง หรือถูกล้างเพราะถูกตีกลับ
        certified_at: inspection.certified_at,
        certified_name: inspection.certified_name,
        // ใบรายงานต้องแสดงข้อความที่รับรองไว้จริงในรอบนี้ ไม่ใช่ข้อความปัจจุบัน
        certified_text: inspection.certified_text,
        // เลขที่ระบุตัวรถ ณ ตอนส่งผล ใบรายงานใช้ค่านี้ก่อน ถ้าว่างค่อยใช้ของตัวรถ
        plate_snapshot: inspection.plate_snapshot,
        plate_province_snapshot: inspection.plate_province_snapshot,
        asset_no_snapshot: inspection.asset_no_snapshot,
        // สีที่ผู้ตรวจยืนยัน (null = ยังไม่เคยบันทึก หน้าเว็บเติมสีจากข้อมูลรถให้)
        color_snapshot: inspection.color_snapshot,
        org_abbr_snapshot: inspection.org_abbr_snapshot,
        org_name_snapshot: inspection.org_name_snapshot,
      },
      // หน่วยงานและฝ่ายของรถที่ใช้แสดง (ส่งผลแล้ว = ค่าที่จดไว้) ใบรายงาน PDF ใช้ชุดเดียวกัน
      owner: ownerOf(vehicle, inspection),
      // ข้อความที่หน้าเว็บต้องเอาไปแสดงข้างช่องติ๊ก ให้ตรงกับที่จะถูกบันทึกจริง
      certification_text: CERTIFICATION_TEXT,
      remark_limits: { per_item: REMARK_MAX, total: REMARK_TOTAL_MAX },
      // ชื่อ คำแนะนำ และช่องบังคับของรูป 6 ช่อง ชุดที่ล็อกไว้ตอนเริ่มตรวจ (services/photoSlots.js)
      photo_slots: photoSlotsOf(template),
      plan: { id: plan.id, year: plan.year, orgid: plan.orgid, statusid: plan.statusid },
      vehicle: {
        vehicle_id: vehicle.vehicle_id,
        // ฟิลด์ชุดนี้ใบรายงาน PDF ต้องใช้
        asset_no: vehicle.asset_no,
        chassis_no: vehicle.chassis_no,
        engine_no: vehicle.engine_no,
        vehicle_type: vehicle.vehicle_type,
        color: vehicle.color,
        plate_no: vehicle.plate_no,
        plate_province: vehicle.plate_province,
        brand: vehicle.brand,
        model: vehicle.model,
        first_use_date: vehicle.first_use_date,
        form_id: vehicle.form_id,
        orgid: vehicle.orgid,
        organization: vehicle.organization,
        unit: vehicle.unit,
        form: vehicle.form,
      },
      template,
      answers,
      result,
      // admin แก้ผลได้จนกว่าจะอนุมัติครบ 2 คนแล้วปิดงาน (สถานะ 6)
      // การลงนาม/อนุมัติที่ทำไปแล้วไม่หาย แต่จะถูกทำเครื่องหมายว่า "ผลถูกแก้หลังลงนาม"
      // ให้ผู้อนุมัติคนถัดไปเห็นก่อนตัดสินใจ (ดู vehicleSignController)
      // เทียบเท่ากับ 6 เป๊ะ ไม่ใช่ >= เพราะสถานะ 7 (ส่งกลับแก้ไข) เลขมากกว่า 6
      // แต่เป็นสถานะที่ "ต้องแก้ได้"
      //
      // และต้องเป็นรถในฝ่ายของผู้ใช้ด้วย คนนอกฝ่ายได้หน้าแบบอ่านอย่างเดียว
      editable: (plan.statusid !== STATUS_DONE || req.user?.role === "superadmin") && canAct, // ผู้ชมไม่เข้าสู่ระบบ (req.user = null) แก้ไม่ได้
      // ช่องทางติดต่อ ให้หน้าเว็บแสดงในแถบ "ปิดงานแล้ว แก้ไขไม่ได้" (ชื่อ/เบอร์ตั้งที่ config/support.js ที่เดียว)
      support_contact: SUPPORT_CONTACT,
      // หน้าเว็บใช้แยกเหตุผลที่แก้ไม่ได้ เพื่อขึ้นแถบแจ้งให้ถูกเรื่อง
      org_access: { can_act: canAct, owner: canAct ? null : await ownerLabel(vehicle.orgid) },
    });
  } catch (error) {
    console.error("getOne vehicle-inspection error:", error);
    return res.status(500).json({ message: "โหลดข้อมูลผลการตรวจไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// PUT /vehicle-inspection/:inspection_id
// body: { inspection_date, mileage, age_manual:{years,months}, tor_result,
//         tor_manual_score, answers, submit }
//   submit = false -> บันทึกฉบับร่าง (กรอกไม่ครบก็บันทึกได้ สถานะไม่เปลี่ยน)
//   submit = true  -> ส่งผลการตรวจ (ต้องกรอกครบ) แล้วเลื่อนสถานะเป็น 3 บันทึกผล
exports.save = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { inspection, plan, vehicle, template } = ctx;

    // บันทึก/ส่งผลได้เฉพาะรถในฝ่ายตัวเอง (superadmin ได้ทุกฝ่าย)
    if (!canActOn(req.user, vehicle.orgid)) {
      return sendForbidden(res, await forbidden(vehicle.orgid));
    }

    const body = req.body || {};
    const submit = body.submit === true;
    // ต้องจำไว้ก่อนเข้า transaction เพราะ statusid จะถูกเปลี่ยนเป็น 3 ระหว่างทาง
    // ใช้ตัดสินว่ารอบนี้เป็นการส่งใหม่หลังถูกตีกลับหรือไม่
    const wasReturned = plan.statusid === STATUS_RETURNED;
    const isSuperadmin = req.user.role === "superadmin";

    // ปิดงานแล้ว (อนุมัติครบ 2 คน) ห้ามแก้ ยกเว้น superadmin
    if (plan.statusid === STATUS_DONE && !isSuperadmin) {
      return res.status(403).json({
        message: withContact("ผลการตรวจนี้อนุมัติครบและปิดงานแล้ว แก้ไขไม่ได้"),
        code: "LOCKED_AFTER_DONE",
      });
    }

    // คะแนน ตรอ. ของรถที่ยังไม่ถึงเกณฑ์ เป็นหน้าที่ของ กพน-ห. (superadmin) เท่านั้น
    // ถ้าคนอื่นส่งค่ามา ให้ใช้ค่าที่บันทึกไว้เดิมแทน ไม่เชื่อค่าจากหน้าเว็บ
    const torItem = template.items.find((i) => i.item_type === "TOR");
    let storedTorScore = null;

    if (torItem) {
      const storedDetail = await inspectiondetails.findOne({
        where: { inspection_id: inspectionId, item_id: torItem.item_id },
        attributes: ["score_received", "score_source"],
      });

      if (storedDetail && storedDetail.score_source === "manual") {
        storedTorScore = storedDetail.score_received;
      }
    }

    const torScoreProvided = isSuperadmin && body.tor_manual_score !== undefined;
    const torManualScore = torScoreProvided ? body.tor_manual_score : storedTorScore;

    // ข้อย่อย "อื่นๆ" ติ๊กได้แค่ "ไม่ปกติ" ถ้ามีคนยิง "ปกติ" เข้ามาให้ล้างทิ้งก่อน
    // ต้องกรองก่อนคิดคะแนน ไม่ใช่ก่อนเขียนลงฐานข้อมูล ไม่งั้นคะแนนที่คำนวณและเก็บ
    // จะเป็นคะแนนที่ปั่นมาแล้ว
    const cleanAnswers = sanitizeAnswers(template, body.answers);

    // คำนวณด้วยตัวเดียวกับ preview — แบบตรวจและวันเริ่มใช้งานเอาจากฐานข้อมูล ไม่เชื่อ client
    const result = scoreInspection(template, {
      inspectionDate: body.inspection_date,
      firstUseDate: vehicle.first_use_date,
      ageManual: body.age_manual,
      mileage: body.mileage,
      torResult: body.tor_result,
      torManualScore,
      answers: cleanAnswers,
    });

    // ความครบมี 2 ระดับตามที่ตกลงกับผู้ใช้งานจริง
    //   ครบพอให้ admin ส่ง = ตอบครบทุกอย่าง "ยกเว้น" คะแนน ตรอ. ที่ต้องรอ
    //                        superadmin กรอกตอนอนุมัติ
    //   ครบพอปิดงาน        = ต้องมีคะแนน ตรอ. ด้วย (บังคับใน vehicleSignController)
    const pendingSections = result.sections.filter((x) => x.status !== "scored");
    const waitingTorOnly =
      pendingSections.length > 0 &&
      pendingSections.every((x) => x.pending_reason === "TOR_MANUAL_MISSING");

    const canSubmit = result.complete || (waitingTorOnly && result.issues.length === 0);

    if (submit && !canSubmit) {
      return res.status(400).json({
        message: "ยังกรอกข้อมูลไม่ครบ ยังส่งผลการตรวจไม่ได้",
        code: "INCOMPLETE",
        issues: result.issues,
        sections: pendingSections.filter((x) => x.pending_reason !== "TOR_MANUAL_MISSING"),
      });
    }

    const answersInput = cleanAnswers;
    const flag01 = (v) => (v === 1 || v === "1" ? 1 : v === 0 || v === "0" ? 0 : null);
    const sectionOf = (itemId) => result.sections.find((s) => s.item_id === itemId);

    // หมายเหตุของข้อที่ไม่ปกติ เรียงแบบเดียวกับที่จะพิมพ์ลงรายงาน
    const abnormal = template.items
      .flatMap((item) => item.subitems)
      .map((sub) => ({ name: sub.subitem_name, answer: cleanAnswers[sub.subitem_id] }))
      .filter(({ answer }) => answer && flag01(answer.result) === 0)
      .map(({ name, answer }) => ({ name, remark: String(answer.remark || "").trim() }));

    // บังคับทั้งร่างและส่งผล เพราะยาวเกินคือข้อมูลที่หน้าเว็บปกติส่งมาไม่ได้
    // ยอดรวมบังคับเฉพาะตอนส่งผล ระหว่างทำร่างยังกรอกครบก่อนแล้วค่อยย่อได้
    const longRemarks = abnormal.filter((a) => a.remark.length > REMARK_MAX);
    if (longRemarks.length) {
      return res.status(400).json({
        message: `หมายเหตุแต่ละข้อต้องไม่เกิน ${REMARK_MAX} ตัวอักษร`,
        code: "REMARK_TOO_LONG",
        issues: longRemarks.map((a) => ({
          message: `หมายเหตุของข้อ "${a.name}" ยาวเกิน ${REMARK_MAX} ตัวอักษร`,
        })),
      });
    }

    const remarkTotal = abnormal.map((a) => a.remark).join(", ").length;

    // ── การดัดแปลงรถ และคำรับรองของผู้บันทึก ──────────────────
    //
    // ทั้งสองเรื่องไม่มีผลต่อคะแนน ด่านตรวจจึงอยู่ที่นี่ ไม่ได้อยู่ใน services/scoring.js
    // เพื่อให้คำว่า "ไม่มีผลต่อคะแนน" เป็นจริงในเชิงโครงสร้าง ไม่ใช่แค่คำพูด
    // เส้นแบ่งคือ scoring.js ตอบว่า "คะแนนเท่าไร" ส่วนที่นี่ตอบว่า "ส่งได้หรือยัง"
    const isModified = flag01(body.is_modified);
    const modifyNote = String(body.modify_note || "").trim().slice(0, 512);
    const certified = body.certified === true || body.certified === "true";

    // นับรูปจุดที่ดัดแปลง กรองแถวที่ยังไม่มีไฟล์จริงออก
    // เรียงตาม id ให้ตรงกับลำดับที่หน้าเว็บแสดง ข้อความเตือนจะได้บอกเลขรูปถูก
    const modifyPhotos = (await InspectionFile.findAll({
      where: { inspection_id: inspectionId, file_kind: "modify_photo" },
      attributes: ["file_path", "file_title"],
      order: [["id", "ASC"]],
    })).filter((row) => row.file_path);
    const modifyPhotoCount = modifyPhotos.length;

    const defectPhotos = (await InspectionFile.findAll({
      where: { inspection_id: inspectionId, file_kind: "defect_photo" },
      attributes: ["file_path", "file_title"],
      order: [["id", "ASC"]],
    })).filter((row) => row.file_path);

    // รูปแบบรายการต้องบอกว่าเป็นรูปอะไร ถ้าถ่ายมากว้าง ๆ คนดูจะไม่รู้ว่ารูปนี้หมายถึงจุดไหน
    const untitled = (rows, label) =>
      rows
        .map((row, i) => (String(row.file_title || "").trim() ? null : i + 1))
        .filter(Boolean)
        .map((n) => ({ message: `กรุณาระบุคำอธิบายของ${label}ที่ ${n}` }));

    // รูปประกอบการตรวจ (รถยนต์ 8 / จักรยานยนต์ 6 / รอบเก่าตามที่ล็อก): ช่องบังคับต้องมีรูปจริงเท่านั้น ระบุเหตุผลแทนไม่ได้
    // (ช่องไม่บังคับเว้นได้) ด่านตรวจทำเฉพาะตอนส่งผล ตอนบันทึกร่างยังขาดได้
    const photoSlots = photoSlotsOf(template);
    const conditionPhotos = await InspectionFile.findAll({
      where: { inspection_id: inspectionId, file_kind: "condition" },
      attributes: ["file_index", "file_path"],
    });
    const photoFilled = new Set(
      conditionPhotos.filter((row) => row.file_path).map((row) => Number(row.file_index)),
    );

    if (submit) {
      const extraIssues = [];

      // เกินกล่องในรายงานแล้วข้อความท้าย ๆ จะหาย บนเอกสารที่ต้องลงนาม
      if (remarkTotal > REMARK_TOTAL_MAX) {
        extraIssues.push({
          message: `หมายเหตุรวมกันยาวเกินพื้นที่ในรายงาน (${remarkTotal}/${REMARK_TOTAL_MAX} ตัวอักษร) กรุณาย่อข้อความ`,
        });
      }

      // คะแนนหมวดอายุ/ระยะทางเลือกค่าที่ต่ำกว่า ถ้าเว้นเลขไมล์ รถที่วิ่งเยอะจะหลบการหักคะแนนได้
      // ด่านนี้อยู่ตรงนี้ ไม่อยู่ใน scoring.js เพราะการลงนามและรายงานก็คิดคะแนนด้วยตัวเดียวกัน
      // ถ้าบังคับในนั้น งานเดิมที่ส่งไปแล้วโดยไม่มีเลขไมล์จะลงนามปิดงานไม่ได้
      if (result.mileage.value === null) {
        extraIssues.push({ message: "กรุณากรอกเลขไมล์" });
      }

      // ต้องแยก "ตอบว่าไม่มี" กับ "ลืมตอบ" ให้ได้ จึงบังคับให้ตอบก่อนส่ง
      if (isModified === null) {
        extraIssues.push({ message: "กรุณาระบุว่ายานพาหนะมีการดัดแปลงหรือไม่" });
      }

      if (isModified === 1) {
        // บังคับคำอธิบายแทนการบังคับแนบเอกสาร เพราะบางคนทำเอกสารหายจริง
        // แต่ต้องมีคำอธิบายเป็นลายลักษณ์อักษรไว้เสมอ
        if (!modifyNote) {
          extraIssues.push({ message: "กรุณากรอกคำอธิบายว่าดัดแปลงอะไรไป" });
        }
        if (modifyPhotoCount === 0) {
          extraIssues.push({ message: "กรุณาแนบรูปจุดที่ดัดแปลงอย่างน้อย 1 รูป" });
        }
        extraIssues.push(...untitled(modifyPhotos, "รูปจุดที่ดัดแปลง"));
      }

      // รูปจุดชำรุดไม่บังคับแนบ แต่ถ้าแนบแล้วต้องบอกว่าชำรุดอะไร
      extraIssues.push(...untitled(defectPhotos, "รูปจุดชำรุด"));

      photoSlots.forEach(({ index, name, required }) => {
        if (required && !photoFilled.has(index)) {
          extraIssues.push({ message: `กรุณาแนบรูป "${name}"` });
        }
      });

      if (!certified) {
        extraIssues.push({ message: "กรุณาติ๊กรับรองว่าข้อมูลถูกต้องและเป็นความจริง" });
      }

      if (extraIssues.length) {
        return res.status(400).json({
          message: "ยังกรอกข้อมูลไม่ครบ ยังส่งผลการตรวจไม่ได้",
          code: "INCOMPLETE",
          issues: extraIssues,
        });
      }
    }

    // คำรับรองผูกกับ "ข้อมูลชุดที่ส่ง" ไม่ใช่ผูกกับตัวคน
    // พอข้อมูลเปลี่ยน คำรับรองเดิมก็ใช้ไม่ได้ จึงล้างทิ้งทุกครั้งที่บันทึกฉบับร่าง
    // (ถ้าไม่ล้าง คนที่ส่งผลแล้วกลับมาแก้แบบร่าง จะเหลือคำรับรองของข้อมูลชุดเก่าค้างอยู่
    //  ซึ่งเป็นช่องเดียวกับกรณีถูกตีกลับที่ vehicleSignController ล้างให้)
    const certification = submit
      ? {
          certified_at: new Date(),
          certified_by: req.user.user_id || null,
          certified_name: req.user.name || req.user.usercode || null,
          certified_text: CERTIFICATION_TEXT,
        }
      : { certified_at: null, certified_by: null, certified_name: null, certified_text: null };

    // ── สำเนาสังกัดระดับกอง/แผนก (migration 015) ──
    //
    // รายงานผลตรวจต้องแสดงสังกัด ณ ปีที่ตรวจ ไม่ใช่สังกัดปัจจุบัน
    // ระดับฝ่ายใช้ chk_checkupplan.orgid ที่เป็นสำเนาอยู่แล้ว
    // แต่ระดับกอง/แผนกอ่านจาก chk_vehicles.unit_id ซึ่งเปลี่ยนตามรถ
    // พอรถย้ายสังกัด รายงานปีเก่าจะแสดงกองใหม่ จึงต้องเก็บสำเนาไว้ที่นี่
    //
    // เก็บเฉพาะตอนส่งผล (submit) ไม่ใช่ตอนบันทึกฉบับร่าง เพราะเป็นการบันทึกว่า
    // "ตอนประกาศผล รถสังกัดที่ไหน" ส่งผลใหม่หลังถูกตีกลับจะเขียนทับ
    // ซึ่งถูกต้อง เพราะเป็นการประกาศผลครั้งใหม่
    //
    // บันทึกฉบับร่างไม่แตะ (ส่ง object ว่าง คอลัมน์จึงไม่เข้า SET)
    // ต่างจากคำรับรองที่ต้องล้าง เพราะคำรับรองเป็นคำยืนยันของคน
    // ส่วนสำเนาสังกัดเป็นข้อเท็จจริงของผลที่ประกาศไว้ล่าสุด
    //
    // เลขที่ระบุตัวรถ (ทะเบียน จังหวัด เลข กฟผ.) ใช้กฎเดียวกัน
    // เพราะตัวนำเข้าอัปเดตเลขเหล่านี้บนรถคันเดิมได้ ใบรายงานย้อนหลังต้องแสดงเลขตอนตรวจ
    // (เดิม plate_snapshot เขียนทุกครั้งที่บันทึก รวมฉบับร่าง เปลี่ยนมาเขียนตอนส่งผลอย่างเดียว)
    // ── สีรถ ──
    // ผู้ตรวจยืนยันสีที่เห็นจริง (หน้าเว็บเติมสีจากข้อมูลรถไว้ให้ แก้ได้ถ้ารถทำสีใหม่)
    // เก็บทั้งตอนร่างและตอนส่ง เพราะเป็นค่าที่ผู้ตรวจกรอก ไม่ใช่สำเนาจากข้อมูลรถ
    // ถ้าร่างไม่เก็บ ผู้ตรวจที่แก้สีแล้วปิดหน้าไปก่อนส่ง จะเห็นสีเดิมกลับมา
    // ตอนส่งผลถ้าว่าง ใช้สีในข้อมูลรถ (= ยืนยันว่าสีตรงกับข้อมูลรถ)
    // ไม่แก้ chk_vehicles.color ที่นี่ ให้ superadmin กดอัปเดตจากหน้าลงนามเอง (applyColor)
    const colorInput = body.color === undefined ? undefined : String(body.color || "").trim().slice(0, 50);
    const colorSnapshot = colorInput !== undefined
      ? { color_snapshot: colorInput || (submit ? vehicle.color || null : null) }
      : submit && !inspection.color_snapshot
        ? { color_snapshot: vehicle.color || null }
        : {};

    const unit = vehicle.unit;
    const unitSnapshot = submit
      ? {
          plate_snapshot: vehicle.plate_no,
          plate_province_snapshot: vehicle.plate_province || null,
          asset_no_snapshot: vehicle.asset_no || null,
          // ฝ่ายเก็บทุกคัน ส่วนกองและแผนกเก็บเฉพาะรถที่สังกัดลงไปถึงระดับนั้น
          orgid_snapshot: vehicle.orgid,
          org_name_snapshot: vehicle.organization ? vehicle.organization.name : null,
          org_abbr_snapshot: vehicle.organization ? vehicle.organization.abbr : null,
          unit_id_snapshot: unit ? unit.unit_id : null,
          // แผนกจะเก็บชื่อกองแม่ไว้ในช่อง division ส่วนกองเก็บชื่อตัวเองที่ช่องนั้น
          division_snapshot: unit
            ? unit.unit_type === "แผนก"
              ? (unit.parent ? unit.parent.name : null)
              : unit.name
            : null,
          section_snapshot: unit && unit.unit_type === "แผนก" ? unit.name : null,
          unit_abbr_snapshot: unitLabelOf(vehicle),
          division_abbr_snapshot: unit ? labelOf(unit.unit_type === "แผนก" ? unit.parent : unit) : null,
        }
      : {};

    await sequelize.transaction(async (t) => {
      // ── 1) หัวรอบตรวจ ──
      await inspection.update(
        {
          inspection_date: result.inspection_date,
          mile: result.mileage.value,
          age_source: result.age.source,
          age_years: result.age.years,
          age_months: result.age.months,
          age_score: result.age.score,
          mile_score: result.mileage.score,
          tor_required: result.tor.required === null ? null : result.tor.required ? 1 : 0,
          tor_result: result.tor.result,
          summary_score: result.total,
          summary_result: result.complete
            ? result.is_unfit
              ? "ไม่ควรใช้งานต่อ"
              : "คะแนนไม่ต่ำกว่าเกณฑ์"
            : null,
          is_unfit: result.is_unfit === null ? null : result.is_unfit ? 1 : 0,
          update_by: req.user.usercode || req.user.name || null,
          // ไม่ล้าง modify_note และไม่ลบไฟล์แนบเมื่อสลับไปตอบว่า "ไม่มี"
          // เพราะไม่ควรทำลายสิ่งที่ผู้ใช้กรอกไว้เพราะกดผิดครั้งเดียว สลับกลับมาก็ได้ของเดิม
          //
          // กฎที่ตามมา: ข้อมูล modify_* ทั้งหมดมีความหมายเฉพาะเมื่อ is_modified = 1
          // ใครจะอ่านไปใช้ (รายงาน Excel, หน้า PDF) ต้องเช็ก is_modified ก่อนเสมอ
          is_modified: isModified,
          modify_note: modifyNote || null,
          ...certification,
          ...unitSnapshot,
          ...colorSnapshot,
        },
        { transaction: t },
      );

      // ── 2) คะแนนรายหมวด ──
      for (const item of template.items) {
        const section = sectionOf(item.item_id);
        const manualTor = item.item_type === "TOR" && result.tor.required === false;

        const [detail] = await inspectiondetails.findOrCreate({
          where: { inspection_id: inspectionId, item_id: item.item_id },
          defaults: { inspection_id: inspectionId, item_id: item.item_id },
          transaction: t,
        });

        await detail.update(
          {
            score_received: section && section.score !== null ? section.score : null,
            score_source: manualTor ? "manual" : "auto",
            // คงชื่อผู้ให้คะแนนเดิมไว้ ถ้ารอบนี้ไม่ใช่ superadmin เป็นคนกรอก
            scored_by: manualTor
              ? torScoreProvided && section && section.score !== null
                ? req.user.user_id
                : detail.scored_by
              : null,
          },
          { transaction: t },
        );

        // ── 3) คำตอบรายข้อย่อย ──
        for (const sub of item.subitems) {
          const answer = answersInput[sub.subitem_id] || {};
          const level = flag01(answer.result);

          const [subdetail] = await inspecsubdetails.findOrCreate({
            where: { detail_id: detail.detail_id, subitem_id: sub.subitem_id },
            defaults: { detail_id: detail.detail_id, subitem_id: sub.subitem_id },
            transaction: t,
          });

          await subdetail.update(
            {
              level_score: level,
              // หมายเหตุเก็บเฉพาะข้อที่ตอบว่าไม่ปกติ
              remark: level === 0 ? String(answer.remark || "").trim() || null : null,
            },
            { transaction: t },
          );
        }
      }

      // ── 4) เลื่อนสถานะเมื่อส่งผล ──
      // ยังไม่ถึงขั้นบันทึกผล -> เลื่อนขึ้นมาเป็น 3
      // ถูกตีกลับมา (7) -> ส่งใหม่แล้วกลับมาเป็น 3 เพื่อให้ลงนามรอบใหม่ได้
      // ส่วนสถานะ 4-5 (ลงนามแล้ว/อนุมัติไปบางส่วน) ไม่แตะ ตามที่ตกลงว่าแก้ผลไม่ยุ่งกับสถานะ
      if (submit && (plan.statusid < STATUS_SAVED || plan.statusid === STATUS_RETURNED)) {
        await plan.update({ statusid: STATUS_SAVED, update: new Date() }, { transaction: t });
      }
    });

    // ส่งผลใหม่หลังถูกตีกลับ -> ลายเซ็นถูกล้างไปแล้วตอนตีกลับ จึงวนกลับไปที่คนที่ 1
    // ต้องแจ้งซ้ำ ไม่งั้นโซ่การแจ้งเตือนขาดตรงนี้ งานจะค้างเงียบ ๆ
    const mail = submit && wasReturned
      ? await notifyNextSigner(inspectionId, { isReturned: true })
      : { sent: 0, failed: 0, skipped: "ไม่ใช่การส่งผลใหม่หลังถูกตีกลับ" };

    return res.json({
      message: submit
        ? waitingTorOnly
          ? "ส่งผลการตรวจเรียบร้อย (รอ กพน-ห. ให้คะแนน ตรอ. ตอนอนุมัติ)"
          : "ส่งผลการตรวจเรียบร้อย"
        : "บันทึกฉบับร่างเรียบร้อย",
      submitted: submit,
      waiting_tor_score: waitingTorOnly,
      statusid: plan.statusid,
      result,
      mail,
    });
  } catch (error) {
    console.error("save vehicle-inspection error:", error);
    return res.status(500).json({ message: "บันทึกผลการตรวจไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// PUT /vehicle-inspection/:inspection_id/apply-color   (เฉพาะ superadmin ล็อกที่ route)
// อัปเดตสีในข้อมูลรถให้ตรงกับสีที่ผู้ตรวจยืนยันในรอบนี้
// ใช้เมื่อรถทำสีใหม่แล้วข้อมูลรถยังไม่ถูกแก้ หน้าลงนามจะเตือนเมื่อสองค่าไม่ตรงกัน
// แก้เฉพาะ chk_vehicles.color ไม่แตะผลตรวจหรือสำเนาของรอบตรวจใด ๆ
exports.applyColor = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }
    const inspection = await ChkInspection.findByPk(inspectionId, { attributes: ["plan_id", "color_snapshot"] });
    if (!inspection) return res.status(404).json({ message: "ไม่พบรอบการตรวจนี้" });
    if (!inspection.color_snapshot) {
      return res.status(400).json({ message: "รอบตรวจนี้ยังไม่มีสีที่ผู้ตรวจยืนยัน" });
    }
    const plan = await ChkCheckupplan.findByPk(inspection.plan_id, { attributes: ["vehicle_id"] });
    const vehicle = plan ? await ChkVehicle.findByPk(plan.vehicle_id) : null;
    if (!vehicle) return res.status(404).json({ message: "ไม่พบยานพาหนะของรอบนี้" });

    const before = vehicle.color || null;
    await vehicle.update({ color: inspection.color_snapshot });
    return res.json({
      message: `อัปเดตสีในข้อมูลยานพาหนะเป็น "${inspection.color_snapshot}" เรียบร้อย`,
      before,
      color: inspection.color_snapshot,
    });
  } catch (error) {
    console.error("applyColor error:", error);
    return res.status(500).json({ message: "อัปเดตสีไม่สำเร็จ" });
  }
};
