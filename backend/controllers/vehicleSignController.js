// ลงนามและอนุมัติผลการตรวจสภาพยานพาหนะ (ขั้นตอนใหม่ migration 021)
//
// ขั้นตอน
//   1) ผู้ตรวจส่งผล (สถานะ 3) แล้วกรอกรหัสผู้ลงนาม 1 คน
//      ผู้ลงนาม = ผู้ตรวจ/ผู้แทนหน่วยงานเจ้าของยานพาหนะ ใครก็ได้ที่อยู่ฝ่ายเดียวกับรถ
//      ระบุแล้วเปลี่ยนไม่ได้
//   2) ผู้ลงนามลงนาม -> สถานะ 4 "ลงนามแล้ว รออนุมัติ"
//   3) superadmin คนไหนก็ได้กดอนุมัติ ไม่มีลำดับ
//      อนุมัติคนแรก -> สถานะ 5 "อนุมัติแล้ว 1 คน"
//      อนุมัติคนที่ 2 -> สถานะ 6 เสร็จสิ้น (ปิดงาน)
//   ตีกลับได้ทุกเมื่อก่อนปิดงาน (superadmin) -> สถานะ 7 ล้างการลงนามและการอนุมัติทั้งหมด
//
// แถวใน chk_inspectors แยกด้วย signer_role
//   sign     ผู้ลงนาม order 1 สร้างตอนกรอกรหัส
//   approve  ผู้อนุมัติ order 2, 3 สร้างตอนกดอนุมัติ (ไม่รู้ล่วงหน้าว่าใครจะอนุมัติ)
//   legacy   งานที่ปิดไปแล้วด้วยขั้นตอนเดิม 3 คน เก็บไว้ให้อ่านย้อนหลังเท่านั้น
//
// กฎที่ห้ามต้องตรวจที่นี่ ไม่ใช่แค่ซ่อนปุ่มในหน้าเว็บ
//   ผู้ลงนามอนุมัติงานตัวเองไม่ได้ / superadmin คนเดิมอนุมัติซ้ำไม่ได้
//   อนุมัติก่อนผู้ลงนามลงนามไม่ได้ / ยกเลิกการอนุมัติไม่ได้ (ต้องตีกลับแทน)

const sequelize = require("../config/database");
const { Op, UniqueConstraintError } = require("sequelize");
const {
  ChkStatus,
  ChkOrganize,
  ChkCheckupplan,
  ChkVehicle,
  ChkInspection,
  ChkUser,
  Inspector,
  ChkInspectionReturn,
  inspectiondetails,
  inspecsubdetails,
} = require("../models");
// ใช้เกณฑ์ที่ล็อกไว้กับรอบตรวจตอนเริ่มตรวจ ไม่ใช่เกณฑ์ปัจจุบัน (services/criteriaService.js)
const { loadTemplateFor } = require("../services/criteriaService");
const { scoreInspection } = require("../services/scoring");
const {
  notifyAfterAssign,
  notifyApprovalRequest,
  notifyApproved,
  notifyReturned,
} = require("../services/signerNotify");
const { checkAccess } = require("../services/accessYear");
const { withContact } = require("../config/support");
const { canActOn, forbidden, sendForbidden } = require("../services/orgAccess");
const { ownerOf, vehicleOrgInclude, vehicleUnitInclude, OWNER_SNAPSHOT_FIELDS } = require("../services/unitLabel");

const STATUS_SAVED = 3; // บันทึกผล (รอผู้ลงนาม)
const STATUS_SIGNED = 4; // ลงนามแล้ว รออนุมัติ
const STATUS_APPROVED_ONE = 5; // อนุมัติแล้ว 1 คน
const STATUS_DONE = 6; // เสร็จสิ้น
const STATUS_RETURNED = 7; // ส่งกลับแก้ไข

const APPROVALS_REQUIRED = 2;
const ROLE = { LEGACY: "legacy", SIGN: "sign", APPROVE: "approve" };


// ───────────────────────────────────────────────────────────
// ตัวช่วย: โหลดรอบตรวจ + แผน + รถ + แบบตรวจ + คะแนนปัจจุบัน
async function loadContext(inspectionId) {
  const inspection = await ChkInspection.findByPk(inspectionId);
  if (!inspection) return { error: { code: 404, message: "ไม่พบรอบการตรวจนี้" } };

  const plan = await ChkCheckupplan.findByPk(inspection.plan_id);
  if (!plan) return { error: { code: 404, message: "ไม่พบแผนการตรวจของรอบนี้" } };

  const vehicle = await ChkVehicle.findByPk(plan.vehicle_id);
  if (!vehicle) return { error: { code: 404, message: "ไม่พบยานพาหนะของรอบนี้" } };

  const template = await loadTemplateFor(vehicle.form_id, inspection.criteria_snapshot);
  if (!template) return { error: { code: 404, message: "ไม่พบแบบตรวจของยานพาหนะนี้" } };

  return { inspection, plan, vehicle, template };
}

// คำตอบรายข้อย่อยที่บันทึกไว้ -> รูปแบบที่ scoring.js รับ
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

