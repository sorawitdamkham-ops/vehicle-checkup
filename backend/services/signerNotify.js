// แจ้งเตือนการลงนามและการอนุมัติทางอีเมล (ขั้นตอนใหม่ migration 021)
//
// รวบรวมข้อมูลที่เมลต้องใช้ แล้วตัดสินว่าจะส่งถึงใครบ้าง
//
//   เหตุการณ์                        ส่งถึง                                ฟังก์ชัน
//   ระบุผู้ลงนามแล้ว                ผู้ลงนาม                              notifyAfterAssign()
//   ส่งผลใหม่หลังถูกตีกลับ          ผู้ลงนาม                              notifyNextSigner({ isReturned })
//   ผู้ลงนามลงนามแล้ว               superadmin ทุกคน (ยกเว้นผู้ลงนามเอง)   notifyApprovalRequest()
//   อนุมัติครบ ปิดงาน               ผู้ลงนามเท่านั้น                       notifyApproved()
//   ตีกลับ                          ผู้ตรวจ + ผู้ลงนาม (คนเดียวกันส่งฉบับเดียว)  notifyReturned()
//
// กฎเหล็กเหมือน mailer.js: ฟังก์ชันในไฟล์นี้ห้าม throw ออกไป
// งานหลัก (ลงนาม/อนุมัติ/ส่งผลตรวจ) ต้องสำเร็จแม้เมลจะส่งไม่ออก
const { sequelize } = require("../models");
const { frontendBaseUrl } = require("../config/env");
const { sendMany } = require("./mailer");
const { ownerOf } = require("./unitLabel");
const {
  signerTurn,
  approvalRequest,
  inspectionApproved,
  inspectionReturned,
} = require("./mailTemplates");

const APPROVALS_REQUIRED = 2;

const baseUrl = () => String(frontendBaseUrl).replace(/\/+$/, "");

const signLink = (inspectionId) => `${baseUrl()}/sign-detail?inspectionid=${inspectionId}`;
// ผู้ตรวจต้องไปหน้าให้คะแนนเพื่อแก้ผล ไม่ใช่หน้าลงนาม
const scoringLink = (inspectionId) => `${baseUrl()}/vehicle-scoring?inspectionid=${inspectionId}`;

const SKIP = (reason) => ({ sent: 0, failed: 0, skipped: reason });

async function findUser(userId) {
  if (!userId) return null;
  const [rows] = await sequelize.query(
    "SELECT user_id, usercode, name, email FROM chk_users WHERE user_id = :id",
    { replacements: { id: userId } },
  );
  return rows[0] || null;
}

/**
 * ดึงข้อมูลที่เมลต้องใช้ทั้งหมด
 * คืน null ถ้าหาไม่เจอ (ไม่โยน error)
 */
