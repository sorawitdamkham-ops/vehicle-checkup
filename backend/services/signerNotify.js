// แจ้งเตือนผู้ลงนามทางอีเมล
//
// รวบรวมข้อมูลที่เมลต้องใช้ แล้วตัดสินว่าจะส่งถึงใครบ้าง
// มี 3 จุดที่เรียกใช้
//   1. กรอกรายชื่อผู้ลงนามครบ 3 คน  -> notifyAfterAssign()
//   2. มีคนลงนามเสร็จ               -> notifyNextSigner()
//   3. ส่งผลใหม่หลังถูกตีกลับ        -> notifyNextSigner({ isReturned: true })
//
// กฎเหล็กเหมือน mailer.js: ฟังก์ชันในไฟล์นี้ห้าม throw ออกไป
// งานหลัก (ลงนาม/ส่งผลตรวจ) ต้องสำเร็จแม้เมลจะส่งไม่ออก
const { sequelize } = require("../models");
const { frontendBaseUrl } = require("../config/env");
const { sendMany } = require("./mailer");
const { signerAssigned, signerTurn, inspectionReturned } = require("./mailTemplates");

const baseUrl = () => String(frontendBaseUrl).replace(/\/+$/, "");

const signLink = (inspectionId) => `${baseUrl()}/sign-detail?inspectionid=${inspectionId}`;
// ผู้ตรวจต้องไปหน้าให้คะแนนเพื่อแก้ผล ไม่ใช่หน้าลงนาม
const scoringLink = (inspectionId) => `${baseUrl()}/vehicle-scoring?inspectionid=${inspectionId}`;

/**
 * ดึงข้อมูลที่เมลต้องใช้ทั้งหมดในคิวรีเดียว
 * คืน null ถ้าหาไม่เจอ (ไม่โยน error)
 */
async function loadContext(inspectionId) {
  const [head] = await sequelize.query(
    `SELECT i.inspection_id, i.inspection_date, i.return_count,
            i.summary_score, i.is_unfit,
            v.asset_no, v.plate_no, v.plate_province, v.brand,
            o.name AS org_name, f.unfit_threshold
     FROM chk_inspections i
     JOIN chk_checkupplan p ON p.id = i.plan_id
     JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
     LEFT JOIN chk_organize o ON o.costctr = v.orgid
     LEFT JOIN chk_forms f ON f.id = v.form_id
     WHERE i.inspection_id = :id`,
    { replacements: { id: inspectionId } },
  );
  if (!head.length) return null;
  const row = head[0];

  const [signers] = await sequelize.query(
    `SELECT s.order_approve, s.status, s.assigned_by,
            COALESCE(s.inspector_name, u.name) AS name,
            u.email, u.user_id
     FROM chk_inspectors s
     LEFT JOIN chk_users u ON u.user_id = s.inspector_id
     WHERE s.inspection_id = :id
     ORDER BY s.order_approve`,
    { replacements: { id: inspectionId } },
  );
  if (!signers.length) return null;

  // คนกรอกรายชื่อ เก็บไว้ที่แถวผู้ลงนาม (ทุกแถวเป็นค่าเดียวกัน) อ่านจากแถวแรกที่มีค่า
  const assignedById = signers.map((s) => s.assigned_by).find((x) => x);
  let assignedBy = null;
  if (assignedById) {
    const [who] = await sequelize.query(
      "SELECT usercode, name FROM chk_users WHERE user_id = :id",
      { replacements: { id: assignedById } },
    );
    if (who.length) assignedBy = { usercode: who[0].usercode, name: who[0].name };
  }

  return {
    inspection: {
      inspection_id: row.inspection_id,
      inspection_date: row.inspection_date,
      return_count: row.return_count,
    },
    vehicle: {
      asset_no: row.asset_no,
      plate_no: row.plate_no,
      plate_province: row.plate_province,
      brand: row.brand,
      orgName: row.org_name,
    },
    result: {
      total: row.summary_score === null ? null : Number(row.summary_score),
      total_max: 100,
      is_unfit: row.is_unfit === null ? null : Boolean(row.is_unfit),
      threshold: row.unfit_threshold === null ? null : Number(row.unfit_threshold),
    },
    signers: signers.map((s) => ({
      order_approve: s.order_approve,
      name: s.name,
      email: s.email,
      signed: s.status === 1,
    })),
    assignedBy,
    link: signLink(inspectionId),
  };
}

// คนถัดไปที่ต้องลงนาม = คนแรกที่ยังไม่ได้ลงนาม
const nextSigner = (ctx) => ctx.signers.find((s) => !s.signed) || null;

/**
 * แจ้งทันทีหลังกรอกรายชื่อผู้ลงนามครบ
 *   คนที่ 1 -> "ถึงคิวคุณแล้ว"       (ไม่ส่ง "คุณมีชื่อ" ซ้ำ เพราะถึงคิวอยู่แล้ว)
 *   คนที่ 2, 3 -> "คุณมีชื่อเป็นผู้ลงนาม"
 */
