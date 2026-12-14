// จัดการข้อมูลหน่วยงาน (เฉพาะผู้ดูแลระบบ)
//
//   ฝ่าย  = chk_organize  (costctr เป็นรหัสหน่วยงานจริงของ กฟผ.)
//   กอง   = chk_orgunit   unit_type='กอง'  parent_unit_id = NULL  อยู่ใต้ฝ่าย
//   แผนก  = chk_orgunit   unit_type='แผนก' parent_unit_id = unit_id ของกอง
//                                          หรือ NULL = แผนกที่ขึ้นตรงกับฝ่าย ไม่มีกองคั่น
//
// ปกติแผนกอยู่ใต้กอง แต่ผังจริงของ กฟผ. มีแผนกที่ขึ้นตรงกับฝ่าย/ผช. ด้วย (migration 011)
// ฝ่ายที่มีแต่กองยังไม่มีแผนก หรือมีแต่แผนกขึ้นตรงไม่มีกอง ถือว่าปกติ
// กองมีหน่วยแม่ไม่ได้ (ฐานข้อมูลบังคับด้วย CHECK constraint chk_orgunit_parent_rule)
//
// ตัวย่อ (abbr) ใช้จับคู่ตอนนำเข้าข้อมูลรถ ซึ่งไฟล์ให้มาเป็นตัวย่อ ไม่ใช่รหัส

const {
  ChkOrganize,
  ChkOrgUnit,
  ChkUser,
  ChkVehicle,
  ChkCheckupplan,
} = require("../models");

const clean = (value) => String(value === undefined || value === null ? "" : value).trim();

// ตัวย่อห้ามซ้ำข้ามตาราง เพราะตอน import เราจับคู่จากตัวย่ออย่างเดียว
// ถ้าฝ่ายกับกองใช้ตัวย่อเดียวกันจะไม่รู้ว่าหมายถึงอันไหน
async function abbrTaken(abbr, { exceptCostctr, exceptUnitId } = {}) {
  if (!abbr) return null;

  const org = await ChkOrganize.findOne({ where: { abbr } });
  if (org && org.costctr !== exceptCostctr) {
    return `ตัวย่อ ${abbr} ถูกใช้โดยฝ่าย ${org.name} แล้ว`;
  }

  const unit = await ChkOrgUnit.findOne({ where: { abbr } });
  if (unit && unit.unit_id !== exceptUnitId) {
    return `ตัวย่อ ${abbr} ถูกใช้โดย${unit.unit_type} ${unit.name} แล้ว`;
  }

  return null;
}