async function loadContext(inspectionId) {
  const [head] = await sequelize.query(
    `SELECT i.inspection_id, i.inspection_date, i.return_count,
            i.summary_score, i.is_unfit,
            i.plate_snapshot, i.plate_province_snapshot, i.asset_no_snapshot,
            i.org_abbr_snapshot, i.org_name_snapshot, i.unit_abbr_snapshot, i.division_snapshot, i.section_snapshot,
            v.asset_no, v.plate_no, v.plate_province, v.brand, v.orgid,
            o.name AS org_name, o.abbr AS org_abbr, ou.name AS unit_name, ou.abbr AS unit_abbr,
            f.unfit_threshold
     FROM chk_inspections i
     JOIN chk_checkupplan p ON p.id = i.plan_id
     JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
     LEFT JOIN chk_organize o ON o.costctr = v.orgid
     LEFT JOIN chk_orgunit ou ON ou.unit_id = v.unit_id
     LEFT JOIN chk_forms f ON f.id = v.form_id
     WHERE i.inspection_id = :id`,
    { replacements: { id: inspectionId } },
  );
  if (!head.length) return null;
  const row = head[0];

  // ทะเบียน จังหวัด หมายเลข กฟผ. และหน่วยงานเจ้าของ ใช้กฎเดียวกับใบรายงาน PDF (2026-12-15)
  //   ส่งผลแล้วใช้ค่าที่จดไว้ตอนส่งผล ยังไม่มีค่าที่จดไว้ใช้ข้อมูลปัจจุบันของรถ
  //   (frontend/src/utils/pdfGenerator.js vehicleIdentity และ services/unitLabel.js ownerOf)
  // อีเมลทุกฉบับส่งหลังส่งผลแล้ว ปกติจึงได้ค่าที่จดไว้ ถ้ารถย้ายสังกัดหรือเปลี่ยนทะเบียนภายหลัง อีเมลยังตรงกับ PDF
  const pick = (snapshot, live) => (snapshot !== null && snapshot !== undefined && snapshot !== "" ? snapshot : live);
  const owner = ownerOf(
    {
      orgid: row.orgid,
      organization: row.org_name || row.org_abbr ? { name: row.org_name, abbr: row.org_abbr } : null,
      unit: row.unit_name || row.unit_abbr ? { name: row.unit_name, abbr: row.unit_abbr } : null,
    },
    row,
  );

  const [signers] = await sequelize.query(
    `SELECT s.order_approve, s.signer_role, s.status, s.assigned_by,
            COALESCE(s.inspector_name, u.name) AS name,
            u.email, u.user_id
     FROM chk_inspectors s
     LEFT JOIN chk_users u ON u.user_id = s.inspector_id
     WHERE s.inspection_id = :id
     ORDER BY s.order_approve`,
    { replacements: { id: inspectionId } },
  );

  // คนกรอกรหัสผู้ลงนาม เก็บไว้ที่แถวผู้ลงนาม ใช้บอกในเมลว่าใครเป็นคนระบุชื่อ
  const assignedById = signers.map((s) => s.assigned_by).find((x) => x);
  const who = await findUser(assignedById);

  return {
    inspection: {
      inspection_id: row.inspection_id,
      inspection_date: row.inspection_date,
      return_count: row.return_count,
    },
    vehicle: {
      asset_no: pick(row.asset_no_snapshot, row.asset_no),
      plate_no: pick(row.plate_snapshot, row.plate_no),
      plate_province: pick(row.plate_province_snapshot, row.plate_province),
      brand: row.brand,
      // ตัวย่อแบบเดียวกับใบ PDF: หน่วยงานจริงชั้นลึกสุด (แผนก > กอง > ฝ่าย) และฝ่ายที่สังกัด
      unitLabel: owner.unit,
      orgLabel: owner.org,
    },
    result: {
      total: row.summary_score === null ? null : Number(row.summary_score),
      total_max: 100,
      is_unfit: row.is_unfit === null ? null : Boolean(row.is_unfit),
      threshold: row.unfit_threshold === null ? null : Number(row.unfit_threshold),
    },
    signers: signers.map((s) => ({
      order_approve: s.order_approve,
      role: s.signer_role,
      user_id: s.user_id,
      name: s.name,
      email: s.email,
      signed: s.status === 1,
    })),
    legacy: signers.some((s) => s.signer_role === "legacy"),
    approvalsDone: signers.filter((s) => s.signer_role === "approve").length,
    approvalsRequired: APPROVALS_REQUIRED,
    assignedBy: who ? { usercode: who.usercode, name: who.name } : null,
    link: signLink(inspectionId),
  };
}

const signerOf = (ctx) => ctx.signers.find((s) => s.role === "sign") || null;

// ส่งให้ผู้ลงนามว่าถึงคิวลงนามแล้ว ใช้ทั้งตอนระบุชื่อและตอนส่งผลใหม่หลังถูกตีกลับ
async function sendSignerTurn(inspectionId, isReturned, label) {
  try {
    const ctx = await loadContext(inspectionId);
    if (!ctx) return SKIP("ไม่พบข้อมูลรอบตรวจ");

    const signer = signerOf(ctx);
    if (!signer) return SKIP("ยังไม่ได้ระบุผู้ลงนาม");
    if (signer.signed) return SKIP("ผู้ลงนามลงนามแล้ว");
    if (!signer.email) {
      console.warn(`[signerNotify] รอบตรวจ ${inspectionId}: ผู้ลงนามไม่มีอีเมลในระบบ`);
      return SKIP("ผู้ลงนามไม่มีอีเมล");
    }

    const body = signerTurn({ ...ctx, recipient: signer, isReturned });
    return await sendMany([{ to: signer.email, ...body }]);
  } catch (error) {
    console.error(`[signerNotify] ${label} ล้มเหลว:`, error.message);
    return { sent: 0, failed: 0, error: error.message };
  }
}

/** แจ้งผู้ลงนามทันทีหลังถูกระบุชื่อ */
function notifyAfterAssign(inspectionId) {
  return sendSignerTurn(inspectionId, false, "notifyAfterAssign");
}

/**
 * แจ้งผู้ลงนามว่าถึงคิวอีกครั้ง หลังผู้ตรวจส่งผลใหม่
 * (ชื่อเดิมคงไว้เพราะ vehicleInspectionController เรียกใช้อยู่)
 */
function notifyNextSigner(inspectionId, { isReturned = false } = {}) {
  return sendSignerTurn(inspectionId, isReturned, "notifyNextSigner");
}

/**
 * แจ้ง superadmin ทุกคนว่ามีงานรออนุมัติ หลังผู้ลงนามลงนาม
 * ไม่ส่งให้ผู้ลงนามเอง แม้จะเป็น superadmin เพราะอนุมัติงานตัวเองไม่ได้อยู่แล้ว
 */
