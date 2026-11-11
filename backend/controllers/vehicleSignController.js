// ลงนามผลการตรวจสภาพยานพาหนะ 3 ขั้น (สคีมาใหม่)
//
// ลำดับผู้ลงนาม (chk_inspectors.order_approve)
//   1 = ผู้ตรวจเอง (มาจากฝ่ายไหนก็ได้ บางฝ่ายไม่มีช่างต้องยืมช่างฝ่ายอื่น)
//   2 = คนที่อยู่ "ฝ่ายเดียวกับรถ" คือตัวแทนเจ้าของรถเป็นผู้รับรองผล
//   3 = superadmin (หน่วยงาน กพน.-ห. เจ้าของระบบ)
//
// สถานะแผนเมื่อลงนามสำเร็จ: 1 -> 4, 2 -> 5, 3 -> 6 (เสร็จสิ้น)
// คนที่ 3 ตีกลับให้ผู้ตรวจแก้ได้ -> สถานะ 7 และล้างลายเซ็นทั้งหมด

const sequelize = require("../config/database");
const { Op } = require("sequelize");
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
const { loadTemplate } = require("../services/templateService");
const { scoreInspection } = require("../services/scoring");
const {
  notifyAfterAssign,
  notifyNextSigner,
  notifyReturned,
} = require("../services/signerNotify");
const { checkAccess } = require("../services/accessYear");

const STATUS_SAVED = 3; // บันทึกผล (พร้อมให้ลงนาม)
const STATUS_DONE = 6; // เสร็จสิ้น
const STATUS_RETURNED = 7; // ส่งกลับแก้ไข

// สถานะแผนหลังลงนามของแต่ละลำดับ
const STATUS_AFTER_SIGN = { 1: 4, 2: 5, 3: STATUS_DONE };

// ───────────────────────────────────────────────────────────
// ตัวช่วย: โหลดรอบตรวจ + แผน + รถ + แบบตรวจ + คะแนนปัจจุบัน
async function loadContext(inspectionId) {
  const inspection = await ChkInspection.findByPk(inspectionId);
  if (!inspection) return { error: { code: 404, message: "ไม่พบรอบการตรวจนี้" } };

  const plan = await ChkCheckupplan.findByPk(inspection.plan_id);
  if (!plan) return { error: { code: 404, message: "ไม่พบแผนการตรวจของรอบนี้" } };

  const vehicle = await ChkVehicle.findByPk(plan.vehicle_id);
  if (!vehicle) return { error: { code: 404, message: "ไม่พบยานพาหนะของรอบนี้" } };

  const template = await loadTemplate(vehicle.form_id);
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
  if (!user) return { error: `ไม่พบรหัสพนักงาน ${code} (${label})` };

  if (!user.is_active) return { error: `บัญชี ${code} ถูกระงับการใช้งาน (${label})` };

  const access = await checkAccess(user);
  if (!access.allowed) {
    return { error: `${code} ไม่มีสิทธิ์ใช้งานระบบในปี ${access.year} (${label})` };
  }

  return { user };
}

