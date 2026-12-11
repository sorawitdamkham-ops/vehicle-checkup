// รวบรวมข้อมูลสำหรับรายงานผลตรวจสภาพ (ไฟล์ Excel)
//
// เอาเฉพาะรอบตรวจที่สถานะ 6 "เสร็จสิ้น" เท่านั้น
// เหตุผล: ระหว่างที่ยังอนุมัติไม่ครบ admin แก้คะแนนได้ ถ้าออกรายงานตอนนั้น
// ไฟล์ที่ส่งให้ผู้บริหารวันนี้กับพรุ่งนี้จะคนละเลข ทั้งที่ชื่อรายงานเดียวกัน
// ผลที่ยังไม่อนุมัติครบ ยังไม่ใช่ผลทางการ
const { sequelize } = require("../models");
const { loadTemplate } = require("./templateService");
const { applySnapshot } = require("./criteriaService");
const { scoreInspection } = require("./scoring");

const STATUS_DONE = 6;

// ลำดับหมวด CHECKLIST ในแบบตรวจ -> คอลัมน์คะแนนในชีต 1
const CHECKLIST_COLUMNS = 4;

function toIsoDate(value) {
  if (!value) return null;
  return String(value).slice(0, 10);
}

// 2026-05-12 -> 12/05/2569
function thaiDate(value) {
  const iso = toIsoDate(value);
  if (!iso) return null;
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return null;
  return `${d}/${m}/${Number(y) + 543}`;
}

const numOrNull = (v) => (v === null || v === undefined ? null : Number(v));

/**
 * อ่านข้อมูลรายงานตามตัวกรอง
 * @param {object} filters
 * @param {number} filters.year    ปีของแผนตรวจ (บังคับ)
 * @param {string} [filters.orgid] ฝ่ายที่แผนตรวจปีนั้นสังกัด (ว่าง = ทุกฝ่าย)
 * @param {string} [filters.verdict] "pass" | "unfit" (ว่าง = ทั้งสองอย่าง)
 */
// ชื่อฝ่ายที่แสดงในรายงาน ใช้สำเนาตอนส่งผลก่อน ให้ตรงกับใบรายงาน PDF
// (pdfGenerator.js ใช้ org_abbr_snapshot เหมือนกัน) ฝ่ายเปลี่ยนชื่อหรือตัวย่อภายหลัง รายงานเก่าจึงไม่เปลี่ยนตาม
// รอบเก่าที่ไม่มีสำเนาใช้ชื่อปัจจุบันของฝ่ายในแผน ตัวกรองฝ่ายยังใช้ของแผน (p.orgid) เหมือนเดิม
function orgLabel(row) {
  return row.org_abbr_snapshot || row.org_name_snapshot || row.org_abbr || row.org_name || row.plan_orgid;
}