async function notifyApprovalRequest(inspectionId) {
  try {
    const ctx = await loadContext(inspectionId);
    if (!ctx) return SKIP("ไม่พบข้อมูลรอบตรวจ");

    const signer = signerOf(ctx);
    const [admins] = await sequelize.query(
      "SELECT user_id, name, email FROM chk_users WHERE role = 'superadmin' AND is_active = 1",
    );

    const recipients = admins.filter((a) => !signer || a.user_id !== signer.user_id);
    const noEmail = recipients.filter((a) => !a.email).map((a) => a.user_id);
    if (noEmail.length) {
      console.warn(`[signerNotify] รอบตรวจ ${inspectionId}: superadmin ${noEmail.join(", ")} ไม่มีอีเมลในระบบ`);
    }

    const mails = recipients
      .filter((a) => a.email)
      .map((a) => ({ to: a.email, ...approvalRequest({ ...ctx, recipient: a }) }));
    if (!mails.length) return SKIP("ไม่มี superadmin ที่มีอีเมล");

    return await sendMany(mails);
  } catch (error) {
    console.error("[signerNotify] notifyApprovalRequest ล้มเหลว:", error.message);
    return { sent: 0, failed: 0, error: error.message };
  }
}

/** แจ้งผู้ลงนามว่างานผ่านการอนุมัติจาก กพน-ห. ครบแล้ว (ส่งเฉพาะผู้ลงนาม) */
async function notifyApproved(inspectionId) {
  try {
    const ctx = await loadContext(inspectionId);
    if (!ctx) return SKIP("ไม่พบข้อมูลรอบตรวจ");

    const signer = signerOf(ctx);
    if (!signer) return SKIP("ไม่พบผู้ลงนาม");
    if (!signer.email) {
      console.warn(`[signerNotify] รอบตรวจ ${inspectionId}: ผู้ลงนามไม่มีอีเมลในระบบ`);
      return SKIP("ผู้ลงนามไม่มีอีเมล");
    }

    const body = inspectionApproved({ ...ctx, recipient: signer });
    return await sendMany([{ to: signer.email, ...body }]);
  } catch (error) {
    console.error("[signerNotify] notifyApproved ล้มเหลว:", error.message);
    return { sent: 0, failed: 0, error: error.message };
  }
}

/**
 * แจ้งเตือนเมื่อ superadmin ส่งผลตรวจกลับให้แก้ไข
 *
 *   ผู้ตรวจ   -> ต้องลงมือแก้ มีลิงก์เข้าหน้าให้คะแนน
 *   ผู้ลงนาม -> แจ้งว่าการลงนามถูกล้าง ยังไม่ต้องทำอะไร
 * ถ้าเป็นคนเดียวกัน ส่งแบบผู้ตรวจฉบับเดียว
 *
 * ต้องเรียกหลังตีกลับ โดยส่ง inspectorUserId ที่เก็บไว้ก่อนล้างข้อมูลมาด้วย
 * เพราะคำรับรอง (ซึ่งบอกว่าใครส่งผล) ถูกล้างไปพร้อมการตีกลับแล้ว
 */
async function notifyReturned(inspectionId, { reason, roundNo, returnedBy, inspectorUserId }) {
  try {
    const ctx = await loadContext(inspectionId);
    if (!ctx) return SKIP("ไม่พบข้อมูลรอบตรวจ");

    const recipients = new Map();
    const inspector = await findUser(inspectorUserId);
    if (inspector) recipients.set(inspector.user_id, { person: inspector, isInspector: true });

    const signer = signerOf(ctx);
    if (signer && signer.user_id && !recipients.has(signer.user_id)) {
      recipients.set(signer.user_id, {
        person: { user_id: signer.user_id, name: signer.name, email: signer.email },
        isInspector: false,
      });
    }

    const mails = [];
    recipients.forEach(({ person, isInspector }) => {
      if (!person.email) {
        console.warn(`[signerNotify] รอบตรวจ ${inspectionId}: ผู้ใช้ ${person.user_id} ไม่มีอีเมลในระบบ`);
        return;
      }
      const body = inspectionReturned({
        ...ctx,
        recipient: person,
        reason,
        roundNo,
        returnedBy,
        isInspector,
        link: isInspector ? scoringLink(inspectionId) : null,
      });
      mails.push({ to: person.email, ...body });
    });

    if (!mails.length) return SKIP("ไม่มีผู้รับที่มีอีเมล");
    return await sendMany(mails);
  } catch (error) {
    console.error("[signerNotify] notifyReturned ล้มเหลว:", error.message);
    return { sent: 0, failed: 0, error: error.message };
  }
}

module.exports = {
  notifyAfterAssign,
  notifyNextSigner,
  notifyApprovalRequest,
  notifyApproved,
  notifyReturned,
  loadContext,
};
