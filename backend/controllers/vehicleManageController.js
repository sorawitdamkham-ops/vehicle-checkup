// จัดการข้อมูลยานพาหนะ (เฉพาะผู้ดูแลระบบ)
// กฎการตรวจและการแปลงข้อมูลอยู่ที่ services/vehicleRules.js
// เพื่อให้ตัวนำเข้า Excel ในข้อ 5.5 ใช้กฎชุดเดียวกัน

const { Op } = require("sequelize");
const {
  ChkVehicle,
  ChkOrganize,
  ChkOrgUnit,
  ChkForm,
} = require("../models");
const {
  guessFormId,
  validateVehicle,
  toVehicleRow,
  VEHICLE_TYPE_SUGGESTIONS,
  VEHICLE_COLOR_SUGGESTIONS,
} = require("../services/vehicleRules");
const { historyCount } = require("../services/vehicleHistory");

const includeRefs = [
  { model: ChkOrganize, as: "organization", attributes: ["costctr", "name", "abbr"] },
  {
    model: ChkOrgUnit,
    as: "unit",
    attributes: ["unit_id", "unit_type", "name", "abbr", "parent_unit_id"],
    include: [{ model: ChkOrgUnit, as: "parent", attributes: ["unit_id", "name", "abbr"] }],
  },
  { model: ChkForm, as: "form", attributes: ["id", "form_title"] },
];

// ตรวจว่าหน่วยย่อยที่เลือกอยู่ในฝ่ายที่เลือกจริง กันข้อมูลขัดกัน
async function checkUnitBelongsToOrg(unitId, orgid) {
  if (!unitId) return null;

  const unit = await ChkOrgUnit.findByPk(unitId);
  if (!unit) return "ไม่พบกอง/แผนกที่เลือก";
  if (unit.orgid !== orgid) return "กอง/แผนกที่เลือกอยู่คนละฝ่ายกับที่ระบุ";

  return null;
}

// ───────────────────────────────────────────────────────────
// GET /vehicles/manage?search=&orgid=&form_id=&status=
exports.list = async (req, res) => {
  try {
    const where = {};

    if (req.query.orgid) where.orgid = String(req.query.orgid);
    if (req.query.form_id) where.form_id = Number(req.query.form_id);
    if (req.query.status) where.status = Number(req.query.status);

    const search = String(req.query.search || "").trim();
    if (search) {
      where[Op.or] = [
        { plate_no: { [Op.like]: `%${search}%` } },
        { asset_no: { [Op.like]: `%${search}%` } },
        { brand: { [Op.like]: `%${search}%` } },
        { vehicle_type: { [Op.like]: `%${search}%` } },
        { chassis_no: { [Op.like]: `%${search}%` } },
        { engine_no: { [Op.like]: `%${search}%` } },
        { "$organization.abbr$": { [Op.like]: `%${search}%` } },
        { "$unit.abbr$": { [Op.like]: `%${search}%` } },
        { "$unit.parent.abbr$": { [Op.like]: `%${search}%` } },
      ];
    }

    const vehicles = await ChkVehicle.findAll({
      where,
      include: includeRefs,
      order: [
        ["orgid", "ASC"],
        ["asset_no", "ASC"],
        ["plate_no", "ASC"],
      ],
      // ไม่จำกัดจำนวน หน้าเว็บแบ่งหน้าเอง ถ้าใส่เพดานไว้คันที่เกินจะไม่อยู่ในหน้าไหนเลย
    });

    return res.json({ vehicles, count: vehicles.length });
  } catch (error) {
    console.error("vehicle manage list error:", error);
    return res.status(500).json({ message: "โหลดรายการยานพาหนะไม่สำเร็จ" });
  }
};

// GET /vehicles/manage/options  ข้อมูลที่ฟอร์มต้องใช้ (ฝ่าย แบบตรวจ ตัวเลือกประเภทรถ)
exports.options = async (req, res) => {
  try {
    const [divisions, forms] = await Promise.all([
      ChkOrganize.findAll({
        attributes: ["costctr", "name", "abbr", "status"],
        order: [["costctr", "ASC"]],
      }),
      ChkForm.findAll({ attributes: ["id", "form_title"], order: [["id", "ASC"]] }),
    ]);

    return res.json({
      divisions,
      forms,
      vehicle_types: VEHICLE_TYPE_SUGGESTIONS,
      vehicle_colors: VEHICLE_COLOR_SUGGESTIONS,
    });
  } catch (error) {
    console.error("vehicle options error:", error);
    return res.status(500).json({ message: "โหลดตัวเลือกไม่สำเร็จ" });
  }
};

