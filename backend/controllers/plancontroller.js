const Chkplan = require("../models/chk_checkupplan.js");
const ChkStatus = require("../models/chk_status.js");
const ChkInspection = require("../models/chk_inspection.js");
const ChkOrganize = require("../models/chk_organize.js");
const ChkVehicle = require("../models/chk_vehicle.js");
const ChkForm = require("../models/chk_forms.js");
const { Sequelize } = require("sequelize");
const { Op } = require("sequelize");
// ทุกคนดูแผนได้ทุกฝ่าย แต่สร้าง/ลบ/เริ่มตรวจได้เฉพาะรถในฝ่ายตัวเอง
const { checkVehicleIds, checkPlanIds, sendForbidden } = require("../services/orgAccess");
const { withContact } = require("../config/support");
const { ownerOf, vehicleOrgInclude, vehicleUnitInclude, OWNER_SNAPSHOT_FIELDS } = require("../services/unitLabel");

// ลบแผนได้เฉพาะ superadmin (2026-12-03) ผู้ใช้ทั่วไปสร้างแผนผิดต้องติดต่อ กพน-ห.
// ข้อความเดียวกันใช้ทั้งตอนปฏิเสธการลบ และส่งไปแสดงเป็นแถบแจ้งเตือนในหน้าแก้ไขแผน
const PLAN_DELETE_DENIED = withContact("บัญชีผู้ใช้งานไม่สามารถลบแผนการตรวจสภาพได้");
const canDeletePlans = (user) => user?.role === "superadmin";

