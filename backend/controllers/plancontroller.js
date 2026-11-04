const Chkplan = require("../models/chk_checkupplan.js");
const ChkStatus = require("../models/chk_status.js");
const ChkInspection = require("../models/chk_inspection.js");
const ChkOrganize = require("../models/chk_organize.js");
const ChkVehicle = require("../models/chk_vehicle.js");
const ChkForm = require("../models/chk_forms.js");
const { Sequelize } = require("sequelize");
const { Op } = require("sequelize");

const STATUS_WAITING = 1; // รอตรวจ
const STATUS_INSPECTING = 2; // กำลังตรวจ

exports.findAll = async (req, res) => {
  try {
    const chkplan = await Chkplan.findAll({
      attributes: [
        "year",
        "orgid",
        [Sequelize.fn("COUNT", Sequelize.col("vehicle_id")), "vehicleCount"],
      ],
      group: ["year", "orgid"],
      order: [
        ["year", "ASC"],
        ["orgid", "ASC"],
      ],
    });

    const yearlySums = await Chkplan.findAll({
      attributes: [
        "year",
        [
          Sequelize.fn("COUNT", Sequelize.col("vehicle_id")),
          "totalVehicleCount",
        ],
      ],
      group: ["year"],
      order: [["year", "ASC"]],
    });

    const combinedResults = chkplan.map((item) => {
      const yearSum = yearlySums.find((sum) => sum.year === item.year);
      return {
        ...item.toJSON(),
        totalVehicleCount: yearSum ? yearSum.dataValues.totalVehicleCount : 0,
      };
    });

    res.status(200).json(combinedResults);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findform = async (req, res) => {
  try {
    const forms = await ChkForm.findAll({
      attributes: ["id", "form_title"],
    });
    res.status(200).json(forms);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getDistinctYears = async (req, res) => {
  try {
    const years = await Chkplan.findAll({
      attributes: [[Sequelize.fn("DISTINCT", Sequelize.col("year")), "year"]],
      order: [["year", "ASC"]],
    });

    res.status(200).json(years);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findById = async (req, res) => {
  try {
    const { id } = req.params;

    const idArray = id
      .split(",")
      .map(Number)
      .filter((item) => !Number.isNaN(item));

    if (idArray.length === 0) {
      return res.status(400).json({ message: "Invalid plan id" });
    }

    const item = await Chkplan.findAll({
      where: {
        id: {
          [Op.in]: idArray,
        },
      },
      include: [
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
        {
          model: ChkInspection,
          as: "inspections",
          attributes: [
            "inspection_id",
            "plan_id",
            "inspection_date",
            "summary_score",
            "summary_result",
            "currentresult",
          ],
        },
        {
          model: ChkVehicle,
          as: "detail",
          attributes: ["brand", "model", "orgid"],
          include: [
            {
              model: ChkForm,
              as: "form",
              attributes: ["id", "form_title"],
            },
          ],
        },
      ],
      attributes: [
        "id",
        "year",
        "orgid",
        "vehicle_id",
        "create",
        "update",
        "statusid",
      ],
      order: [["vehicle_id", "ASC"]],
    });

    if (item.length > 0) {
      return res.status(200).json(item);
    }

    return res.status(404).json({
      message: "No items found with these IDs",
    });
  } catch (error) {
    console.error("findById error:", error);
    return res.status(500).json({ error: error.message });
  }
};

exports.findbydept = async (req, res) => {
  try {
    const { year, orgid } = req.query;

    const conditions = {};

    if (year) conditions.year = year;
    if (orgid) conditions.orgid = orgid;

    const chkplans = await Chkplan.findAll({
      where: conditions,
      include: [
        {
          model: ChkVehicle,
          as: "detail",
          attributes: ["plate_no", "brand", "model", "first_use_date", "orgid"],
        },
      ],
      attributes: [
        "id",
        "year",
        "orgid",
        "vehicle_id",
        "statusid",
        "create",
        "update",
      ],
      order: [["vehicle_id", "ASC"]],
    });

    const vehicleIds = chkplans.map((item) => item.vehicle_id);

    let lastCheckYearMap = {};

    if (vehicleIds.length > 0) {
      const completedPlans = await Chkplan.findAll({
        attributes: ["vehicle_id", "year", "statusid"],
        where: {
          vehicle_id: {
            [Op.in]: vehicleIds,
          },
          statusid: 6,
        },
        raw: true,
      });

      completedPlans.forEach((plan) => {
        const vid = plan.vehicle_id;
        const planYear = Number(plan.year);

        if (
          !lastCheckYearMap[vid] ||
          planYear > Number(lastCheckYearMap[vid])
        ) {
          lastCheckYearMap[vid] = plan.year;
        }
      });
    }

    const result = chkplans.map((plan) => {
      const plainPlan = plan.toJSON();

      return {
        ...plainPlan,
        lastCheckYear: lastCheckYearMap[plainPlan.vehicle_id] || "-",
      };
    });

    res.status(200).json(result);
  } catch (error) {
    console.error("findbydept error:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.findbyyear = async (req, res) => {
  try {
    const { year, orgid: requestedOrgid } = req.query;
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        error: "Not authenticated",
      });
    }

    const whereCondition = {};

    if (year) {
      whereCondition.year = year;
    }

    // superadmin และ admin เห็นข้อมูลทุกฝ่ายเหมือนกัน
    // กรองเฉพาะตอนผู้ใช้เลือกฝ่ายเองจาก dropdown
    if (requestedOrgid) {
      whereCondition.orgid = requestedOrgid;
    }

    const chkplans = await Chkplan.findAll({
      attributes: [
        "year",
        "orgid",
        [Sequelize.fn("COUNT", Sequelize.col("vehicle_id")), "vehicleCount"],
      ],

      where: whereCondition,

      include: [
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
      ],

      group: [
        "ChkCheckupplan.year",
        "ChkCheckupplan.orgid",
        "organization.costctr",
        "organization.name",
      ],

      order: [
        ["year", "ASC"],
        ["orgid", "ASC"],
      ],
    });

    const totalVehicleCount = chkplans.reduce(
      (total, chkplan) => total + Number(chkplan.get("vehicleCount") || 0),
      0,
    );

    return res.status(200).json({
      data: chkplans,
      totalVehicleCount,
    });
  } catch (error) {
    console.error("findbyyear error:", error);

    return res.status(500).json({
      error: error.message,
    });
  }
};

exports.findmachine = async (req, res) => {
  try {
    const { year } = req.query;
    const user = req.user;
    if (process.env.NODE_ENV === "development") {
      console.log("USER:", user);
      console.log("YEAR:", year);
    }
    const whereCondition = {};

    if (year) {
      whereCondition.year = year;
    }

    // ทั้ง superadmin และ admin เห็นทุกฝ่าย จึงไม่กรองตามหน่วยงานของผู้ใช้

    const vehicles = await Chkplan.findAll({
      where: whereCondition,
      include: [
        {
          model: ChkStatus,
          as: "status",
          attributes: ["status"],
        },
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
        {
          model: ChkInspection,
          as: "inspections",
          attributes: [
            "inspection_id",
            "plan_id",
            "inspection_date",
            "summary_score",
            "summary_result",
          ],
        },
        {
          model: ChkVehicle,
          as: "detail",
          attributes: ["plate_no", "brand", "model", "orgid"],
          include: [
            {
              model: ChkForm,
              as: "form",
              // chk_forms ใหม่ไม่มีคอลัมน์ form_type แล้ว (ใช้ id/form_title แทน)
              attributes: ["id", "form_title"],
            },
          ],
        },
      ],
      attributes: [
        "id",
        "year",
        "orgid",
        "vehicle_id",
        "create",
        "update",
        "statusid",
      ],
      order: [["vehicle_id", "ASC"]],
    });

    res.status(200).json(vehicles);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findmachineorg = async (req, res) => {
  try {
    const { orgid } = req.params;

    const vehicles = await Chkplan.findAll({
      include: [
        {
          model: ChkStatus,
          as: "status",
          attributes: ["status"],
        },
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
        {
          model: ChkInspection,
          as: "inspections",
          attributes: ["inspection_id", "plan_id", "inspection_date"],
        },
        {
          model: ChkVehicle,
          as: "detail",
          attributes: ["plate_no", "brand", "model"],
        },
      ],
      attributes: [
        "id",
        "year",
        "orgid",
        "vehicle_id",
        "create",
        "update",
        "statusid",
      ],
      where: orgid ? { orgid } : {},
      order: [["vehicle_id", "ASC"]],
    });

    res.status(200).json(vehicles);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updatestatus = async (req, res) => {
  const { id } = req.params;
  const { statusid: requestedStatus } = req.body;

  if (!requestedStatus) {
    return res.status(400).json({ error: "Status ID is required" });
  }

  try {
    const record = await Chkplan.findOne({ where: { id } });

    if (!record) {
      return res.status(404).json({ error: "Record not found" });
    }

    // เส้นนี้เปลี่ยนสถานะได้แค่ตอนกด "เริ่มตรวจ" (รอตรวจ -> กำลังตรวจ) เท่านั้น
    // สถานะหลังจากนี้ต้องผ่านการส่งผลตรวจและการลงนาม ซึ่งมีด่านตรวจของตัวเอง
    // ถ้าเปิดให้เดินทีละขั้นได้ จะยิงซ้ำจนถึง "เสร็จสิ้น" โดยไม่มีใครลงนามได้
    if (Number(requestedStatus) !== STATUS_INSPECTING) {
      return res.status(400).json({
        error: "Status can only be changed to inspecting here",
      });
    }

    // แผนที่เริ่มตรวจไปแล้วไม่ต้องทำอะไร ให้กดซ้ำได้โดยสถานะไม่ถอยหลัง
    const finalStatus =
      record.statusid === STATUS_WAITING ? STATUS_INSPECTING : record.statusid;

    record.statusid = finalStatus;
    await record.save();

    res.json({
      message: "Status updated successfully",
      record,
      finalStatus,
    });
  } catch (error) {
    console.error("Error updating status:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

exports.deleteSelectedMachines = async (req, res) => {
  try {
    const { id } = req.query;
    if (!id || id.length === 0) {
      return res
        .status(400)
        .json({ error: "No machines selected for deletion." });
    }

    await Chkplan.destroy({
      where: {
        id: id,
      },
    });

    res
      .status(200)
      .json({ message: "Selected machines deleted successfully." });
  } catch (error) {
    console.error("Error deleting machines:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.findbystatus = async (req, res) => {
  try {
    const { statusid, year, orgid: requestedOrgid } = req.query;

    const user = req.user;

    if (!user) {
      return res.status(401).json({
        error: "Not authenticated",
      });
    }

    const whereCondition = {};

    if (statusid !== undefined && statusid !== "") {
      whereCondition.statusid = statusid;
    }

    if (year) {
      whereCondition.year = year;
    }

    // superadmin และ admin เห็นข้อมูลทุกฝ่ายเหมือนกัน
    // กรองเฉพาะตอนผู้ใช้เลือกฝ่ายเองจาก dropdown
    if (requestedOrgid) {
      whereCondition.orgid = requestedOrgid;
    }

    const machines = await Chkplan.findAll({
      include: [
        {
          model: ChkStatus,
          as: "status",
          attributes: ["status"],
        },
        {
          model: ChkInspection,
          as: "inspections",
          attributes: ["inspection_id", "plan_id", "inspection_date"],
        },
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
      ],

      attributes: [
        "id",
        "year",
        "orgid",
        "vehicle_id",
        "create",
        "update",
        "statusid",
      ],

      where: whereCondition,

      order: [["vehicle_id", "ASC"]],
    });

    return res.status(200).json({
      machines,
      count: machines.length,
    });
  } catch (error) {
    console.error("findbystatus error:", error);

    return res.status(500).json({
      error: error.message,
    });
  }
};

// POST /plan/addplan — เพิ่มยานพาหนะเข้าแผนตรวจสภาพ
exports.addPlan = async (req, res) => {
  try {
    const { vehicleIds, year, org } = req.body;

    if (
      !Array.isArray(vehicleIds) ||
      vehicleIds.length === 0 ||
      !year ||
      !org
    ) {
      return res.status(400).json({
        message: "vehicleIds, year and org are required",
      });
    }

    // หายานพาหนะที่อยู่ในแผนของปีนี้แล้ว
    const existingPlans = await Chkplan.findAll({
      attributes: ["vehicle_id"],
      where: {
        year,
        vehicle_id: {
          [Op.in]: vehicleIds,
        },
      },
      raw: true,
    });

    const existingVehicleIds = existingPlans.map((item) => item.vehicle_id);

    const currentTimestamp = new Date();

    // กรองยานพาหนะที่ยังไม่ได้สร้างแผน
    const newPlanData = vehicleIds
      .filter((id) => !existingVehicleIds.includes(id))
      .map((id) => ({
        year,
        orgid: org,
        vehicle_id: id,
        statusid: 1,
        create: currentTimestamp,
        update: currentTimestamp,
      }));

    if (newPlanData.length === 0) {
      return res.status(409).json({
        message: "ยานพาหนะที่เลือกถูกสร้างแผนแล้วทั้งหมด",
        added: 0,
      });
    }

    await Chkplan.bulkCreate(newPlanData);

    res.status(201).json({
      message: "เพิ่มยานพาหนะเข้าแผนเรียบร้อยแล้ว",
      added: newPlanData.length,
      skipped: existingVehicleIds,
    });
  } catch (error) {
    console.error("addPlan error:", error);
    res.status(500).json({ error: error.message });
  }
};