// ───────────────────────────────────────────────────────────
// GET /vehicle-inspection/:inspection_id/signers
// สถานะการลงนามทั้ง 3 คน + ธงว่าผลถูกแก้หลังลายเซ็นไหนบ้าง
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
          attributes: ["usercode", "name", "position", "tel", "orgid", "role"],
          // abbr ไว้ให้ใบรายงาน PDF ใช้ ช่อง "หน่วยงาน" ในตารางลงนามแคบ ชื่อเต็มไม่พอ
          include: [
            { model: ChkOrganize, as: "organization", attributes: ["costctr", "name", "abbr"] },
          ],
        },
      ],
      order: [["order_approve", "ASC"]],
    });

    const currentScore = result.total;

    const signers = rows.map((row) => {
      const signed = row.status === 1;
      // ผลถูกแก้หลังคนนี้ลงนามหรือยัง (เทียบคะแนนที่จดไว้ตอนเซ็นกับคะแนนตอนนี้)
      //
      // ดูเฉพาะตอนที่ยังไม่ปิดงาน เพราะธงนี้มีไว้ให้ผู้ลงนามคนที่ 3 เห็นก่อนตัดสินใจ
      // หลังปิดงานแล้วคะแนนของคนที่ 1-2 จะต่างจากคะแนนสุดท้ายเป็นปกติอยู่แล้ว
      // เนื่องจากคนที่ 3 เป็นผู้เติมคะแนน ตรอ. เข้าไปตอนลงนาม ไม่ใช่การแก้ผลตรวจ
      const changedAfterSign =
        signed &&
        plan.statusid !== STATUS_DONE &&
        row.score_at_sign !== null &&
        Number(row.score_at_sign) !== Number(currentScore);

      // คนที่ลงนามแล้วใช้สำเนา ณ ตอนลงนาม ส่วนคนที่ยังไม่ลงนามดึงข้อมูลปัจจุบัน
      return {
        order_approve: row.order_approve,
        usercode: row.user ? row.user.usercode : null,
        name: row.inspector_name || (row.user ? row.user.name : null),
        position: row.inspector_pos || (row.user ? row.user.position : null),
        tel: row.inspector_tel || (row.user ? row.user.tel : null),
        orgid: row.user ? row.user.orgid : null,
        orgname: row.user && row.user.organization ? row.user.organization.name : null,
        orgabbr: row.user && row.user.organization ? row.user.organization.abbr : null,
        signed,
        approve_date: row.approve_date,
        score_at_sign: row.score_at_sign === null ? null : Number(row.score_at_sign),
        changed_after_sign: changedAfterSign,
      };
    });

    const nextOrder = signers.find((s) => !s.signed);
    const returns = await ChkInspectionReturn.findAll({
      where: { inspection_id: inspectionId },
      include: [{ model: ChkUser, as: "returnedBy", attributes: ["usercode", "name"] }],
      order: [["returned_at", "DESC"]],
    });

    return res.json({
      inspection_id: inspectionId,
      statusid: plan.statusid,
      // กรอกรายชื่อผู้ลงนามได้เมื่อส่งผลแล้ว และยังไม่เคยกรอก
      can_assign: plan.statusid >= STATUS_SAVED && signers.length === 0,
      signers,
      next_order: nextOrder ? nextOrder.order_approve : null,
      // ใครที่กำลังเปิดดูอยู่ ถึงคิวเซ็นหรือยัง
      my_turn:
        !!nextOrder &&
        signers.some(
          (s) => s.order_approve === nextOrder.order_approve && s.usercode === req.user.usercode,
        ),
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
// รายการงานที่ "เรา" ถูกระบุให้เป็นผู้ลงนาม แบ่งเป็น 3 กลุ่ม
//   my_turn   = ถึงคิวเราแล้ว
//   waiting   = เป็นผู้ลงนามแต่คิวยังไม่ถึง (หรือถูกตีกลับ รอผู้ตรวจส่งใหม่)
//   signed    = เราลงนามไปแล้ว
exports.pendingSignatures = async (req, res) => {
  try {
    const myRows = await Inspector.findAll({
      where: { inspector_id: req.user.user_id },
      attributes: ["inspection_id", "order_approve", "status", "approve_date"],
      raw: true,
    });

    if (myRows.length === 0) {
      return res.json({ items: [], counts: { my_turn: 0, waiting: 0, signed: 0 } });
    }

    const inspectionIds = myRows.map((r) => r.inspection_id);

    // ลายเซ็นทุกคนของรอบตรวจเหล่านี้ ใช้ดูว่าคิวเดินไปถึงไหนแล้ว
    const allRows = await Inspector.findAll({
      where: { inspection_id: { [Op.in]: inspectionIds } },
      attributes: ["inspection_id", "order_approve", "status"],
      raw: true,
    });

    const signedBefore = {};
    for (const row of allRows) {
      if (!signedBefore[row.inspection_id]) signedBefore[row.inspection_id] = {};
      signedBefore[row.inspection_id][row.order_approve] = row.status === 1;
    }

    const inspections = await ChkInspection.findAll({
      where: { inspection_id: { [Op.in]: inspectionIds } },
      attributes: ["inspection_id", "plan_id", "inspection_date", "summary_score", "is_unfit"],
      raw: true,
    });

    const planIds = inspections.map((i) => i.plan_id);
    const plans = await ChkCheckupplan.findAll({
      where: { id: { [Op.in]: planIds } },
      attributes: ["id", "year", "orgid", "vehicle_id", "statusid"],
      include: [
        { model: ChkStatus, as: "status", attributes: ["status"] },
        { model: ChkOrganize, as: "organization", attributes: ["costctr", "name", "abbr"] },
        {
          model: ChkVehicle,
          as: "detail",
          attributes: ["plate_no", "plate_province", "brand", "model"],
        },
      ],
    });

    const planById = {};
    plans.forEach((p) => {
      planById[p.id] = p;
    });

    const inspectionById = {};
    inspections.forEach((i) => {
      inspectionById[i.inspection_id] = i;
    });

    const items = [];

    for (const mine of myRows) {
      const inspection = inspectionById[mine.inspection_id];
      if (!inspection) continue;

      const plan = planById[inspection.plan_id];
      if (!plan) continue;

      const signedMap = signedBefore[mine.inspection_id] || {};
      const iSigned = mine.status === 1;

      // ถึงคิวเราเมื่อ คนก่อนหน้าเซ็นครบ + เรายังไม่เซ็น + งานยังเดินอยู่
      const everyoneBeforeSigned = Array.from(
        { length: mine.order_approve - 1 },
        (_, k) => signedMap[k + 1] === true,
      ).every(Boolean);

      const workable = plan.statusid !== STATUS_DONE && plan.statusid !== STATUS_RETURNED;
      const isMyTurn = !iSigned && everyoneBeforeSigned && workable;

      items.push({
        inspection_id: mine.inspection_id,
        plan_id: plan.id,
        year: plan.year,
        statusid: plan.statusid,
        status_name: plan.status ? plan.status.status : null,
        organization: plan.organization,
        vehicle: plan.detail,
        inspection_date: inspection.inspection_date
          ? String(inspection.inspection_date).slice(0, 10)
          : null,
        summary_score: inspection.summary_score === null ? null : Number(inspection.summary_score),
        is_unfit: inspection.is_unfit,
        my_order: mine.order_approve,
        my_signed: iSigned,
        my_approve_date: mine.approve_date,
        is_my_turn: isMyTurn,
        bucket: iSigned ? "signed" : isMyTurn ? "my_turn" : "waiting",
      });
    }

    items.sort((a, b) => {
      if (a.is_my_turn !== b.is_my_turn) return a.is_my_turn ? -1 : 1;
      return String(b.inspection_date || "").localeCompare(String(a.inspection_date || ""));
    });

    return res.json({
      items,
      counts: {
        my_turn: items.filter((i) => i.bucket === "my_turn").length,
        waiting: items.filter((i) => i.bucket === "waiting").length,
        signed: items.filter((i) => i.bucket === "signed").length,
      },
    });
  } catch (error) {
    console.error("pendingSignatures error:", error);
    return res.status(500).json({ message: "โหลดรายการที่ต้องลงนามไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/signers
// body: { signer1_usercode, signer2_usercode, signer3_usercode }
// ผู้ตรวจกรอกรหัสพนักงานผู้ลงนามทั้ง 3 คนตั้งแต่ต้น
exports.assignSigners = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { plan, vehicle } = ctx;

    if (plan.statusid < STATUS_SAVED) {
      return res.status(400).json({
        message: "ต้องส่งผลการตรวจก่อน จึงจะระบุผู้ลงนามได้",
        code: "NOT_SAVED_YET",
      });
    }

    const existing = await Inspector.count({ where: { inspection_id: inspectionId } });
    if (existing > 0) {
      return res.status(409).json({
        message: "รอบตรวจนี้ระบุผู้ลงนามไว้แล้ว",
        code: "ALREADY_ASSIGNED",
      });
    }

    const body = req.body || {};
    const labels = ["ผู้ลงนามคนที่ 1 (ผู้ตรวจ)", "ผู้ลงนามคนที่ 2", "ผู้ลงนามคนที่ 3"];
    const codes = [body.signer1_usercode, body.signer2_usercode, body.signer3_usercode];
    const errors = [];
    const users = [];

    for (let i = 0; i < 3; i += 1) {
      const resolved = await resolveSigner(codes[i], labels[i]);
      if (resolved.error) {
        errors.push(resolved.error);
        users.push(null);
      } else {
        users.push(resolved.user);
      }
    }

    // คนที่ 1 ต้องเป็นผู้ตรวจที่กำลังกรอกเอง
    if (users[0] && users[0].user_id !== req.user.user_id) {
      errors.push("ผู้ลงนามคนที่ 1 ต้องเป็นผู้ตรวจที่กำลังบันทึกผลอยู่");
    }

    // คนที่ 2 ต้องอยู่ฝ่ายเดียวกับ "รถ" ไม่ใช่ฝ่ายเดียวกับผู้ตรวจ
    // เพราะผู้ตรวจอาจเป็นช่างที่ยืมมาจากฝ่ายอื่น แต่คนรับรองผลต้องเป็นคนของเจ้าของรถ
    if (users[1] && users[1].orgid !== vehicle.orgid) {
      const owner = await ChkOrganize.findByPk(vehicle.orgid);
      const ownerName = owner ? owner.name : vehicle.orgid;
      errors.push(`ผู้ลงนามคนที่ 2 ต้องอยู่ฝ่ายเดียวกับรถ คือ ${ownerName}`);
    }

    // คนที่ 3 ต้องเป็น superadmin
    if (users[2] && users[2].role !== "superadmin") {
      errors.push("ผู้ลงนามคนที่ 3 ต้องเป็นผู้ดูแลระบบ (หน่วยงาน กพน.-ห.)");
    }

    // ห้ามคนเดียวกันลงนามซ้ำช่อง
    const ids = users.filter(Boolean).map((u) => u.user_id);
    if (new Set(ids).size !== ids.length) {
      errors.push("ผู้ลงนามทั้ง 3 คนต้องเป็นคนละคนกัน");
    }

    if (errors.length) {
      return res.status(400).json({ message: errors[0], code: "INVALID_SIGNERS", errors });
    }

    await sequelize.transaction(async (t) => {
      for (let i = 0; i < 3; i += 1) {
        await Inspector.create(
          {
            inspection_id: inspectionId,
            order_approve: i + 1,
            inspector_id: users[i].user_id,
            // จดไว้ว่าใครเป็นคนกรอกรายชื่อชุดนี้ ใช้บอกในอีเมลแจ้งเตือน
            // เผื่อกรอกรหัสผิด คนที่ถูกใส่ชื่อมาจะรู้ว่าต้องทักใคร
            assigned_by: req.user.user_id,
            status: 0,
          },
          { transaction: t },
        );
      }
    });

    // แจ้งเมลหลังบันทึกสำเร็จแล้วเท่านั้น และต้องไม่ทำให้ขั้นตอนนี้พัง
    // คนที่ 1 ได้ "ถึงคิวคุณ" ส่วนคนที่ 2-3 ได้ "คุณมีชื่อเป็นผู้ลงนาม"
    const mail = await notifyAfterAssign(inspectionId);

    return res.status(201).json({
      message: "ระบุผู้ลงนามเรียบร้อย",
      signers: users.map((u, i) => ({
        order_approve: i + 1,
        usercode: u.usercode,
        name: u.name,
      })),
      mail,
    });
  } catch (error) {
    console.error("assignSigners error:", error);
    return res.status(500).json({ message: "ระบุผู้ลงนามไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/sign
// body: { tor_manual_score }  (เฉพาะคนที่ 3 และเฉพาะเมื่อหมวด ตรอ. ยังว่าง)
exports.sign = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    const ctx = await loadContext(inspectionId);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const { inspection, plan } = ctx;

    // เทียบเท่ากับ 6 เป๊ะ เพราะสถานะ 7 (ส่งกลับแก้ไข) เลขมากกว่า 6 แต่ยังไม่จบงาน
    if (plan.statusid === STATUS_DONE) {
      return res.status(400).json({ message: "ผลการตรวจนี้เสร็จสิ้นแล้ว", code: "ALREADY_DONE" });
    }

    const rows = await Inspector.findAll({
      where: { inspection_id: inspectionId },
      order: [["order_approve", "ASC"]],
    });

    if (rows.length === 0) {
      return res.status(400).json({ message: "ยังไม่ได้ระบุผู้ลงนาม", code: "NO_SIGNERS" });
    }

    // ต้องลงนามตามลำดับ 1 -> 2 -> 3
    const pending = rows.find((r) => r.status !== 1);
    if (!pending) {
      return res.status(400).json({ message: "ลงนามครบทุกคนแล้ว", code: "ALL_SIGNED" });
    }

    if (pending.inspector_id !== req.user.user_id) {
      return res.status(403).json({
        message: `ยังไม่ถึงคิวของคุณ ขณะนี้รอผู้ลงนามคนที่ ${pending.order_approve}`,
        code: "NOT_YOUR_TURN",
      });
    }

    const isLastSigner = pending.order_approve === 3;

    // คะแนนปัจจุบัน (คนที่ 3 อาจส่งคะแนน ตรอ. มาพร้อมกับการลงนาม)
    let torManualInput;
    if (isLastSigner && req.body && req.body.tor_manual_score !== undefined) {
      torManualInput =
        req.body.tor_manual_score === "" || req.body.tor_manual_score === null
          ? null
          : req.body.tor_manual_score;
    }

    const { result, tor } = await scoreFromDb(ctx, torManualInput);

    // คนที่ 3 ปิดงาน ต้องให้คะแนนครบก่อน
    if (isLastSigner && !result.complete) {
      const torSection = tor.torItem
        ? result.sections.find((s) => s.item_id === tor.torItem.item_id)
        : null;

      if (torSection && torSection.pending_reason === "TOR_MANUAL_MISSING") {
        return res.status(400).json({
          message: `กรุณากรอกคะแนน ตรอ. (0-${tor.torItem.total_score}) ก่อนลงนามปิดงาน`,
          code: "TOR_SCORE_REQUIRED",
          tor_max: tor.torItem.total_score,
        });
      }

      return res.status(400).json({
        message: "ผลการตรวจยังไม่ครบ ลงนามปิดงานไม่ได้",
        code: "INCOMPLETE",
        issues: result.issues,
        sections: result.sections.filter((s) => s.status !== "scored"),
      });
    }

    const signer = await ChkUser.findByPk(req.user.user_id);

    await sequelize.transaction(async (t) => {
      // คนที่ 3 กรอกคะแนน ตรอ. มาด้วย ให้บันทึกลงหมวดนั้นก่อน
      if (isLastSigner && torManualInput !== undefined && tor.torItem) {
        const torSection = result.sections.find((s) => s.item_id === tor.torItem.item_id);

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

      // ลายเซ็น: เก็บสำเนาชื่อ/ตำแหน่ง/เบอร์ และคะแนน ณ ตอนลงนาม
      await pending.update(
        {
          inspector_name: signer.name,
          inspector_pos: signer.position,
          inspector_tel: signer.tel,
          score_at_sign: result.total,
          status: 1,
          approve_date: new Date(),
        },
        { transaction: t },
      );

      // คนสุดท้ายลงนาม = ปิดงาน เขียนสรุปผลและล็อก
      if (isLastSigner) {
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
        { statusid: STATUS_AFTER_SIGN[pending.order_approve], update: new Date() },
        { transaction: t },
      );
    });

    // คนที่ 3 ลงนามแล้วถือว่าปิดงาน ไม่มีคนถัดไปให้แจ้ง
    const mail = isLastSigner
      ? { sent: 0, failed: 0, skipped: "ปิดงานแล้ว ไม่มีผู้ลงนามคนถัดไป" }
      : await notifyNextSigner(inspectionId);

    return res.json({
      message: isLastSigner ? "ลงนามปิดงานเรียบร้อย" : "ลงนามเรียบร้อย",
      order_approve: pending.order_approve,
      statusid: plan.statusid,
      score_at_sign: result.total,
      is_unfit: result.is_unfit,
      done: isLastSigner,
      mail,
    });
  } catch (error) {
    console.error("sign error:", error);
    return res.status(500).json({ message: "ลงนามไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/return
// body: { reason }
// superadmin ตีกลับให้ผู้ตรวจแก้ไขใหม่ -> สถานะ 7 และล้างลายเซ็นทั้งหมด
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

    // เก็บสำเนาลายเซ็นและคะแนนก่อนล้าง เผื่อตรวจสอบย้อนหลัง
    const snapshot = JSON.stringify({
      summary_score: inspection.summary_score,
      signers: rows.map((r) => ({
        order_approve: r.order_approve,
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

      // ล้างลายเซ็นทุกคน (คนเดิมยังอยู่ ต้องเซ็นใหม่ทั้งหมด)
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

    // ต้องเก็บรายชื่อคนที่ลงนามไปแล้วไว้ก่อน เพราะ transaction ข้างบนล้างลายเซ็นไปหมดแล้ว
    // ถ้าไปอ่านทีหลังจะแยกไม่ออกว่าใครเคยเซ็นบ้าง
    const alreadySigned = rows.filter((r) => r.status === 1).map((r) => r.order_approve);

    const mail = await notifyReturned(inspectionId, {
      reason,
      roundNo,
      returnedBy: { name: req.user.name, usercode: req.user.usercode },
      alreadySigned,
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