const STATUS_WAITING = 1; // รอตรวจ
const STATUS_INSPECTING = 2; // กำลังตรวจ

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
        { model: ChkStatus, as: "status", attributes: ["status"] },
        // มีรอบตรวจแล้วหรือยัง ใช้บอกว่าลบแผนได้ไหม (ดู startedPlans)
        { model: ChkInspection, as: "inspections", attributes: ["inspection_id"] },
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
      const { inspections, status, ...plainPlan } = plan.toJSON();

      return {
        ...plainPlan,
        status_name: status ? status.status : null,
        started: inspections.length > 0,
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
          attributes: ["costctr", "name", "abbr"],
        },
      ],

      group: [
        "ChkCheckupplan.year",
        "ChkCheckupplan.orgid",
        "organization.costctr",
        "organization.name",
        "organization.abbr",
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

exports.findVehiclePlans = async (req, res) => {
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
          attributes: ["costctr", "name", "abbr"],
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
            ...OWNER_SNAPSHOT_FIELDS,
          ],
        },
        {
          model: ChkVehicle,
          as: "detail",
          // plate_province ใช้ในการ์ดของหน้าบันทึกข้อมูลบนมือถือ
          attributes: ["plate_no", "plate_province", "brand", "model", "orgid"],
          include: [
            {
              model: ChkForm,
              as: "form",
              // chk_forms ใหม่ไม่มีคอลัมน์ form_type แล้ว (ใช้ id/form_title แทน)
              attributes: ["id", "form_title"],
            },
            {
              // ฝ่ายปัจจุบันของรถ หน้าเว็บใช้ตัดสินว่ากดปุ่มได้ไหม (services/orgAccess.js)
              // และใช้ตัวย่อเขียนบนปุ่มที่กดไม่ได้ เช่น "เฉพาะฝ่าย อบค."
              ...vehicleOrgInclude,
            },
            vehicleUnitInclude,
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

    // owner = หน่วยงานและฝ่ายที่ใช้แสดงในตาราง (services/unitLabel.js)
    // สำเนาบนรอบตรวจใช้คำนวณแล้วตัดออก หน้าเว็บอ่านจาก owner ที่เดียว
    res.status(200).json(vehicles.map((row) => {
      const plan = row.toJSON();
      const owner = ownerOf(plan.detail, plan.inspections[0]);
      plan.inspections.forEach((i) => OWNER_SNAPSHOT_FIELDS.forEach((f) => delete i[f]));
      return { ...plan, owner };
    }));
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

    const denied = await checkPlanIds(req.user, [record.id]);
    if (denied) return sendForbidden(res, denied);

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

// แผนที่เริ่มตรวจแล้วในชุดที่ส่งมา ลบไม่ได้ เพราะมีผลตรวจอ้างถึงอยู่ (fk_inspections_plan)
// ดูจากรอบตรวจจริง ไม่ดูจาก statusid เพราะถ้ากดเริ่มตรวจแล้วพังกลางทาง
// อาจมีรอบตรวจแล้วแต่สถานะยังเป็น "รอตรวจ"
async function startedPlans(planIds) {
  return Chkplan.findAll({
    where: { id: planIds },
    attributes: ["id"],
    include: [
      { model: ChkInspection, as: "inspections", attributes: ["inspection_id"], required: true },
      { model: ChkVehicle, as: "detail", attributes: ["plate_no"] },
    ],
  });
}

// GET /plan/delete-permission
// หน้าแก้ไขแผนถามว่าผู้ใช้คนนี้ลบแผนได้ไหม และถ้าไม่ได้ให้แสดงข้อความอะไร
// (หน้าเว็บซ่อนปุ่มลบตาม role ใน store แต่ข้อความมาจากที่นี่ ชื่อและเบอร์ติดต่อจะได้อยู่ที่เดียว)
exports.deletePermission = (req, res) => {
  const allowed = canDeletePlans(req.user);
  res.json({ can_delete: allowed, message: allowed ? null : PLAN_DELETE_DENIED });
};

exports.deleteSelectedPlans = async (req, res) => {
  try {
    // ด่านจริงของกติกา "ลบได้เฉพาะ superadmin" หน้าเว็บแค่ซ่อนปุ่ม
    // role ในเบราว์เซอร์แก้เองได้ จึงต้องเช็กจาก session ที่นี่ก่อนทำอะไรทั้งหมด
    if (!canDeletePlans(req.user)) {
      return res.status(403).json({ message: PLAN_DELETE_DENIED, code: "SUPERADMIN_ONLY" });
    }

    // แปลงเป็นเลขล้วนก่อนใช้ทุกขั้น ตัวตรวจสิทธิ์กับคำสั่งลบจะได้ใช้รายการชุดเดียวกันแน่นอน
    const id = [].concat(req.query.id || []).map(Number).filter(Number.isInteger);
    if (id.length === 0) {
      return res
        .status(400)
        .json({ error: "No plans selected for deletion." });
    }

    // มีแผนของฝ่ายอื่นปนมาแม้คันเดียว ปฏิเสธทั้งชุด ไม่ลบบางส่วน
    const denied = await checkPlanIds(req.user, id);
    if (denied) {
      return res.status(403).json({
        message: "ไม่สามารถลบแผนตรวจสภาพยานพาหนะที่อยู่หน่วยงานภายในฝ่ายอื่นได้",
        code: denied.code,
        owner: denied.owner,
      });
    }

    // หน้าเว็บกันไม่ให้ติ๊กอยู่แล้ว เช็กซ้ำเผื่อมีคนกดเริ่มตรวจระหว่างที่เปิดหน้าค้างไว้
    const started = await startedPlans(id);
    if (started.length) {
      const plates = started.map((p) => p.detail?.plate_no || "ไม่มีทะเบียน");
      const more = plates.length > 5 ? ` และอีก ${plates.length - 5} คัน` : "";
      return res.status(409).json({
        message: `แผนที่เริ่มตรวจแล้วลบไม่ได้: ${plates.slice(0, 5).join(", ")}${more}`,
        code: "PLAN_STARTED",
        plan_ids: started.map((p) => p.id),
      });
    }

    await Chkplan.destroy({
      where: {
        id: id,
      },
    });

    res
      .status(200)
      .json({ message: "Selected plans deleted successfully." });
  } catch (error) {
    // มีคนกดเริ่มตรวจแทรกระหว่างเช็กกับลบพอดี ฐานข้อมูลกันไว้ให้ บอกสาเหตุให้ตรง
    if (error.name === "SequelizeForeignKeyConstraintError") {
      return res.status(409).json({
        message: "มีแผนที่เพิ่งเริ่มตรวจ จึงลบไม่ได้ กรุณาลองใหม่อีกครั้ง",
        code: "PLAN_STARTED",
      });
    }
    console.error("Error deleting plans:", error);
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

    const vehicles = await Chkplan.findAll({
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
      vehicles,
      count: vehicles.length,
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

    // สร้างแผนได้เฉพาะรถในฝ่ายตัวเอง ทั้งฝ่ายที่จะบันทึกเป็นเจ้าของแผน (org)
    // และรถทุกคันที่ส่งมา (กันยิงรหัสรถของฝ่ายอื่นปนมา)
    const notOwnOrg = req.user.role !== "superadmin" && String(org) !== String(req.user.orgid);
    const denied = notOwnOrg ? { code: "ORG_FORBIDDEN" } : await checkVehicleIds(req.user, vehicleIds);
    if (denied) {
      return res.status(403).json({
        message: "ไม่สามารถสร้างแผนตรวจสภาพยานพาหนะที่อยู่หน่วยงานภายในฝ่ายอื่นได้",
        code: denied.code,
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
