const path = require("path");
const sequelize = require("../config/database.js");
const { Op } = require("sequelize");
const inspectionitems = require("../models/chk_inspectionitem.js");
const inspectionsubitems = require("../models/chk_inspectionsubitem.js");
const inspectionconds = require("../models/chk_inspectioncond.js");
const inspectiondetail = require("../models/chk_inspectiondetail.js");
const inspections = require("../models/chk_inspection.js");
const inspector = require("../models/chk_inspector.js");
const inspectionsubdetail = require("../models/chk_inspecsubdetail");

const getAuthenticatedUsername = (req) => {
  return req.user ? req.user.username : "Unknown Inspector";
};

// GET /inspection/item/:form_id - ดึงหมวดการตรวจ (items) ของแบบฟอร์มนั้น
// สคีมาใหม่ chk_inspectionitems ผูกกับ form_id (คอลัมน์ machinetype_id เดิมถูกตัดออกแล้ว)
exports.findBytype = async (req, res) => {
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

exports.findAll = async (req, res) => {
  try {
    const item = await inspectionitems.findAll();
    res.status(200).json(item);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findsubitem = async (req, res) => {
  try {
    const { item_id } = req.params;
    const { detail_id } = req.query;
    const inspectionsubitem = await inspectionsubitems.findAll({
      where: { item_id },
      include: [
        { model: inspectionsubdetail, as: "subitems", where: { detail_id } },
      ],
    });
    if (inspectionsubitem.length > 0) {
      res.status(200).json(inspectionsubitem);
    } else {
      res.status(404).json({ message: "No item found for this itemid" });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findcond = async (req, res) => {
  try {
    const { cond_code } = req.params;
    const inspectioncond = await inspectionconds.findAll({
      where: { cond_code },
    });
    if (inspectioncond.length > 0) {
      res.status(200).json(inspectioncond);
    } else {
      res.status(404).json({ message: "No item found for this itemid" });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findscore = async (req, res) => {
  try {
    const { inspection_id } = req.params;
    const inspectiondetails = await inspectiondetail.findAll({
      where: { inspection_id },
      include: [
        { model: inspectionitems, as: "items" },
        { model: inspections, as: "SummaryScore" },
      ],
    });
    if (inspectiondetails.length > 0) {
      res.status(200).json(inspectiondetails);
    } else {
      res.status(404).json({ message: "No item found for this item_id" });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateSummaryScores = async (req, res) => {
  try {
    const query = `
      UPDATE chk_inspections ci
      JOIN (
        SELECT inspection_id, SUM(score_received) AS total_score
        FROM chk_inspectiondetails
        GROUP BY inspection_id
      ) as temp
      ON ci.inspection_id = temp.inspection_id
      SET ci.summary_score = temp.total_score;
    `;

    await sequelize.query(query);

    res.status(200).json({ message: "Summary scores updated successfully!" });
  } catch (error) {
    console.error("Error updating summary scores:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.inspectionresult = async (req, res) => {
  try {
    const { inspection_id } = req.params;
    const inspectionresult = await inspections.findAll({
      where: { inspection_id },
      include: [
        {
          model: inspectiondetail,
          as: "result",
          include: [
            {
              model: inspectionitems,
              as: "items",
            },
          ],
        },
        {
          model: inspector,
          as: "inspector",
        },
      ],
    });
    if (inspectionresult.length > 0) {
      res.status(200).json(inspectionresult);
    } else {
      res.status(404).json({ message: "No item found for this item_id" });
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
    const existingInspection = await inspections.findOne({
      where: { plan_id },
    });

    // ถ้ามีรอบตรวจของแผนนี้อยู่แล้ว ให้คืน inspection_id เดิมกลับไป (idempotent)
    // เดิมตอบ 400 ทำให้ "เริ่มตรวจ" ค้างถาวร เมื่อรอบก่อนสร้าง inspection สำเร็จ
    // แต่ไปพังตอนสร้างรายการตรวจ (details) ต่อ
    if (existingInspection) {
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
      update_by: getAuthenticatedUsername(req),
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

exports.createForm = async (req, res) => {
  const { inspection_id } = req.body;
  const { item_id } = req.body;

  try {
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

exports.createSubInspection = async (req, res) => {
  const { inspection_id } = req.body;

  try {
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

exports.updateScore = async (req, res) => {
  const { id } = req.params;
  const { score_received } = req.body;

  try {
    const item = await inspectiondetail.findByPk(id);

    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    item.score_received = score_received;
    await item.save();

    const query = `
    UPDATE chk_inspections ci
    JOIN (
      SELECT inspection_id, SUM(score_received) AS total_score
      FROM chk_inspectiondetails
      GROUP BY inspection_id
    ) as temp
    ON ci.inspection_id = temp.inspection_id
    SET ci.summary_score = temp.total_score;
  `;

    await sequelize.query(query);

    res.json({ message: "Score updated successfully", item });
  } catch (error) {
    console.error("Error updating score:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

exports.updateRemark = async (req, res) => {
  const { id } = req.params;
  const { remark } = req.body;

  try {
    const item = await inspectiondetail.findByPk(id);
    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    if (typeof remark === "string") {
      item.remark = remark;
    } else {
      return res.status(400).json({ message: "Remark must be a string" });
    }

    await item.save();
    res.json({ message: "Remark updated successfully", item });
  } catch (error) {
    console.error("Error updating remark:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

exports.updateInspection = async (req, res) => {
  const { id } = req.params;
  const { currentresult, mile, general, summary_result, inspectiondate } =
    req.body;

  try {
    const inspection = await inspections.findByPk(id);

    if (!inspection) {
      return res.status(404).json({ message: "Inspection not found" });
    }

    if (currentresult !== null && typeof currentresult !== "string") {
      return res
        .status(400)
        .json({ message: "currentresult must be a string or null" });
    }
    if (mile !== null && typeof mile !== "string") {
      return res.status(400).json({ message: "mile must be a string or null" });
    }
    if (general !== null && typeof general !== "string") {
      return res
        .status(400)
        .json({ message: "general must be a string or null" });
    }
    if (summary_result !== null && typeof summary_result !== "string") {
      return res
        .status(400)
        .json({ message: "summary_result must be a string or null" });
    }
    if (
      inspectiondate !== null &&
      !/^\d{4}-\d{2}-\d{2}$/.test(inspectiondate)
    ) {
      return res.status(400).json({
        message:
          "inspectiondate must be a valid date string (YYYY-MM-DD) or null",
      });
    }

    inspection.currentresult = currentresult || "";
    inspection.mile = mile || "";
    inspection.general = general || "";
    inspection.summary_result = summary_result || "";
    inspection.inspection_date = inspectiondate || null;

    await inspection.save();

    res.json({ message: "Inspection updated successfully", inspection });
  } catch (error) {
    console.error("Error updating inspection:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

exports.updateSubInspection = async (req, res) => {
  const { id } = req.params;
  const { level_score, detail_id } = req.body;

  try {
    const subitemDetail = await inspectionsubdetail.findOne({
      where: { subitem_id: id, detail_id },
    });

    if (!subitemDetail) {
      return res
        .status(404)
        .json({ message: "SubInspection detail not found" });
    }

    if (level_score !== null && typeof level_score !== "number") {
      return res
        .status(400)
        .json({ message: "level_score must be a number or null" });
    }

    subitemDetail.level_score = level_score ?? null;

    await subitemDetail.save();

    res.json({
      message: "SubInspection detail updated successfully",
      updatedDetail: subitemDetail,
    });
  } catch (error) {
    console.error("Error updating subinspection detail:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

exports.createInspector = async (req, res) => {
  const {
    inspection_id,
    order_approve,
    inspector_id,
    inspector_name,
    inspector_pos,
    inspector_tel,
    status,
  } = req.body;

  try {
    if (!inspection_id || !order_approve || !inspector_id) {
      return res.status(400).json({
        message: "ข้อมูลผู้ลงนามไม่ครบ",
      });
    }

    const duplicateInspector = await inspector.findOne({
      where: {
        inspection_id,
        inspector_id,
      },
    });

    if (duplicateInspector) {
      return res.status(400).json({
        message: "ผู้ลงนามคนนี้ถูกเลือกแล้วในใบงานนี้",
      });
    }

    const duplicateOrder = await inspector.findOne({
      where: {
        inspection_id,
        order_approve,
      },
    });

    if (duplicateOrder) {
      return res.status(400).json({
        message: "ลำดับผู้ลงนามนี้มีอยู่แล้วในใบงานนี้",
      });
    }

    const newInspector = await inspector.create({
      inspection_id,
      order_approve,
      inspector_id,
      inspector_name,
      inspector_pos,
      inspector_tel,
      status: status ?? 0,
    });

    return res.status(201).json({
      message: "Inspector created successfully",
      data: newInspector,
    });
  } catch (error) {
    console.error("Error creating inspector:", error);

    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(400).json({
        message: "ผู้ลงนามคนนี้ถูกเลือกแล้วในใบงานนี้",
      });
    }

    return res.status(500).json({
      message: "Failed to create inspector",
      error: error.message,
    });
  }
};

exports.getInspectorById = async (req, res) => {
  const { inspection_id } = req.params;
  try {
    const inspectorData = await inspector.findAll({ where: { inspection_id } });
    if (!inspectorData) {
      return res.status(404).json({ message: "Inspector not found" });
    }
    res.json(inspectorData);
  } catch (error) {
    res.status(500).json({
      message: "Failed to retrieve inspector data",
      error: error.message,
    });
  }
};

exports.updateInspectorById = async (req, res) => {
  const { id } = req.params;

  const {
    inspection_id,
    order_approve,
    inspector_id,
    status,
    inspector_name,
    inspector_pos,
    inspector_tel,
  } = req.body;

  try {
    if (!inspection_id || !order_approve || !inspector_id) {
      return res.status(400).json({
        message: "ข้อมูลผู้ลงนามไม่ครบ",
      });
    }

    const currentInspector = await inspector.findByPk(id);

    if (!currentInspector) {
      return res.status(404).json({
        message: "Inspector not found.",
      });
    }

    const duplicateInspector = await inspector.findOne({
      where: {
        inspection_id,
        inspector_id,
        id: {
          [Op.ne]: id,
        },
      },
    });

    if (duplicateInspector) {
      return res.status(400).json({
        message: "ผู้ลงนามคนนี้ถูกเลือกแล้วในใบงานนี้",
      });
    }

    await currentInspector.update({
      inspection_id,
      order_approve,
      inspector_id,
      status: status ?? 0,
      inspector_name,
      inspector_pos,
      inspector_tel,
    });

    return res.json({
      message: "Inspector updated successfully.",
      data: currentInspector,
    });
  } catch (error) {
    console.error("Error updating inspector:", error);

    if (error.name === "SequelizeUniqueConstraintError") {
      return res.status(400).json({
        message: "ผู้ลงนามคนนี้ถูกเลือกแล้วในใบงานนี้",
      });
    }

    return res.status(500).json({
      message: "Failed to update inspector data.",
      error: error.message,
    });
  }
};

exports.updateInspectorStatus = async (req, res) => {
  const { id } = req.params;

  try {
    const currentInspector = await inspector.findByPk(id);

    if (!currentInspector) {
      return res.status(404).json({
        message: "Inspector not found.",
      });
    }

    const inspectors = await inspector.findAll({
      where: {
        inspection_id: currentInspector.inspection_id,
      },
      order: [["order_approve", "ASC"]],
    });

    const isComplete =
      inspectors.length === 3 &&
      inspectors.every(
        (item) =>
          item.inspector_id && item.inspector_name && item.inspector_pos,
      );

    if (!isComplete) {
      return res.status(400).json({
        message: "กรุณาระบุผู้ลงนามให้ครบ 3 คนก่อนลงนาม",
      });
    }

    const loginUserCode =
      req.user?.usercode ||
      req.user?.personCode ||
      req.user?.person_code ||
      req.user?.username;

    if (!loginUserCode) {
      return res.status(401).json({
        message: "ไม่พบข้อมูลผู้ใช้งาน กรุณาเข้าสู่ระบบใหม่",
      });
    }

    if (String(currentInspector.inspector_id) !== String(loginUserCode)) {
      return res.status(403).json({
        message: "คุณสามารถลงนามได้เฉพาะชื่อของตนเองเท่านั้น",
      });
    }

    if (Number(currentInspector.status) === 1) {
      return res.status(400).json({
        message: "รายการนี้ลงนามแล้ว",
      });
    }

    currentInspector.status = 1;
    currentInspector.approve_date = new Date();

    await currentInspector.save();

    return res.json({
      message: "Inspector status updated successfully.",
      data: currentInspector,
    });
  } catch (error) {
    console.error("Error updating inspector status:", error);

    return res.status(500).json({
      message: "Failed to update inspector status.",
      error: error.message,
    });
  }
};

exports.findInspectorByInspectionIdAndOrderApprove = async (req, res) => {
  const { inspection_id, order_approve } = req.params;

  try {
    const inspectordata = await inspector.findOne({
      where: {
        inspection_id: Number(inspection_id),
        order_approve: Number(order_approve),
      },
    });

    if (inspectordata) {
      res.status(200).json(inspectordata);
    } else {
      res.status(404).json({
        message: "Inspector not found",
        query: { inspection_id, order_approve },
      });
    }
  } catch (error) {
    res.status(500).json({
      message: "Error fetching inspector data",
      error: error.message,
    });
  }
};

exports.findOrCreateInspector = async (req, res) => {
  const { inspection_id, order_approve } = req.params;
  const { inspector_id, inspector_name, inspector_pos, inspector_tel, status } =
    req.body;

  try {
    let inspectordata = await inspector.findOne({
      where: {
        inspection_id: Number(inspection_id),
        order_approve: Number(order_approve),
      },
    });

    if (!inspectordata) {
      inspectordata = await inspector.create({
        inspection_id: Number(inspection_id),
        order_approve: Number(order_approve),
        inspector_id,
        inspector_name,
        inspector_pos,
        inspector_tel,
        status: status || 0,
      });

      return res.status(201).json({
        message: "Inspector created successfully",
        inspectordata,
      });
    }

    res.status(200).json({
      message: "Inspector found",
      inspectordata,
    });
  } catch (error) {
    res.status(500).json({
      message: "Error handling inspector data",
      error: error.message,
    });
  }
};

exports.attachFile = async (req, res) => {
  try {
    const { inspection_id } = req.body;

    if (!inspection_id) {
      return res.status(400).json({ error: "inspection_id is required." });
    }

    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded." });
    }

    const safeRelativePath = ["uploads", req.file.filename].join("/");

    const updatedInspection = await inspectiondetail.update(
      { attach_doc: safeRelativePath },
      { where: { inspection_id } },
    );

    if (updatedInspection[0] === 0) {
      return res
        .status(404)
        .json({ error: "Inspection not found or no changes made." });
    }

    res.status(200).json({
      message: "File uploaded and path updated successfully",
      filePath: req.file.path,
    });
  } catch (error) {
    console.error("Error uploading file:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

exports.attachFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const { inspection_id } = req.params;

    if (!inspection_id) {
      return res.status(400).json({ error: "Inspection ID is required" });
    }

    const filePath = `uploads/${req.file.filename}`;

    const updateResult = await inspections.update(
      { attach_doc: filePath },
      { where: { inspection_id: inspection_id } },
    );

    if (updateResult[0] === 0) {
      return res
        .status(404)
        .json({ error: "Inspection not found or not updated" });
    }

    return res.status(200).json({
      message: "File uploaded and path updated successfully",
      filePath: filePath,
    });
  } catch (error) {
    console.error("Error updating file path:", error);
    return res.status(500).json({ error: "Failed to update file path" });
  }
};