async function notifyAfterAssign(inspectionId) {
  try {
    const ctx = await loadContext(inspectionId);
    if (!ctx) return { sent: 0, failed: 0, skipped: "ไม่พบข้อมูลรอบตรวจ" };

    const mails = [];
    ctx.signers.forEach((s) => {
      if (!s.email) return; // ไม่มีอีเมลก็ข้ามไป ไม่ทำให้ทั้งชุดพัง
      const body = s.order_approve === 1
        ? signerTurn({ ...ctx, recipient: s, isReturned: false })
        : signerAssigned({ ...ctx, recipient: s });
      mails.push({ to: s.email, ...body });
    });

    const noEmail = ctx.signers.filter((s) => !s.email).map((s) => s.order_approve);
    if (noEmail.length) {
      console.warn(`[signerNotify] รอบตรวจ ${inspectionId}: ผู้ลงนามลำดับ ${noEmail.join(", ")} ไม่มีอีเมลในระบบ`);
    }

    return await sendMany(mails);
  } catch (error) {
    console.error("[signerNotify] notifyAfterAssign ล้มเหลว:", error.message);
    return { sent: 0, failed: 0, error: error.message };
  }
}

/**
 * แจ้งคนถัดไปว่าถึงคิวแล้ว
 * ถ้าลงนามครบทุกคนแล้ว (ปิดงาน) จะไม่ส่งอะไรเลย
 *
 * @param {boolean} isReturned true = รอบนี้มาจากการแก้ไขหลังถูกตีกลับ
 */
async function notifyNextSigner(inspectionId, { isReturned = false } = {}) {
  try {
    const ctx = await loadContext(inspectionId);
    if (!ctx) return { sent: 0, failed: 0, skipped: "ไม่พบข้อมูลรอบตรวจ" };

    const next = nextSigner(ctx);
    if (!next) return { sent: 0, failed: 0, skipped: "ลงนามครบทุกคนแล้ว" };
    if (!next.email) {
      console.warn(`[signerNotify] รอบตรวจ ${inspectionId}: ผู้ลงนามลำดับ ${next.order_approve} ไม่มีอีเมลในระบบ`);
      return { sent: 0, failed: 0, skipped: "ผู้ลงนามคนถัดไปไม่มีอีเมล" };
    }

    const body = signerTurn({ ...ctx, recipient: next, isReturned });
    return await sendMany([{ to: next.email, ...body }]);
  } catch (error) {
    console.error("[signerNotify] notifyNextSigner ล้มเหลว:", error.message);
    return { sent: 0, failed: 0, error: error.message };
  }
}

/**
 * แจ้งเตือนเมื่อ superadmin ส่งผลตรวจกลับให้แก้ไข
 *
 * ส่งถึง 2 กลุ่ม
 *   ผู้ตรวจ (ลำดับที่ 1)      -> ต้องลงมือแก้ มีลิงก์เข้าหน้าให้คะแนน
 *   คนที่ลงนามไปแล้ว          -> แจ้งว่าลายเซ็นถูกล้าง ยังไม่ต้องทำอะไร
 *
 * ต้องเรียก "ก่อน" ล้างลายเซ็น หรือส่งรายชื่อคนที่เคยเซ็นเข้ามา
 * เพราะหลังล้างแล้วจะแยกไม่ออกว่าใครเคยเซ็นบ้าง
 *
 * @param {number[]} alreadySigned ลำดับของคนที่ลงนามไปแล้วก่อนถูกตีกลับ
 */
async function notifyReturned(inspectionId, { reason, roundNo, returnedBy, alreadySigned = [] }) {
  try {
    const ctx = await loadContext(inspectionId);
    if (!ctx) return { sent: 0, failed: 0, skipped: "ไม่พบข้อมูลรอบตรวจ" };

    const signed = new Set(alreadySigned);
    const mails = [];
    const noEmail = [];

    ctx.signers.forEach((s) => {
      const isInspector = s.order_approve === 1;
      // คนที่ไม่ใช่ผู้ตรวจและยังไม่เคยเซ็น ไม่ต้องรบกวน เขายังไม่ได้เสียอะไร
      if (!isInspector && !signed.has(s.order_approve)) return;

      if (!s.email) {
        noEmail.push(s.order_approve);
        return;
      }

      const body = inspectionReturned({
        ...ctx,
        recipient: s,
        reason,
        roundNo,
        returnedBy,
        isInspector,
        link: isInspector ? scoringLink(inspectionId) : null,
      });
      mails.push({ to: s.email, ...body });
    });

    if (noEmail.length) {
      console.warn(`[signerNotify] รอบตรวจ ${inspectionId}: ลำดับ ${noEmail.join(", ")} ไม่มีอีเมลในระบบ`);
    }
    if (!mails.length) return { sent: 0, failed: 0, skipped: "ไม่มีผู้รับที่มีอีเมล" };

    return await sendMany(mails);
  } catch (error) {
    console.error("[signerNotify] notifyReturned ล้มเหลว:", error.message);
    return { sent: 0, failed: 0, error: error.message };
  }
}

module.exports = { notifyAfterAssign, notifyNextSigner, notifyReturned, loadContext };
