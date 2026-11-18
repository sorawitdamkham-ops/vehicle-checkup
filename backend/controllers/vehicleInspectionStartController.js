// ขั้นตอนของปุ่ม "เริ่มตรวจ" ในหน้า SaveData
// หน้าเว็บเรียกเรียงกันเพื่อสร้างรอบตรวจและแถวคำตอบไว้รอให้ผู้ตรวจกรอก
//   1. POST /vehicle-inspection/create             สร้างรอบตรวจ
//   2. GET  /vehicle-inspection/form-items/:form_id ดึงหมวดของแบบตรวจ
//   3. POST /vehicle-inspection/details/create     สร้างแถวคะแนนของแต่ละหมวด
//   4. POST /vehicle-inspection/subdetails/create  สร้างแถวคำตอบของข้อย่อย

const inspectionitems = require("../models/chk_inspectionitem.js");
const inspectionsubitems = require("../models/chk_inspectionsubitem.js");
const inspectiondetail = require("../models/chk_inspectiondetail.js");
const inspections = require("../models/chk_inspection.js");
const inspectionsubdetail = require("../models/chk_inspecsubdetail");
// เริ่มตรวจได้เฉพาะรถในฝ่ายตัวเอง (superadmin ได้ทุกฝ่าย)
const { checkPlanIds, checkInspectionId, sendForbidden } = require("../services/orgAccess");
// ล็อกเกณฑ์คะแนนไว้กับรอบตรวจตอนเริ่มตรวจ (migration 022)
const { snapshotForForm } = require("../services/criteriaService");
const { ChkCheckupplan, ChkVehicle } = require("../models");

// สำเนาเกณฑ์ปัจจุบันของแบบตรวจที่รถของแผนนี้ใช้
async function criteriaForPlan(planId) {
  const plan = await ChkCheckupplan.findByPk(planId, { attributes: ["vehicle_id"] });
  const vehicle = plan ? await ChkVehicle.findByPk(plan.vehicle_id, { attributes: ["form_id"] }) : null;
  return vehicle ? snapshotForForm(vehicle.form_id) : null;
}

// GET /vehicle-inspection/form-items/:form_id - ดึงหมวดการตรวจ (items) ของแบบฟอร์มนั้น
exports.getFormItems = async (req, res) => {
  try {
    const { form_id } = req.params;

    const inspectionitem = await inspectionitems.findAll({
      where: { form_id, status: 1 },
      order: [["sort_order", "ASC"]],
    });

    if (inspectionitem.length > 0) {
      res.status(200).json(inspectionitem);
    } else {
      res.status(404).json({ message: "No item found for this form_id" });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createInspection = async (req, res) => {
  const { plan_id } = req.body;

  if (!plan_id) {
    return res.status(400).json({ message: "plan_id is required" });
  }

  try {
    const denied = await checkPlanIds(req.user, [plan_id]);
    if (denied) return sendForbidden(res, denied);

    const existingInspection = await inspections.findOne({
      where: { plan_id },
    });

    // ถ้ามีรอบตรวจของแผนนี้อยู่แล้ว ให้คืน inspection_id เดิมกลับไป (idempotent)
    // เดิมตอบ 400 ทำให้ "เริ่มตรวจ" ค้างถาวร เมื่อรอบก่อนสร้าง inspection สำเร็จ
    // แต่ไปพังตอนสร้างรายการตรวจ (details) ต่อ
    if (existingInspection) {
      // รอบที่สร้างค้างไว้ก่อนมีระบบล็อกเกณฑ์ ยังไม่มีสำเนา ให้ล็อกตอนนี้
      if (!existingInspection.criteria_snapshot) {
        await existingInspection.update({ criteria_snapshot: await criteriaForPlan(plan_id) });
      }
      return res.status(200).json({
        message: "Inspection already exists for this plan_id",
        inspection_id: existingInspection.inspection_id,
        reused: true,
      });
    }

    const inspection = await inspections.create({
      plan_id,
      inspection_date: new Date(),
      summary_score: 0,
      update_by: req.user.usercode || req.user.name || null,
      // เกณฑ์คะแนน ณ ตอนเริ่มตรวจ แก้เกณฑ์ภายหลังไม่กระทบรอบนี้
      criteria_snapshot: await criteriaForPlan(plan_id),
    });

    res.status(201).json({
      message: "Inspection data inserted successfully",
      inspection_id: inspection.inspection_id,
    });
  } catch (error) {
    console.error("createInspection error:", error);
    res.status(500).json({ error: "Database error", details: error.message });
  }
};

exports.createDetails = async (req, res) => {
  const { inspection_id } = req.body;
  const { item_id } = req.body;

  try {
    const denied = await checkInspectionId(req.user, inspection_id);
    if (denied) return sendForbidden(res, denied);

    // uq_details_inspection_item กันแถวซ้ำอยู่แล้ว จึงใช้ findOrCreate เพื่อให้กดซ้ำได้
    const [detail, created] = await inspectiondetail.findOrCreate({
      where: { inspection_id, item_id },
      defaults: { inspection_id, item_id },
    });

    res.status(created ? 201 : 200).json({
      message: created
        ? "Inspection form created successfully"
        : "Inspection form already exists",
      detail_id: detail.detail_id,
    });
  } catch (error) {
    res.status(500).json({ error: "Database error", details: error });
  }
};

exports.createSubDetails = async (req, res) => {
  const { inspection_id } = req.body;

  try {
    const denied = await checkInspectionId(req.user, inspection_id);
    if (denied) return sendForbidden(res, denied);

    const details = await inspectiondetail.findAll({
      where: { inspection_id },
      attributes: ["detail_id", "item_id"],
    });

    if (!details || details.length === 0) {
      return res
        .status(404)
        .json({ message: "No details found for this inspection_id" });
    }

    const itemIds = details.map((detail) => detail.item_id);
    const subitems = await inspectionsubitems.findAll({
      where: {
        item_id: itemIds,
      },
      attributes: ["subitem_id", "item_id"],
    });

    // หมวด AGE_MILE / TOR ไม่มีข้อย่อย การไม่พบ subitem จึงไม่ใช่ error
    if (!subitems || subitems.length === 0) {
      return res.status(200).json({
        message: "No subitems for these items",
        insertedCount: 0,
      });
    }

    // กันสร้างซ้ำเมื่อถูกเรียกรอบสอง
    const existing = await inspectionsubdetail.findAll({
      where: { detail_id: details.map((detail) => detail.detail_id) },
      attributes: ["detail_id", "subitem_id"],
      raw: true,
    });

    const existingKeys = new Set(
      existing.map((row) => `${row.detail_id}-${row.subitem_id}`),
    );

    const bulkInsertData = [];

    for (const detail of details) {
      for (const subitem of subitems) {
        if (Number(detail.item_id) !== Number(subitem.item_id)) continue;
        if (existingKeys.has(`${detail.detail_id}-${subitem.subitem_id}`)) continue;

        bulkInsertData.push({
          detail_id: detail.detail_id,
          subitem_id: subitem.subitem_id,
          // null = ยังไม่ตอบ (สคีมาใหม่ 0 = ไม่ปกติ จึงใส่ 0 ไว้ล่วงหน้าไม่ได้)
          level_score: null,
        });
      }
    }

    if (bulkInsertData.length > 0) {
      await inspectionsubdetail.bulkCreate(bulkInsertData);
    }

    res.status(201).json({
      message: "Sub-inspection details created successfully",
      insertedCount: bulkInsertData.length,
    });
  } catch (error) {
    console.error("Error creating sub-inspections:", error);
    res.status(500).json({ message: "Database error", details: error.message });
  }
};