// ───────────────────────────────────────────────────────────
// GET /org/tree  ผังหน่วยงานทั้งหมด ฝ่าย > กอง > แผนก
exports.tree = async (req, res) => {
  try {
    const divisions = await ChkOrganize.findAll({ order: [["costctr", "ASC"]] });
    const units = await ChkOrgUnit.findAll({ order: [["name", "ASC"]] });

    // นับการใช้งานไว้บอกหน้าเว็บว่าลบได้ไหม
    const [userRows, vehicleRows, planRows, vehicleUnitRows, userUnitRows] = await Promise.all([
      ChkUser.findAll({ attributes: ["orgid"], raw: true }),
      ChkVehicle.findAll({ attributes: ["orgid", "unit_id"], raw: true }),
      ChkCheckupplan.findAll({ attributes: ["orgid"], raw: true }),
      ChkVehicle.findAll({ attributes: ["unit_id"], raw: true }),
      ChkUser.findAll({ attributes: ["unit_id"], raw: true }),
    ]);

    const countBy = (rows, key) => {
      const map = {};
      rows.forEach((row) => {
        const value = row[key];
        if (value === null || value === undefined) return;
        map[value] = (map[value] || 0) + 1;
      });
      return map;
    };

    const usersByOrg = countBy(userRows, "orgid");
    const vehiclesByOrg = countBy(vehicleRows, "orgid");
    const plansByOrg = countBy(planRows, "orgid");
    const vehiclesByUnit = countBy(vehicleUnitRows, "unit_id");
    const usersByUnit = countBy(userUnitRows, "unit_id");

    const unitJson = (unit) => ({
      unit_id: unit.unit_id,
      orgid: unit.orgid,
      parent_unit_id: unit.parent_unit_id,
      unit_type: unit.unit_type,
      name: unit.name,
      abbr: unit.abbr,
      status: unit.status,
      in_use: (vehiclesByUnit[unit.unit_id] || 0) + (usersByUnit[unit.unit_id] || 0),
    });

    const result = divisions.map((division) => {
      const sections = units
        .filter((u) => u.orgid === division.costctr && u.unit_type === "กอง")
        .map((section) => ({
          ...unitJson(section),
          departments: units
            .filter((u) => u.parent_unit_id === section.unit_id)
            .map(unitJson),
        }));

      // แผนกที่ขึ้นตรงกับฝ่าย ไม่มีกองคั่น
      const departments = units
        .filter((u) => u.orgid === division.costctr && u.unit_type === "แผนก" && u.parent_unit_id === null)
        .map(unitJson);

      return {
        costctr: division.costctr,
        name: division.name,
        abbr: division.abbr,
        status: division.status,
        in_use:
          (usersByOrg[division.costctr] || 0) +
          (vehiclesByOrg[division.costctr] || 0) +
          (plansByOrg[division.costctr] || 0),
        sections,
        departments,
      };
    });

    return res.json({ divisions: result });
  } catch (error) {
    console.error("org tree error:", error);
    return res.status(500).json({ message: "โหลดผังหน่วยงานไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /org/divisions   เพิ่มฝ่าย
exports.createDivision = async (req, res) => {
  try {
    const costctr = clean(req.body.costctr);
    const name = clean(req.body.name);
    const abbr = clean(req.body.abbr);

    if (!costctr) return res.status(400).json({ message: "กรุณากรอกรหัสหน่วยงาน" });
    if (costctr.length > 8) {
      return res.status(400).json({ message: "รหัสหน่วยงานยาวได้ไม่เกิน 8 ตัวอักษร" });
    }
    if (!name) return res.status(400).json({ message: "กรุณากรอกชื่อฝ่าย" });

    const duplicate = await ChkOrganize.findByPk(costctr);
    if (duplicate) {
      return res.status(409).json({ message: `มีรหัสหน่วยงาน ${costctr} อยู่แล้ว` });
    }

    const abbrError = await abbrTaken(abbr);
    if (abbrError) return res.status(409).json({ message: abbrError });

    const division = await ChkOrganize.create({
      costctr,
      name,
      abbr: abbr || null,
      status: req.body.status === 0 ? 0 : 1,
    });

    return res.status(201).json({ message: "เพิ่มฝ่ายเรียบร้อย", division });
  } catch (error) {
    console.error("create division error:", error);
    return res.status(500).json({ message: "เพิ่มฝ่ายไม่สำเร็จ" });
  }
};

// PUT /org/divisions/:costctr   แก้ชื่อ/ตัวย่อ/สถานะ (รหัสหน่วยงานแก้ไม่ได้ เพราะเป็น FK)
exports.updateDivision = async (req, res) => {
  try {
    const division = await ChkOrganize.findByPk(req.params.costctr);
    if (!division) return res.status(404).json({ message: "ไม่พบฝ่ายนี้" });

    const name = clean(req.body.name);
    const abbr = clean(req.body.abbr);

    if (!name) return res.status(400).json({ message: "กรุณากรอกชื่อฝ่าย" });

    const abbrError = await abbrTaken(abbr, { exceptCostctr: division.costctr });
    if (abbrError) return res.status(409).json({ message: abbrError });

    await division.update({
      name,
      abbr: abbr || null,
      status: req.body.status === 0 ? 0 : 1,
    });

    return res.json({ message: "แก้ไขฝ่ายเรียบร้อย", division });
  } catch (error) {
    console.error("update division error:", error);
    return res.status(500).json({ message: "แก้ไขฝ่ายไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /org/units   เพิ่มกองหรือแผนก
exports.createUnit = async (req, res) => {
  try {
    const name = clean(req.body.name);
    const abbr = clean(req.body.abbr);
    const unitType = clean(req.body.unit_type);
    const orgid = clean(req.body.orgid);
    const parentUnitId = req.body.parent_unit_id ? Number(req.body.parent_unit_id) : null;

    if (!["กอง", "แผนก"].includes(unitType)) {
      return res.status(400).json({ message: "ประเภทหน่วยงานต้องเป็น กอง หรือ แผนก" });
    }
    if (!name) return res.status(400).json({ message: `กรุณากรอกชื่อ${unitType}` });

    const division = await ChkOrganize.findByPk(orgid);
    if (!division) return res.status(400).json({ message: "ไม่พบฝ่ายที่เลือก" });

    // แผนกที่ไม่ส่งกองมา = ขึ้นตรงกับฝ่าย
    if (parentUnitId) {
      const parent = await ChkOrgUnit.findByPk(parentUnitId);
      if (!parent) return res.status(400).json({ message: "ไม่พบกองที่เลือก" });
      if (parent.unit_type !== "กอง") {
        return res.status(400).json({ message: "หน่วยงานแม่ต้องเป็นกอง" });
      }
      if (parent.orgid !== orgid) {
        return res.status(400).json({ message: "กองที่เลือกอยู่คนละฝ่ายกับที่ระบุ" });
      }
    }

    const abbrError = await abbrTaken(abbr);
    if (abbrError) return res.status(409).json({ message: abbrError });

    const duplicate = await ChkOrgUnit.findOne({
      where: { orgid, parent_unit_id: parentUnitId, name },
    });
    if (duplicate) {
      // บอกประเภทของตัวที่ซ้ำ ไม่ใช่ของตัวที่กำลังเพิ่ม เพราะกองกับแผนกที่ขึ้นตรงอยู่ชั้นเดียวกัน ชื่อชนกันได้
      return res.status(409).json({ message: `มี${duplicate.unit_type} "${name}" อยู่ในที่เดียวกันแล้ว` });
    }

    const unit = await ChkOrgUnit.create({
      orgid,
      parent_unit_id: unitType === "กอง" ? null : parentUnitId,
      unit_type: unitType,
      name,
      abbr: abbr || null,
      status: req.body.status === 0 ? 0 : 1,
    });

    return res.status(201).json({ message: `เพิ่ม${unitType}เรียบร้อย`, unit });
  } catch (error) {
    console.error("create unit error:", error);
    return res.status(500).json({ message: "เพิ่มหน่วยงานไม่สำเร็จ" });
  }
};

// PUT /org/units/:unit_id
exports.updateUnit = async (req, res) => {
  try {
    const unit = await ChkOrgUnit.findByPk(req.params.unit_id);
    if (!unit) return res.status(404).json({ message: "ไม่พบหน่วยงานนี้" });

    const name = clean(req.body.name);
    const abbr = clean(req.body.abbr);

    if (!name) return res.status(400).json({ message: "กรุณากรอกชื่อหน่วยงาน" });

    const abbrError = await abbrTaken(abbr, { exceptUnitId: unit.unit_id });
    if (abbrError) return res.status(409).json({ message: abbrError });

    await unit.update({
      name,
      abbr: abbr || null,
      status: req.body.status === 0 ? 0 : 1,
    });

    return res.json({ message: "แก้ไขหน่วยงานเรียบร้อย", unit });
  } catch (error) {
    console.error("update unit error:", error);
    return res.status(500).json({ message: "แก้ไขหน่วยงานไม่สำเร็จ" });
  }
};

// DELETE /org/units/:unit_id
// ลบได้เฉพาะหน่วยงานที่ยังไม่มีใครอ้างถึง ถ้ามีคนใช้อยู่ให้ปิดการใช้งานแทน
exports.deleteUnit = async (req, res) => {
  try {
    const unit = await ChkOrgUnit.findByPk(req.params.unit_id);
    if (!unit) return res.status(404).json({ message: "ไม่พบหน่วยงานนี้" });

    const children = await ChkOrgUnit.count({ where: { parent_unit_id: unit.unit_id } });
    if (children > 0) {
      return res.status(409).json({
        message: `ลบไม่ได้ ${unit.name} ยังมีแผนกอยู่ข้างใน ${children} แผนก`,
      });
    }

    const [vehicles, users] = await Promise.all([
      ChkVehicle.count({ where: { unit_id: unit.unit_id } }),
      ChkUser.count({ where: { unit_id: unit.unit_id } }),
    ]);

    if (vehicles > 0 || users > 0) {
      return res.status(409).json({
        message:
          `ลบไม่ได้ มียานพาหนะ ${vehicles} คัน และผู้ใช้ ${users} คน สังกัด${unit.unit_type}นี้อยู่ ` +
          "ให้ปิดการใช้งานแทน",
        code: "IN_USE",
      });
    }

    await unit.destroy();

    return res.json({ message: `ลบ${unit.unit_type}เรียบร้อย` });
  } catch (error) {
    console.error("delete unit error:", error);
    return res.status(500).json({ message: "ลบหน่วยงานไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// GET /org/units?orgid=O0002&type=กอง
// ใช้เติม dropdown ในหน้าจัดการรถและผู้ใช้
exports.listUnits = async (req, res) => {
  try {
    const where = { status: 1 };

    if (req.query.orgid) where.orgid = String(req.query.orgid);
    if (["กอง", "แผนก"].includes(req.query.type)) where.unit_type = req.query.type;
    if (req.query.parent_unit_id) where.parent_unit_id = Number(req.query.parent_unit_id);

    const units = await ChkOrgUnit.findAll({
      where,
      attributes: ["unit_id", "orgid", "parent_unit_id", "unit_type", "name", "abbr", "costctr"],
      order: [
        ["unit_type", "ASC"],
        ["name", "ASC"],
      ],
    });

    return res.json(units);
  } catch (error) {
    console.error("list units error:", error);
    return res.status(500).json({ message: "โหลดรายการหน่วยงานย่อยไม่สำเร็จ" });
  }
};

// เผื่อใช้ภายหลัง: หาฝ่ายจากตัวย่อ (ตัว import จะเรียกใช้)
exports.findByAbbr = async (abbr) => {
  const value = clean(abbr);
  if (!value) return null;

  const division = await ChkOrganize.findOne({ where: { abbr: value } });
  if (division) return { level: "ฝ่าย", orgid: division.costctr, unit_id: null };

  const unit = await ChkOrgUnit.findOne({ where: { abbr: value } });
  if (unit) return { level: unit.unit_type, orgid: unit.orgid, unit_id: unit.unit_id };

  return null;
};