// คะแนน ตรอ. ที่กรอกมือ เก็บอยู่ใน chk_inspectiondetails ของหมวด TOR
async function loadTorManualScore(inspectionId, template) {
  const torItem = template.items.find((i) => i.item_type === "TOR");
  if (!torItem) return { torItem: null, score: null };

  const detail = await inspectiondetails.findOne({
    where: { inspection_id: inspectionId, item_id: torItem.item_id },
    attributes: ["detail_id", "score_received", "score_source"],
  });

  return {
    torItem,
    detail,
    score: detail && detail.score_source === "manual" ? detail.score_received : null,
  };
}

// คำนวณคะแนนจากสิ่งที่บันทึกไว้ในฐานข้อมูล (ไม่เชื่อค่าที่ client ส่งมา)
async function scoreFromDb(ctx, overrideTorManualScore) {
  const { inspection, vehicle, template } = ctx;
  const answers = await loadAnswers(inspection.inspection_id);
  const tor = await loadTorManualScore(inspection.inspection_id, template);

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
    torManualScore:
      overrideTorManualScore === undefined ? tor.score : overrideTorManualScore,
    answers,
  });

  return { result, tor };
}

// หา user จากรหัสพนักงาน พร้อมตรวจว่าใช้งานระบบได้จริง
async function resolveSigner(usercode, label) {
  const code = String(usercode || "").trim();
  if (!code) return { error: `กรุณากรอกรหัสพนักงานของ${label}` };

  const user = await ChkUser.findOne({ where: { usercode: code } });
  // ผู้ตรวจเป็นคนเห็นข้อความเหล่านี้ (ไม่ใช่เจ้าของบัญชี) จึงบอกช่องทางติดต่อไว้ด้วย
  if (!user) return { error: withContact(`ไม่พบรหัสพนักงาน ${code} (${label})`) };

  if (!user.is_active) return { error: withContact(`บัญชี ${code} ถูกระงับการใช้งาน (${label})`) };

  const access = await checkAccess(user);
  if (!access.allowed) {
    // คงปีไว้ ผู้ตรวจจะรู้ว่าทำไมระบุคนนี้ไม่ได้ (ปีเปลี่ยนตามปีที่ใช้งาน)
    return { error: withContact(`${code} ไม่มีสิทธิ์ใช้งานระบบในปี ${access.year} (${label})`) };
  }

  return { user };
}

// แยกแถวตามบทบาท
function splitRoles(rows) {
  const legacy = rows.filter((r) => r.signer_role === ROLE.LEGACY);
  const signer = rows.find((r) => r.signer_role === ROLE.SIGN) || null;
  const approvals = rows
    .filter((r) => r.signer_role === ROLE.APPROVE)
    .sort((a, b) => a.order_approve - b.order_approve);
  return { isLegacy: legacy.length > 0, signer, approvals };
}

// ขั้นของงานตอนนี้ ใช้ทั้งหน้าบันทึกผล หน้าลงนาม และหน้ารายการ
//   assign    ส่งผลแล้ว ยังไม่ได้กรอกรหัสผู้ลงนาม
//   sign      รอผู้ลงนามลงนาม
//   approve   ลงนามแล้ว รอ superadmin อนุมัติให้ครบ
//   returned  ถูกตีกลับ รอผู้ตรวจส่งผลใหม่
//   done      ปิดงานแล้ว
//   pending   ยังไม่ได้ส่งผล
function stageOf(plan, parts) {
  if (plan.statusid === STATUS_DONE) return "done";
  if (plan.statusid === STATUS_RETURNED) return "returned";
  if (plan.statusid < STATUS_SAVED) return "pending";
  if (parts.isLegacy) return "done";
  if (!parts.signer) return "assign";
  if (parts.signer.status !== 1) return "sign";
  return "approve";
}