async function buildReport({ year, orgid, verdict }) {
  // ── ฝ่ายใช้ของแผน (p.orgid) ไม่ใช่ของรถ (v.orgid) ──
  //
  // เดิมใช้ v.orgid ด้วยเหตุผลว่า "คนถามว่ารถของฝ่ายไหน ไม่ใช่ใครทำแผน"
  // ซึ่งถูกสำหรับคำถามในปัจจุบัน แต่รายงานนี้เป็นรายงาน "ของปีที่ระบุ"
  // และเอาเฉพาะรอบที่ปิดงานแล้ว คำถามจริงจึงเป็น
  // "ฝ่ายไหนตรวจรถคันนี้ในปีนั้น" ซึ่งต้องตอบด้วยสังกัด ณ เวลานั้น
  //
  // ถ้าใช้ v.orgid รถที่ย้ายสังกัดจะทำให้รายงานปีเก่าเปลี่ยนค่าย้อนหลัง
  // เพราะ v.orgid เป็นทั้งตัวกรองและตัวแสดง สมมติรถย้ายจาก อปภ. ไป อหท.
  //   กรองฝ่าย อปภ. ปี 2569 -> ไม่เจอรถคันนี้ ทั้งที่ อปภ. เป็นคนตรวจ
  //   กรองฝ่าย อหท. ปี 2569 -> เจอ ทั้งที่ปีนั้นยังไม่ได้เป็นของ อหท.
  // แปลว่า "จำนวนรถที่ฝ่ายหนึ่งตรวจในปีหนึ่ง" เปลี่ยนค่าได้ภายหลัง
  // ซึ่งรับไม่ได้สำหรับเอกสารที่เป็นบันทึก
  //
  // chk_checkupplan.orgid เป็นสำเนาที่บันทึกไว้ตอนสร้างแผน จึงไม่เปลี่ยนตามรถ
  // แต่ละปีมีแผนของตัวเอง รายงานแต่ละปีจึงแสดงสังกัดที่ถูกต้องของปีนั้นถาวร
  const where = ["p.year = :year", "p.statusid = :done"];
  const params = { year, done: STATUS_DONE };

  if (orgid) {
    where.push("p.orgid = :orgid");
    params.orgid = orgid;
  }

  const [rows] = await sequelize.query(
    `SELECT
        i.inspection_id, i.inspection_date, i.mile, i.age_source, i.age_years, i.age_months,
        i.tor_required, i.tor_result, i.summary_score, i.is_unfit, i.criteria_snapshot,
        i.unit_id_snapshot, i.division_snapshot, i.section_snapshot,
        i.unit_abbr_snapshot, i.division_abbr_snapshot,
        i.org_abbr_snapshot, i.org_name_snapshot,
        p.id AS plan_id, p.year, p.orgid AS plan_orgid,
        v.vehicle_id,
        -- เลขที่ระบุตัวรถใช้สำเนาตอนส่งผลก่อน เพราะเลขในตารางรถเปลี่ยนได้หลังตรวจ
        COALESCE(i.asset_no_snapshot, v.asset_no) AS asset_no,
        COALESCE(i.plate_snapshot, v.plate_no) AS plate_no,
        COALESCE(i.plate_province_snapshot, v.plate_province) AS plate_province,
        v.brand, v.model,
        -- สีที่ผู้ตรวจยืนยันก่อน ถ้ายังไม่มีใช้สีปัจจุบันของรถ (กติกาเดียวกับใบรายงาน PDF)
        COALESCE(i.color_snapshot, v.color) AS color,
        v.vehicle_type, v.first_use_date, v.form_id, v.orgid AS vehicle_orgid,
        o.name AS org_name, o.abbr AS org_abbr,
        f.form_title,
        COALESCE(NULLIF(unit.abbr, ''), unit.name) AS unit_label, unit.unit_type AS unit_type,
        COALESCE(NULLIF(parent.abbr, ''), parent.name) AS parent_label
     FROM chk_inspections i
     JOIN chk_checkupplan p ON p.id = i.plan_id
     JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
     LEFT JOIN chk_organize o ON o.costctr = p.orgid
     LEFT JOIN chk_forms f ON f.id = v.form_id
     LEFT JOIN chk_orgunit unit ON unit.unit_id = v.unit_id
     LEFT JOIN chk_orgunit parent ON parent.unit_id = unit.parent_unit_id
     WHERE ${where.join(" AND ")}
     ORDER BY p.orgid, asset_no, plate_no`,
    { replacements: params },
  );

  if (!rows.length) return { summary: [], defects: [] };

  const ids = rows.map((r) => r.inspection_id);

  // ── คำตอบรายข้อย่อย ──
  const [answerRows] = await sequelize.query(
    `SELECT d.inspection_id, s.subitem_id, s.level_score, s.remark,
            si.subitem_name, si.is_other, si.sort_order AS sub_order,
            it.item_id, it.item_name, it.sort_order AS item_order
     FROM chk_inspecsubdetails s
     JOIN chk_inspectiondetails d ON d.detail_id = s.detail_id
     JOIN chk_inspectionsubitems si ON si.subitem_id = s.subitem_id
     JOIN chk_inspectionitems it ON it.item_id = si.item_id
     WHERE d.inspection_id IN (:ids)
     ORDER BY d.inspection_id, it.sort_order, si.sort_order`,
    { replacements: { ids } },
  );

  // ── คะแนน ตรอ. ที่ กพน-ห. กรอกเอง ──
  const [torRows] = await sequelize.query(
    `SELECT inspection_id, score_received
     FROM chk_inspectiondetails
     WHERE inspection_id IN (:ids) AND score_source = 'manual'`,
    { replacements: { ids } },
  );
  const torManual = {};
  torRows.forEach((r) => { torManual[r.inspection_id] = r.score_received; });

  // ── ผู้ลงนามและผู้อนุมัติ ──
  // แบบใหม่ order 1 = ผู้ลงนาม, 2-3 = ผู้อนุมัติตามลำดับเวลา
  // งานแบบเดิม 3 คน ใช้ order 1-3 ตามเดิม จึงลงคอลัมน์เดียวกันได้
  const [signerRows] = await sequelize.query(
    `SELECT s.inspection_id, s.order_approve, s.approve_date,
            COALESCE(s.inspector_name, u.name) AS name
     FROM chk_inspectors s
     LEFT JOIN chk_users u ON u.user_id = s.inspector_id
     WHERE s.inspection_id IN (:ids)
     ORDER BY s.inspection_id, s.order_approve`,
    { replacements: { ids } },
  );
  const signers = {};
  signerRows.forEach((r) => {
    (signers[r.inspection_id] = signers[r.inspection_id] || []).push(r);
  });

  // ── จัดคำตอบเข้ากลุ่มตามรอบตรวจ ──
  const answersByInspection = {};
  answerRows.forEach((r) => {
    (answersByInspection[r.inspection_id] = answersByInspection[r.inspection_id] || []).push(r);
  });

  // โหลดแบบตรวจเท่าที่ใช้จริง ไม่โหลดซ้ำทุกแถว
  const templates = {};
  for (const formId of [...new Set(rows.map((r) => r.form_id))]) {
    if (formId) templates[formId] = await loadTemplate(formId);
  }

  const summary = [];
  const defects = [];
  let seq = 0;

  for (const row of rows) {
    // เกณฑ์ที่ล็อกไว้ตอนเริ่มตรวจของรอบนี้ (ไม่มีสำเนา = เกณฑ์ปัจจุบัน)
    const template = applySnapshot(templates[row.form_id], row.criteria_snapshot);
    const answerList = answersByInspection[row.inspection_id] || [];

    const answers = {};
    answerList.forEach((a) => {
      answers[a.subitem_id] = {
        result: a.level_score === null ? null : Number(a.level_score),
        remark: a.remark || "",
      };
    });

    // คิดคะแนนด้วยตัวเดียวกับที่หน้าเว็บและใบรายงาน PDF ใช้ ตัวเลขจึงตรงกันทุกที่
    const result = template
      ? scoreInspection(template, {
        inspectionDate: toIsoDate(row.inspection_date),
        firstUseDate: row.first_use_date,
        ageManual: row.age_source === "manual"
          ? { years: row.age_years, months: row.age_months }
          : null,
        mileage: row.mile,
        torResult: row.tor_result,
        torManualScore: torManual[row.inspection_id] ?? null,
        answers,
      })
      : null;

    const sections = result ? result.sections : [];
    const byType = (type) => sections.find((x) => x.item_type === type);
    const checklists = sections.filter((x) => x.item_type === "CHECKLIST");

    // ข้อย่อยที่ตอบว่าไม่ปกติ (ข้อที่ยังไม่ตอบมีค่า null ต้องไม่นับ)
    const bad = answerList.filter((a) => a.level_score !== null && Number(a.level_score) === 0);

    bad.forEach((a) => {
      defects.push({
        inspectionId: row.inspection_id,
        year: row.year,
        org: orgLabel(row),
        assetNo: row.asset_no,
        plate: row.plate_no,
        section: a.item_name,
        subitem: a.subitem_name,
        remark: (a.remark || "").trim() || null,
      });
    });

    const sign = signers[row.inspection_id] || [];
    const nameOf = (order) => {
      const s = sign.find((x) => x.order_approve === order);
      return s ? s.name : null;
    };
    const signedDates = sign.map((s) => s.approve_date).filter(Boolean);
    const lastSigned = signedDates.length
      ? new Date(Math.max(...signedDates.map((d) => new Date(d).getTime())))
      : null;

    seq += 1;

    // ── กอง/แผนก: ใช้สำเนาที่บันทึกตอนส่งผลเป็นหลัก ──
    //
    // รอบตรวจที่ส่งผลตั้งแต่ migration 015 เป็นต้นมา จะมีสำเนาสังกัดของตัวเอง
    // (unit_id_snapshot / division_snapshot / section_snapshot) ซึ่งเป็นคำตอบที่
    // ถูกต้องแน่นอน เพราะบันทึกไว้ตอนประกาศผล ไม่เปลี่ยนตามรถอีก
    // และเก็บ "ชื่อ ณ เวลานั้น" ไว้ด้วย จึงถูกแม้ กฟผ. เปลี่ยนชื่อหน่วยงานทีหลัง
    //
    // รอบตรวจเก่าที่ปิดงานไปก่อนหน้านั้นจะไม่มีสำเนา ต้องอ่านจากตัวรถเหมือนเดิม
    // ซึ่งเป็นสังกัดปัจจุบัน ไม่ใช่ของปีนั้น จึงทำได้แค่ประมาณ
    // กรณีนั้นถ้าจับได้ว่ารถย้ายฝ่ายไปแล้ว ให้เว้นว่างไว้ เพราะการเอากอง
    // ปัจจุบันมาคู่กับฝ่ายของปีนั้นจะได้คู่ที่เป็นไปไม่ได้ เช่น
    // "ฝ่าย อปภ. / กอง กบท-ห." ซึ่ง กบท-ห. ไม่ได้อยู่ใต้ อปภ. เลย
    // ยอมรับว่าไม่รู้ ดีกว่าแสดงของที่ผิด
    const hasSnapshot =
      row.unit_id_snapshot !== null || row.division_snapshot || row.section_snapshot;

    // ตอนส่งผลรถขึ้นตรงกับฝ่าย: สำเนากอง/แผนกว่างเพราะไม่มีจริง ไม่ใช่เพราะไม่ได้จด
    // รู้ได้จากหน่วยงานที่จดไว้ (migration 029) เป็นตัวเดียวกับฝ่าย
    // ต้องปล่อยว่าง ห้ามอ่านกองปัจจุบันของรถ ไม่งั้นรถที่ย้ายเข้ากองทีหลังจะไม่ตรงกับหน้าเว็บและ PDF
    const directUnderOrg =
      !!row.unit_abbr_snapshot &&
      row.unit_abbr_snapshot === (row.org_abbr_snapshot || row.org_name_snapshot);

    // แสดงเป็นตัวย่อ หน่วยที่ไม่มีตัวย่อใช้ชื่อเต็ม
    let division = null;
    let section = null;

    if (hasSnapshot) {
      division = row.division_abbr_snapshot || row.division_snapshot || null;
      // รถใต้แผนก หน่วยงานชั้นลึกสุดที่จดไว้คือแผนกนั้นเอง
      section = row.section_snapshot ? row.unit_abbr_snapshot || row.section_snapshot : null;
    } else if (!directUnderOrg && row.unit_label && row.vehicle_orgid === row.plan_orgid) {
      division = row.unit_type === "แผนก" ? row.parent_label : row.unit_label;
      section = row.unit_type === "แผนก" ? row.unit_label : null;
    }

    summary.push({
      inspectionId: row.inspection_id,
      seq,
      year: row.year,
      orgName: orgLabel(row),
      // รถสังกัดได้ถึงระดับกองหรือแผนก ถ้าเป็นแผนกจะมีกองเป็นแม่
      division,
      section,
      assetNo: row.asset_no,
      plateNo: row.plate_no,
      plateProvince: row.plate_province,
      brand: row.brand,
      vehicleType: row.vehicle_type,
      color: row.color,
      formTitle: row.form_title,
      firstUseDate: thaiDate(row.first_use_date),
      ageYears: result ? result.age.years : null,
      ageMonths: result ? result.age.months : null,
      mile: numOrNull(row.mile),
      inspectionDate: thaiDate(row.inspection_date),

      ageMileScore: result ? numOrNull(byType("AGE_MILE")?.score) : null,
      torRequired: result && result.tor.required === null
        ? null
        : result
          ? (result.tor.required ? "ต้องตรวจ" : "ไม่ต้องตรวจ")
          : null,
      torResult: !result || result.tor.required !== true
        ? (result && result.tor.required === false ? "กพน-ห. ตรวจสภาพ" : null)
        : result.tor.result === 1 ? "ผ่าน" : result.tor.result === 0 ? "ไม่ผ่าน" : null,
      torScore: result ? numOrNull(byType("TOR")?.score) : null,

      // คะแนน 4 หมวดที่หน่วยงานตรวจเอง เรียงตาม sort_order ของแบบตรวจ
      checklistScores: Array.from({ length: CHECKLIST_COLUMNS }, (_, i) =>
        numOrNull(checklists[i]?.score)),

      total: numOrNull(result ? result.total : row.summary_score),
      totalMax: result ? result.total_max : null,
      threshold: result ? result.unfit_threshold : null,
      verdict: row.is_unfit === null ? null : row.is_unfit ? "ไม่ผ่าน" : "ผ่าน",
      defectCount: bad.length,
      defectText: bad.map((a) => (a.remark || "").trim() || a.subitem_name).join(", ") || null,

      signer1: nameOf(1),
      signer2: nameOf(2),
      signer3: nameOf(3),
      signedAt: lastSigned ? thaiDate(lastSigned.toISOString()) : null,
    });
  }

  // กรองผลหลังคิดคะแนน (is_unfit มาจากฐานข้อมูล ซึ่งเป็นค่าที่ปิดงานไว้)
  const wanted = verdict === "pass" ? "ผ่าน" : verdict === "unfit" ? "ไม่ผ่าน" : null;
  if (!wanted) return { summary, defects };

  const kept = summary.filter((s) => s.verdict === wanted);
  const keepIds = new Set(kept.map((s) => s.inspectionId));
  return {
    // เรียงลำดับใหม่ให้ต่อเนื่องหลังกรอง
    summary: kept.map((s, i) => ({ ...s, seq: i + 1 })),
    defects: defects.filter((d) => keepIds.has(d.inspectionId)),
  };
}

module.exports = { buildReport, STATUS_DONE };