// GET /vehicles/manage/:vehicle_id
exports.getOne = async (req, res) => {
  try {
    const vehicle = await ChkVehicle.findByPk(req.params.vehicle_id, { include: includeRefs });
    if (!vehicle) return res.status(404).json({ message: "ไม่พบยานพาหนะนี้" });

    // จำนวนปีที่ปิดงานแล้ว (ปุ่ม "ประวัติการตรวจ (N ปี)") นับแบบเดียวกับหน้าต่างประวัติ
    return res.json({ vehicle, history_count: await historyCount(vehicle.vehicle_id) });
  } catch (error) {
    console.error("vehicle getOne error:", error);
    return res.status(500).json({ message: "โหลดข้อมูลยานพาหนะไม่สำเร็จ" });
  }
};

// POST /vehicles/manage
exports.create = async (req, res) => {
  try {
    const body = req.body || {};

    const errors = validateVehicle(body, { isNew: true });
    if (errors.length) return res.status(400).json({ message: errors[0], errors });

    const row = toVehicleRow(body);

    const unitError = await checkUnitBelongsToOrg(row.unit_id, row.orgid);
    if (unitError) return res.status(400).json({ message: unitError });

    // ทะเบียน + จังหวัด ห้ามซ้ำ (unique ในตารางด้วย ตรวจก่อนเพื่อให้ข้อความอ่านรู้เรื่อง)
    const duplicatePlate = await ChkVehicle.findOne({
      where: { plate_no: row.plate_no, plate_province: row.plate_province },
    });
    if (duplicatePlate) {
      return res.status(409).json({
        message: `มีทะเบียน ${row.plate_no} ${row.plate_province} อยู่แล้ว`,
      });
    }

    const duplicateChassis = await ChkVehicle.findOne({ where: { chassis_no: row.chassis_no } });
    if (duplicateChassis) {
      return res.status(409).json({ message: `มีหมายเลขคัสซี ${row.chassis_no} อยู่แล้ว` });
    }

    if (row.asset_no) {
      const duplicateAsset = await ChkVehicle.findOne({ where: { asset_no: row.asset_no } });
      if (duplicateAsset) {
        return res.status(409).json({ message: `มีเลข กฟผ. ${row.asset_no} อยู่แล้ว` });
      }
    }

    const vehicle = await ChkVehicle.create(row);

    return res.status(201).json({ message: "เพิ่มยานพาหนะเรียบร้อย", vehicle });
  } catch (error) {
    console.error("vehicle create error:", error);
    return res.status(500).json({ message: "เพิ่มยานพาหนะไม่สำเร็จ" });
  }
};

// PUT /vehicles/manage/:vehicle_id
exports.update = async (req, res) => {
  try {
    const vehicle = await ChkVehicle.findByPk(req.params.vehicle_id);
    if (!vehicle) return res.status(404).json({ message: "ไม่พบยานพาหนะนี้" });

    const body = { ...req.body, vehicle_id: vehicle.vehicle_id };

    const errors = validateVehicle(body, { isNew: false });
    if (errors.length) return res.status(400).json({ message: errors[0], errors });

    const row = toVehicleRow(body);

    const unitError = await checkUnitBelongsToOrg(row.unit_id, row.orgid);
    if (unitError) return res.status(400).json({ message: unitError });

    const duplicatePlate = await ChkVehicle.findOne({
      where: {
        plate_no: row.plate_no,
        plate_province: row.plate_province,
        vehicle_id: { [Op.ne]: vehicle.vehicle_id },
      },
    });
    if (duplicatePlate) {
      return res.status(409).json({
        message: `มีทะเบียน ${row.plate_no} ${row.plate_province} อยู่แล้ว`,
      });
    }

    const duplicateChassis = await ChkVehicle.findOne({
      where: { chassis_no: row.chassis_no, vehicle_id: { [Op.ne]: vehicle.vehicle_id } },
    });
    if (duplicateChassis) {
      return res.status(409).json({ message: `มีหมายเลขคัสซี ${row.chassis_no} อยู่แล้ว` });
    }

    if (row.asset_no) {
      const duplicateAsset = await ChkVehicle.findOne({
        where: { asset_no: row.asset_no, vehicle_id: { [Op.ne]: vehicle.vehicle_id } },
      });
      if (duplicateAsset) {
        return res.status(409).json({ message: `มีเลข กฟผ. ${row.asset_no} อยู่แล้ว` });
      }
    }

    await vehicle.update(row);

    return res.json({ message: "แก้ไขยานพาหนะเรียบร้อย", vehicle });
  } catch (error) {
    console.error("vehicle update error:", error);
    return res.status(500).json({ message: "แก้ไขยานพาหนะไม่สำเร็จ" });
  }
};

// GET /vehicles/manage/guess-form?asset_no=02-3066
// ให้หน้าเว็บเรียกตอนผู้ใช้พิมพ์เลข กฟผ. เพื่อเดาแบบตรวจให้
exports.guessForm = async (req, res) => {
  const formId = guessFormId(req.query.asset_no);
  return res.json({ form_id: formId });
};