// ───────────────────────────────────────────────────────────
// GET /vehicle-inspection/:inspection_id/signers
// สถานะผู้ลงนามและผู้อนุมัติ + สิ่งที่คนที่เปิดดูอยู่ทำได้
exports.getSigners = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { plan } = ctx;
    const { result, tor } = await scoreFromDb(ctx);

    const rows = await Inspector.findAll({
      where: { inspection_id: inspectionId },
      include: [
        {
          model: ChkUser,
          as: "user",
          attributes: ["user_id", "usercode", "name", "position", "tel", "orgid", "role"],
          // abbr ไว้ให้ใบรายงาน PDF ใช้ ช่อง "หน่วยงาน" ในตารางลงนามแคบ ชื่อเต็มไม่พอ
          include: [
            { model: ChkOrganize, as: "organization", attributes: ["costctr", "name", "abbr"] },
          ],
        },
      ],
      order: [["order_approve", "ASC"]],
    });

    const parts = splitRoles(rows);
    const stage = stageOf(plan, parts);
    const currentScore = result.total;
    // ผู้ชมที่ไม่ได้เข้าสู่ระบบ (แดชบอร์ดสาธารณะ) req.user = null: ไม่มีบทบาท ไม่มีคิวให้ทำ
    const me = req.user ? req.user.user_id : null;
    const isSuperadmin = req.user?.role === "superadmin";
    const mine = rows.find((r) => r.inspector_id === me) || null;

    const signers = rows.map((row) => {
      const signed = row.status === 1;
      // ผลถูกแก้หลังคนนี้ลงนาม/อนุมัติหรือยัง (เทียบคะแนนที่จดไว้กับคะแนนตอนนี้)
      // ดูเฉพาะตอนยังไม่ปิดงาน เพราะธงนี้มีไว้ให้คนที่ต้องตัดสินใจคนถัดไปเห็น
      const changedAfterSign =
        signed &&
        plan.statusid !== STATUS_DONE &&
        row.score_at_sign !== null &&
        Number(row.score_at_sign) !== Number(currentScore);

      // คนที่ลงนามแล้วใช้สำเนา ณ ตอนลงนาม ส่วนคนที่ยังไม่ลงนามดึงข้อมูลปัจจุบัน
      return {
        order_approve: row.order_approve,
        role: row.signer_role,
        usercode: row.user ? row.user.usercode : null,
        name: row.inspector_name || (row.user ? row.user.name : null),
        position: row.inspector_pos || (row.user ? row.user.position : null),
        tel: row.inspector_tel || (row.user ? row.user.tel : null),
        ...signerOrg(row, signed),
        signed,
        approve_date: row.approve_date,
        score_at_sign: row.score_at_sign === null ? null : Number(row.score_at_sign),
        changed_after_sign: changedAfterSign,
      };
    });

    // สิ่งที่คนที่เปิดดูอยู่ทำได้ตอนนี้
    let myAction = null;
    if (stage === "sign" && parts.signer.inspector_id === me) myAction = "sign";
    if (stage === "approve" && isSuperadmin && !mine) myAction = "approve";

    const returns = await ChkInspectionReturn.findAll({
      where: { inspection_id: inspectionId },
      include: [{ model: ChkUser, as: "returnedBy", attributes: ["usercode", "name"] }],
      order: [["returned_at", "DESC"]],
    });

    // ชื่อสถานะจากตารางเดียวกับหน้ารายการลงนามและหน้าบันทึกข้อมูล
    const status = await ChkStatus.findByPk(plan.statusid, { attributes: ["status"] });

    return res.json({
      inspection_id: inspectionId,
      statusid: plan.statusid,
      status_name: status ? status.status : null,
      stage,
      legacy: parts.isLegacy,
      // กรอกรหัสผู้ลงนามได้เมื่อส่งผลแล้ว และยังไม่เคยกรอก
      // และต้องเป็นรถในฝ่ายของผู้ใช้ (services/orgAccess.js) คนนอกฝ่ายไม่เห็นช่องกรอก
      can_assign: plan.statusid >= STATUS_SAVED && plan.statusid !== STATUS_DONE && rows.length === 0 &&
        canActOn(req.user, ctx.vehicle.orgid),
      signers,
      approvals_done: parts.approvals.length,
      approvals_required: APPROVALS_REQUIRED,
      my_action: myAction,
      // บทบาทของคนที่เปิดดูในงานนี้ ใช้บอกเหตุผลว่าทำไมอนุมัติไม่ได้
      my_role: mine ? mine.signer_role : null,
      current_score: currentScore,
      score_complete: result.complete,
      // หมวด ตรอ. ยังรอ superadmin กรอกคะแนนอยู่หรือไม่
      tor_pending:
        !!tor.torItem &&
        result.sections.some(
          (s) => s.item_id === tor.torItem.item_id && s.pending_reason === "TOR_MANUAL_MISSING",
        ),
      tor_max: tor.torItem ? tor.torItem.total_score : null,
      is_unfit: result.is_unfit,
      unfit_threshold: result.unfit_threshold,
      returns: returns.map((r) => ({
        round_no: r.round_no,
        reason: r.reason,
        returned_at: r.returned_at,
        returned_by: r.returnedBy ? r.returnedBy.name : null,
      })),
    });
  } catch (error) {
    console.error("getSigners error:", error);
    return res.status(500).json({ message: "โหลดข้อมูลผู้ลงนามไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// GET /vehicle-inspection/pending-signatures
// รายการงานที่เกี่ยวกับ "เรา" แบ่งเป็นกลุ่ม
//   my_turn     เราเป็นผู้ลงนาม และถึงเวลาลงนามแล้ว
//   to_approve  (superadmin) ผู้ลงนามลงนามแล้ว และเรายังไม่ได้อนุมัติ
//   waiting     เราเป็นผู้ลงนาม แต่ยังลงนามไม่ได้ (เช่น ถูกตีกลับ รอผู้ตรวจส่งใหม่)
//   signed      เราลงนามหรืออนุมัติไปแล้ว
exports.pendingSignatures = async (req, res) => {
  try {
    const me = req.user.user_id;
    const isSuperadmin = req.user.role === "superadmin";

    const myRows = await Inspector.findAll({
      where: { inspector_id: me },
      attributes: ["inspection_id", "order_approve", "signer_role", "status", "approve_date"],
      raw: true,
    });
    const myByInspection = new Map(myRows.map((r) => [r.inspection_id, r]));

    // งานรออนุมัติ: เฉพาะ superadmin และตัดงานที่เรามีชื่ออยู่แล้วออก
    // (ผู้ลงนามอนุมัติงานตัวเองไม่ได้ และคนที่อนุมัติแล้วไม่ต้องเห็นซ้ำ)
    let approveInspectionIds = [];
    if (isSuperadmin) {
      const waitingPlans = await ChkCheckupplan.findAll({
        where: { statusid: { [Op.in]: [STATUS_SIGNED, STATUS_APPROVED_ONE] } },
        attributes: ["id"],
        raw: true,
      });
      if (waitingPlans.length) {
        const waitingInspections = await ChkInspection.findAll({
          where: { plan_id: { [Op.in]: waitingPlans.map((p) => p.id) } },
          attributes: ["inspection_id"],
          raw: true,
        });
        approveInspectionIds = waitingInspections
          .map((i) => i.inspection_id)
          .filter((id) => !myByInspection.has(id));
      }
    }

    const inspectionIds = [...new Set([...myRows.map((r) => r.inspection_id), ...approveInspectionIds])];
    const emptyCounts = { my_turn: 0, to_approve: 0, waiting: 0, signed: 0 };
    if (inspectionIds.length === 0) {
      return res.json({ items: [], counts: emptyCounts });
    }

    const approvalCounts = {};
    (await Inspector.findAll({
      where: { inspection_id: { [Op.in]: inspectionIds }, signer_role: ROLE.APPROVE },
      attributes: ["inspection_id"],
      raw: true,
    })).forEach((r) => {
      approvalCounts[r.inspection_id] = (approvalCounts[r.inspection_id] || 0) + 1;
    });

    const inspections = await ChkInspection.findAll({
      where: { inspection_id: { [Op.in]: inspectionIds } },
      attributes: [
        "inspection_id", "plan_id", "inspection_date", "summary_score", "is_unfit",
        ...OWNER_SNAPSHOT_FIELDS,
      ],
      raw: true,
    });

    const plans = await ChkCheckupplan.findAll({
      where: { id: { [Op.in]: inspections.map((i) => i.plan_id) } },
      attributes: ["id", "year", "orgid", "vehicle_id", "statusid"],
      include: [
        { model: ChkStatus, as: "status", attributes: ["status"] },
        {
          model: ChkVehicle,
          as: "detail",
          attributes: ["plate_no", "plate_province", "brand", "model", "orgid"],
          include: [vehicleOrgInclude, vehicleUnitInclude],
        },
      ],
    });
    const planById = new Map(plans.map((p) => [p.id, p]));

    const items = [];
    inspections.forEach((inspection) => {
      const plan = planById.get(inspection.plan_id);
      if (!plan) return;

      const mine = myByInspection.get(inspection.inspection_id) || null;
      let bucket;
      let myRole;

      if (!mine) {
        bucket = "to_approve";
        myRole = "approver";
      } else {
        myRole = mine.signer_role;
        if (mine.status === 1) bucket = "signed";
        else if (mine.signer_role === ROLE.SIGN && plan.statusid === STATUS_SAVED) bucket = "my_turn";
        else bucket = "waiting";
      }

      items.push({
        inspection_id: inspection.inspection_id,
        plan_id: plan.id,
        year: plan.year,
        statusid: plan.statusid,
        status_name: plan.status ? plan.status.status : null,
        // หน่วยงานและฝ่ายของรถที่ใช้แสดงในตาราง (services/unitLabel.js)
        owner: ownerOf(plan.detail, inspection),
        vehicle: plan.detail,
        inspection_date: inspection.inspection_date
          ? String(inspection.inspection_date).slice(0, 10)
          : null,
        summary_score: inspection.summary_score === null ? null : Number(inspection.summary_score),
        is_unfit: inspection.is_unfit,
        my_role: myRole,
        my_order: mine ? mine.order_approve : null,
        my_signed: !!mine && mine.status === 1,
        my_approve_date: mine ? mine.approve_date : null,
        approvals_done: approvalCounts[inspection.inspection_id] || 0,
        approvals_required: APPROVALS_REQUIRED,
        is_my_turn: bucket === "my_turn" || bucket === "to_approve",
        bucket,
      });
    });

    items.sort((a, b) => {
      if (a.is_my_turn !== b.is_my_turn) return a.is_my_turn ? -1 : 1;
      return String(b.inspection_date || "").localeCompare(String(a.inspection_date || ""));
    });

    const counts = { ...emptyCounts };
    items.forEach((i) => {
      counts[i.bucket] += 1;
    });

    return res.json({ items, counts });
  } catch (error) {
    console.error("pendingSignatures error:", error);
    return res.status(500).json({ message: "โหลดรายการที่ต้องลงนามไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/signers
// body: { signer_usercode }
// ระบุผู้ลงนาม 1 คน ต้องอยู่ฝ่ายเดียวกับรถ ระบุแล้วเปลี่ยนไม่ได้
exports.assignSigners = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { plan, vehicle } = ctx;

    // ระบุผู้ลงนามได้เฉพาะรถในฝ่ายตัวเอง (superadmin ได้ทุกฝ่าย)
    if (!canActOn(req.user, vehicle.orgid)) {
      return sendForbidden(res, await forbidden(vehicle.orgid));
    }

    if (plan.statusid < STATUS_SAVED) {
      return res.status(400).json({
        message: "ต้องส่งผลการตรวจก่อน จึงจะระบุผู้ลงนามได้",
        code: "NOT_SAVED_YET",
      });
    }

    if (plan.statusid === STATUS_DONE) {
      return res.status(400).json({ message: "ผลการตรวจนี้ปิดงานแล้ว", code: "ALREADY_DONE" });
    }

    const existing = await Inspector.count({ where: { inspection_id: inspectionId } });
    if (existing > 0) {
      return res.status(409).json({
        message: "รอบตรวจนี้ระบุผู้ลงนามไว้แล้ว",
        code: "ALREADY_ASSIGNED",
      });
    }

    const label = "ผู้ตรวจ/ผู้แทนหน่วยงานเจ้าของยานพาหนะ";
    const resolved = await resolveSigner((req.body || {}).signer_usercode, label);
    if (resolved.error) {
      return res.status(400).json({ message: resolved.error, code: "INVALID_SIGNERS", errors: [resolved.error] });
    }
    const user = resolved.user;

    // ผู้ลงนามต้องอยู่ฝ่ายเดียวกับ "รถ" จะเป็นผู้ตรวจเองหรือคนอื่นก็ได้
    // เพราะผู้ตรวจอาจเป็นช่างที่ยืมมาจากฝ่ายอื่น แต่คนรับรองผลต้องเป็นคนของเจ้าของรถ
    if (user.orgid !== vehicle.orgid) {
      const owner = await ChkOrganize.findByPk(vehicle.orgid);
      const ownerabbr = owner ? owner.abbr || owner.name : vehicle.orgid;
      const message = `${label}ต้องอยู่ฝ่ายเดียวกับยานพาหนะ คือ ${ownerabbr}`;
      return res.status(400).json({ message, code: "INVALID_SIGNERS", errors: [message] });
    }

    await Inspector.create({
      inspection_id: inspectionId,
      order_approve: 1,
      signer_role: ROLE.SIGN,
      inspector_id: user.user_id,
      // จดไว้ว่าใครเป็นคนกรอก ใช้บอกในอีเมลแจ้งเตือน
      // เผื่อกรอกรหัสผิด คนที่ถูกใส่ชื่อมาจะรู้ว่าต้องทักใคร
      assigned_by: req.user.user_id,
      status: 0,
    });

    // แจ้งผู้ลงนามว่าถึงคิวแล้ว ต้องไม่ทำให้ขั้นตอนนี้พังถ้าส่งเมลไม่ออก
    const mail = await notifyAfterAssign(inspectionId);

    return res.status(201).json({
      message: "ระบุผู้ลงนามเรียบร้อย",
      signers: [{ order_approve: 1, usercode: user.usercode, name: user.name }],
      mail,
    });
  } catch (error) {
    console.error("assignSigners error:", error);
    return res.status(500).json({ message: "ระบุผู้ลงนามไม่สำเร็จ" });
  }
};

// ฝ่ายของผู้ลงนาม/ผู้อนุมัติที่แสดงในหน้าลงนามและใบรายงาน PDF
// ลงนามแล้วใช้สำเนา ณ ตอนลงนาม ฝ่ายเปลี่ยนตัวย่อหรือคนย้ายฝ่ายภายหลัง เอกสารเก่าจึงไม่เปลี่ยนตาม
// ยังไม่ลงนาม (รวมถึงถูกตีกลับให้ลงนามใหม่) หรือแถวเก่าที่ไม่มีสำเนา ใช้ฝ่ายปัจจุบัน
function signerOrg(row, signed) {
  if (signed && row.inspector_orgid) {
    return {
      orgid: row.inspector_orgid,
      orgname: row.inspector_org_name,
      orgabbr: row.inspector_org_abbr,
    };
  }
  const user = row.user;
  return {
    orgid: user ? user.orgid : null,
    orgname: user && user.organization ? user.organization.name : null,
    orgabbr: user && user.organization ? user.organization.abbr : null,
  };
}

// สำเนาข้อมูลผู้ลงนาม/ผู้อนุมัติ ณ ตอนนั้น ใช้เป็นหลักฐานแม้ข้อมูลผู้ใช้จะเปลี่ยนภายหลัง
async function personSnapshot(userId) {
  const person = await ChkUser.findByPk(userId, {
    include: [{ model: ChkOrganize, as: "organization", attributes: ["costctr", "name", "abbr"] }],
  });
  const org = person ? person.organization : null;
  return {
    inspector_name: person ? person.name : null,
    inspector_pos: person ? person.position : null,
    inspector_tel: person ? person.tel : null,
    inspector_orgid: person ? person.orgid : null,
    inspector_org_name: org ? org.name : null,
    inspector_org_abbr: org ? org.abbr : null,
  };
}

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/sign
// ผู้ลงนามลงนาม -> สถานะ 4 รอ superadmin อนุมัติ
exports.sign = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { plan } = ctx;

    if (plan.statusid === STATUS_DONE) {
      return res.status(400).json({ message: "ผลการตรวจนี้เสร็จสิ้นแล้ว", code: "ALREADY_DONE" });
    }
    if (plan.statusid === STATUS_RETURNED) {
      return res.status(400).json({ message: "รอบตรวจนี้ถูกตีกลับ รอผู้ตรวจส่งผลใหม่", code: "RETURNED" });
    }

    const parts = splitRoles(await Inspector.findAll({ where: { inspection_id: inspectionId } }));

    if (parts.isLegacy) {
      return res.status(400).json({ message: "งานนี้ใช้ขั้นตอนลงนามแบบเดิม", code: "LEGACY" });
    }
    if (!parts.signer) {
      return res.status(400).json({ message: "ยังไม่ได้ระบุผู้ลงนาม", code: "NO_SIGNERS" });
    }
    if (parts.signer.status === 1) {
      return res.status(400).json({ message: "ผู้ลงนามลงนามไปแล้ว", code: "ALREADY_SIGNED" });
    }
    if (parts.signer.inspector_id !== req.user.user_id) {
      return res.status(403).json({ message: "คุณไม่ใช่ผู้ลงนามของงานนี้", code: "NOT_SIGNER" });
    }
    if (plan.statusid !== STATUS_SAVED) {
      return res.status(400).json({ message: "ยังไม่ถึงขั้นลงนาม", code: "NOT_READY" });
    }

    const { result } = await scoreFromDb(ctx);
    const snapshot = await personSnapshot(req.user.user_id);

    await sequelize.transaction(async (t) => {
      // ลายเซ็น: เก็บสำเนาชื่อ/ตำแหน่ง/เบอร์ และคะแนน ณ ตอนลงนาม
      await parts.signer.update(
        { ...snapshot, score_at_sign: result.total, status: 1, approve_date: new Date() },
        { transaction: t },
      );
      await plan.update({ statusid: STATUS_SIGNED, update: new Date() }, { transaction: t });
    });

    // แจ้ง superadmin ทุกคนว่ามีงานรออนุมัติ ต้องไม่ทำให้การลงนามพังถ้าส่งเมลไม่ออก
    const mail = await notifyApprovalRequest(inspectionId);

    return res.json({
      message: "ลงนามเรียบร้อย ส่งต่อให้ กพน-ห. อนุมัติ",
      statusid: STATUS_SIGNED,
      score_at_sign: result.total,
      done: false,
      mail,
    });
  } catch (error) {
    console.error("sign error:", error);
    return res.status(500).json({ message: "ลงนามไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/approve
// body: { tor_manual_score }  (ไม่บังคับ ใช้กับรถที่ยังไม่ถึงเกณฑ์ ตรอ.)
// superadmin อนุมัติ ไม่มีลำดับ ครบ 2 คน = ปิดงาน
exports.approve = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    if (req.user.role !== "superadmin") {
      return res.status(403).json({ message: "เฉพาะผู้ดูแลระบบ (กพน-ห.) เท่านั้นที่อนุมัติได้" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { inspection, plan } = ctx;

    if (plan.statusid === STATUS_DONE) {
      return res.status(400).json({ message: "ผลการตรวจนี้อนุมัติครบและปิดงานแล้ว", code: "ALREADY_DONE" });
    }
    if (plan.statusid !== STATUS_SIGNED && plan.statusid !== STATUS_APPROVED_ONE) {
      return res.status(400).json({
        message: "ยังไม่ถึงขั้นอนุมัติ ต้องให้ผู้ลงนามลงนามก่อน",
        code: "NOT_READY",
      });
    }

    const rows = await Inspector.findAll({ where: { inspection_id: inspectionId } });
    const parts = splitRoles(rows);

    if (parts.isLegacy) {
      return res.status(400).json({ message: "งานนี้ใช้ขั้นตอนลงนามแบบเดิม อนุมัติไม่ได้", code: "LEGACY" });
    }
    if (!parts.signer || parts.signer.status !== 1) {
      return res.status(400).json({ message: "ยังไม่ถึงขั้นอนุมัติ ต้องให้ผู้ลงนามลงนามก่อน", code: "NOT_READY" });
    }

    const mine = rows.find((r) => r.inspector_id === req.user.user_id);
    if (mine && mine.signer_role === ROLE.SIGN) {
      return res.status(400).json({
        message: "คุณเป็นผู้ลงนามของงานนี้ จึงอนุมัติงานเดียวกันไม่ได้",
        code: "SIGNER_CANNOT_APPROVE",
      });
    }
    if (mine) {
      return res.status(400).json({
        message: "คุณอนุมัติงานนี้ไปแล้ว ต้องให้ผู้ดูแลระบบอีกคนอนุมัติ",
        code: "ALREADY_APPROVED",
      });
    }
    if (parts.approvals.length >= APPROVALS_REQUIRED) {
      return res.status(400).json({ message: "อนุมัติครบแล้ว", code: "ALL_APPROVED" });
    }

    const isFinal = parts.approvals.length === APPROVALS_REQUIRED - 1;

    // คะแนน ตรอ. ส่งมาพร้อมการอนุมัติได้ทุกครั้ง ค่าว่างแปลว่าไม่ได้กรอก (ไม่ใช่ล้างคะแนน)
    const rawTor = req.body ? req.body.tor_manual_score : undefined;
    const torProvided = rawTor !== undefined && rawTor !== null && String(rawTor).trim() !== "";
    const { result, tor } = await scoreFromDb(ctx, torProvided ? rawTor : undefined);
    const torSection = tor.torItem
      ? result.sections.find((s) => s.item_id === tor.torItem.item_id)
      : null;

    if (torProvided && torSection && torSection.pending_reason === "TOR_MANUAL_INVALID") {
      return res.status(400).json({
        message: `คะแนน ตรอ. ต้องอยู่ระหว่าง 0-${tor.torItem.total_score}`,
        code: "TOR_SCORE_INVALID",
      });
    }

    // อนุมัติคนสุดท้าย = ปิดงาน ต้องให้คะแนนครบก่อน
    if (isFinal && !result.complete) {
      if (torSection && torSection.pending_reason === "TOR_MANUAL_MISSING") {
        return res.status(400).json({
          message: `กรุณากรอกคะแนน ตรอ. (0-${tor.torItem.total_score}) ก่อนอนุมัติปิดงาน`,
          code: "TOR_SCORE_REQUIRED",
          tor_max: tor.torItem.total_score,
        });
      }

      return res.status(400).json({
        message: "ผลการตรวจยังไม่ครบ อนุมัติปิดงานไม่ได้",
        code: "INCOMPLETE",
        issues: result.issues,
        sections: result.sections.filter((s) => s.status !== "scored"),
      });
    }

    const snapshot = await personSnapshot(req.user.user_id);

    await sequelize.transaction(async (t) => {
      // กรอกคะแนน ตรอ. มาด้วย ให้บันทึกลงหมวดนั้นก่อน
      if (torProvided && tor.torItem) {
        const [detail] = await inspectiondetails.findOrCreate({
          where: { inspection_id: inspectionId, item_id: tor.torItem.item_id },
          defaults: { inspection_id: inspectionId, item_id: tor.torItem.item_id },
          transaction: t,
        });

        await detail.update(
          {
            score_received: torSection && torSection.score !== null ? torSection.score : null,
            score_source: "manual",
            scored_by: req.user.user_id,
          },
          { transaction: t },
        );
      }

      // หลักฐานการอนุมัติ เก็บแบบเดียวกับลายเซ็น ลำดับตามเวลาที่กด
      await Inspector.create(
        {
          inspection_id: inspectionId,
          order_approve: 2 + parts.approvals.length,
          signer_role: ROLE.APPROVE,
          inspector_id: req.user.user_id,
          ...snapshot,
          score_at_sign: result.total,
          status: 1,
          approve_date: new Date(),
        },
        { transaction: t },
      );

      // อนุมัติครบ = ปิดงาน เขียนสรุปผลและล็อก
      if (isFinal) {
        await inspection.update(
          {
            summary_score: result.total,
            summary_result: result.is_unfit ? "ไม่ควรใช้งานต่อ" : "คะแนนไม่ต่ำกว่าเกณฑ์",
            is_unfit: result.is_unfit ? 1 : 0,
            locked_at: new Date(),
          },
          { transaction: t },
        );
      }

      await plan.update(
        { statusid: isFinal ? STATUS_DONE : STATUS_APPROVED_ONE, update: new Date() },
        { transaction: t },
      );
    });

    // อนุมัติครบแล้วแจ้งผู้ลงนาม อนุมัติคนแรกไม่ต้องแจ้งใคร
    const mail = isFinal
      ? await notifyApproved(inspectionId)
      : { sent: 0, failed: 0, skipped: "ยังอนุมัติไม่ครบ" };

    return res.json({
      message: isFinal ? "อนุมัติครบ ปิดงานเรียบร้อย" : "อนุมัติเรียบร้อย รอผู้ดูแลระบบอีก 1 คน",
      statusid: isFinal ? STATUS_DONE : STATUS_APPROVED_ONE,
      approvals_done: parts.approvals.length + 1,
      score_at_sign: result.total,
      is_unfit: result.is_unfit,
      done: isFinal,
      mail,
    });
  } catch (error) {
    // superadmin 2 คนกดอนุมัติพร้อมกัน ฐานข้อมูลจะกันลำดับซ้ำไว้ให้ คนที่ช้ากว่าให้ลองใหม่
    if (error instanceof UniqueConstraintError) {
      return res.status(409).json({
        message: "มีผู้ดูแลระบบอีกคนเพิ่งอนุมัติงานนี้ กรุณาโหลดหน้าใหม่แล้วตรวจสอบอีกครั้ง",
        code: "CONCURRENT_APPROVAL",
      });
    }
    console.error("approve error:", error);
    return res.status(500).json({ message: "อนุมัติไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/return
// body: { reason }
// superadmin ตีกลับให้ผู้ตรวจแก้ไขใหม่ -> สถานะ 7
// ล้างการลงนาม และลบการอนุมัติทั้งหมด ผู้ลงนามคนเดิมต้องลงนามใหม่ และต้องอนุมัติใหม่ครบ 2 คน
exports.returnToInspector = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    if (req.user.role !== "superadmin") {
      return res.status(403).json({ message: "เฉพาะผู้ดูแลระบบเท่านั้นที่ตีกลับได้" });
    }

    const reason = String((req.body && req.body.reason) || "").trim();
    if (!reason) {
      return res.status(400).json({ message: "กรุณาระบุเหตุผลที่ตีกลับ", code: "REASON_REQUIRED" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { inspection, plan } = ctx;

    if (plan.statusid < STATUS_SAVED) {
      return res.status(400).json({ message: "ยังไม่ได้ส่งผลการตรวจ ตีกลับไม่ได้" });
    }

    if (plan.statusid === STATUS_DONE) {
      return res.status(400).json({ message: "ผลการตรวจนี้ปิดงานแล้ว ตีกลับไม่ได้" });
    }

    if (plan.statusid === STATUS_RETURNED) {
      return res.status(400).json({ message: "รอบตรวจนี้ถูกตีกลับอยู่แล้ว รอผู้ตรวจส่งผลใหม่" });
    }

    const rows = await Inspector.findAll({
      where: { inspection_id: inspectionId },
      order: [["order_approve", "ASC"]],
    });

    const roundNo = (inspection.return_count || 0) + 1;

    // ผู้ตรวจ = คนที่ส่งผล (ผู้รับรอง) ต้องเก็บไว้ก่อน เพราะคำรับรองจะถูกล้างด้านล่าง
    // ถ้าไม่มี (เช่นงานที่ไม่มีคำรับรอง) ใช้คนที่กรอกรหัสผู้ลงนามแทน
    const signerRow = rows.find((r) => r.signer_role === ROLE.SIGN);
    const inspectorUserId = inspection.certified_by || (signerRow ? signerRow.assigned_by : null);

    // เก็บสำเนาการลงนาม การอนุมัติ และคะแนนก่อนล้าง เผื่อตรวจสอบย้อนหลัง
    const snapshot = JSON.stringify({
      summary_score: inspection.summary_score,
      signers: rows.map((r) => ({
        order_approve: r.order_approve,
        signer_role: r.signer_role,
        inspector_id: r.inspector_id,
        inspector_name: r.inspector_name,
        status: r.status,
        approve_date: r.approve_date,
        score_at_sign: r.score_at_sign,
      })),
    });

    await sequelize.transaction(async (t) => {
      await ChkInspectionReturn.create(
        {
          inspection_id: inspectionId,
          round_no: roundNo,
          returned_by: req.user.user_id,
          returned_at: new Date(),
          reason,
          snapshot,
        },
        { transaction: t },
      );

      // ลบการอนุมัติทั้งหมด เพราะแถวผู้อนุมัติเกิดตอนกดอนุมัติ ไม่มีคนเดิมให้รอ
      // ส่วนผู้ลงนามคงคนเดิมไว้ แต่ล้างลายเซ็นให้ลงนามใหม่
      await Inspector.destroy({
        where: { inspection_id: inspectionId, signer_role: ROLE.APPROVE },
        transaction: t,
      });
      await Inspector.update(
        { status: 0, approve_date: null, score_at_sign: null },
        { where: { inspection_id: inspectionId }, transaction: t },
      );

      // ล้างคำรับรองด้วยเหตุผลเดียวกับที่ล้างลายเซ็น
      // ผู้ตรวจรับรองข้อมูลชุดเก่า พอต้องแก้ข้อมูล คำรับรองเดิมก็ใช้ไม่ได้
      // ถ้าปล่อยค้างไว้จะกลายเป็นหลักฐานเท็จที่ระบบสร้างขึ้นเอง
      // ผู้ตรวจต้องติ๊กรับรองใหม่ตอนส่งผลรอบถัดไป
      await inspection.update(
        {
          return_count: roundNo,
          locked_at: null,
          certified_at: null,
          certified_by: null,
          certified_name: null,
          certified_text: null,
        },
        { transaction: t },
      );
      await plan.update({ statusid: STATUS_RETURNED, update: new Date() }, { transaction: t });
    });

    // แจ้งผู้ตรวจและผู้ลงนาม ถ้าเป็นคนเดียวกันส่งฉบับเดียว
    const mail = await notifyReturned(inspectionId, {
      reason,
      roundNo,
      returnedBy: { name: req.user.name, usercode: req.user.usercode },
      inspectorUserId,
    });

    return res.json({
      message: "ตีกลับให้ผู้ตรวจแก้ไขเรียบร้อย",
      round_no: roundNo,
      statusid: STATUS_RETURNED,
      mail,
    });
  } catch (error) {
    console.error("returnToInspector error:", error);
    return res.status(500).json({ message: "ตีกลับไม่สำเร็จ" });
  }
};
