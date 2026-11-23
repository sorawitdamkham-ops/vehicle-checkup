// จัดการข้อมูลผู้ใช้งาน (เฉพาะผู้ดูแลระบบ)
// กฎการตรวจข้อมูลอยู่ที่ services/userRules.js เพื่อให้ตัวนำเข้ารายชื่อ (5.6) ใช้ร่วมกัน

const bcrypt = require("bcryptjs");
const { Op } = require("sequelize");
const {
  ChkUser,
  ChkOrganize,
  ChkOrgUnit,
  ChkUserYear,
  Inspector,
} = require("../models");
const {
  generateTempPassword,
  validateUser,
  toUserRow,
  validateAccessYear,
} = require("../services/userRules");
const { currentAccessYear } = require("../services/accessYear");

const includeRefs = [
  { model: ChkOrganize, as: "organization", attributes: ["costctr", "name", "abbr"] },
  {
    model: ChkOrgUnit,
    as: "unit",
    attributes: ["unit_id", "unit_type", "name", "abbr", "parent_unit_id"],
    include: [{ model: ChkOrgUnit, as: "parent", attributes: ["unit_id", "name", "abbr"] }],
  },
];

async function checkUnitBelongsToOrg(unitId, orgid) {
  if (!unitId) return null;

  const unit = await ChkOrgUnit.findByPk(unitId);
  if (!unit) return "ไม่พบกอง/แผนกที่เลือก";
  if (unit.orgid !== orgid) return "กอง/แผนกที่เลือกอยู่คนละฝ่ายกับที่ระบุ";

  return null;
}

// กันไม่ให้ผู้ดูแลระบบล็อกตัวเองออกจากระบบ หรือปิด superadmin คนสุดท้าย
async function guardSelfLockout(target, nextRow, actingUserId) {
  const isSelf = target.user_id === actingUserId;

  if (isSelf && nextRow.is_active === 0) {
    return "ปิดบัญชีของตัวเองไม่ได้";
  }

  if (isSelf && target.role === "superadmin" && nextRow.role !== "superadmin") {
    return "ลดสิทธิ์ของตัวเองจากผู้ดูแลระบบไม่ได้";
  }

  const losingSuperadmin =
    target.role === "superadmin" && (nextRow.role !== "superadmin" || nextRow.is_active === 0);

  if (losingSuperadmin) {
    const remaining = await ChkUser.count({
      where: {
        role: "superadmin",
        is_active: 1,
        user_id: { [Op.ne]: target.user_id },
      },
    });

    if (remaining === 0) return "ต้องเหลือผู้ดูแลระบบที่ใช้งานได้อย่างน้อย 1 คน";
  }

  return null;
}

// ───────────────────────────────────────────────────────────
// GET /users/manage?search=&orgid=&role=&is_active=&year=
exports.list = async (req, res) => {
  try {
    const where = {};

    if (req.query.orgid) where.orgid = String(req.query.orgid);
    if (req.query.role) where.role = String(req.query.role);
    if (req.query.is_active !== undefined && req.query.is_active !== "") {
      where.is_active = Number(req.query.is_active);
    }

    const search = String(req.query.search || "").trim();
    if (search) {
      where[Op.or] = [
        { usercode: { [Op.like]: `%${search}%` } },
        { name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { "$organization.abbr$": { [Op.like]: `%${search}%` } },
        { "$unit.abbr$": { [Op.like]: `%${search}%` } },
        { "$unit.parent.abbr$": { [Op.like]: `%${search}%` } },
      ];
      
    }

    // กรองเฉพาะคนที่มีสิทธิ์ใช้งานในปีที่เลือก
    // ต้องเช็คค่าว่างก่อน เพราะ Number("") = 0 ซึ่งเป็นจำนวนเต็ม
    // ถ้าไม่เช็คจะกลายเป็นกรองหาคนที่มีสิทธิ์ "ปี 0" แล้วไม่เจอใครเลย
    const include = [...includeRefs];
    const yearRaw = String(req.query.year || "").trim();
    const year = Number(yearRaw);

    if (yearRaw && Number.isInteger(year)) {
      include.push({
        model: ChkUserYear,
        as: "accessYears",
        attributes: [],
        where: { year },
        required: true,
      });
    }

    const users = await ChkUser.findAll({
      where,
      include,
      order: [["usercode", "ASC"]],
      // ไม่จำกัดจำนวน หน้าเว็บแบ่งหน้าเอง ถ้าใส่เพดานไว้คนที่เกินจะไม่อยู่ในหน้าไหนเลย
      subQuery: false,
    });

    return res.json({ users, count: users.length, current_year: currentAccessYear() });
  } catch (error) {
    console.error("user manage list error:", error);
    return res.status(500).json({ message: "โหลดรายชื่อผู้ใช้งานไม่สำเร็จ" });
  }
};

// GET /users/manage/options
exports.options = async (req, res) => {
  try {
    const divisions = await ChkOrganize.findAll({
      attributes: ["costctr", "name", "abbr", "status"],
      order: [["costctr", "ASC"]],
    });

    // ปีที่มีการให้สิทธิ์ไว้แล้ว ใช้เติม dropdown ตัวกรอง
    const years = await ChkUserYear.findAll({
      attributes: ["year"],
      group: ["year"],
      order: [["year", "DESC"]],
      raw: true,
    });

    return res.json({
      divisions,
      years: years.map((y) => y.year),
      current_year: currentAccessYear(),
    });
  } catch (error) {
    console.error("user options error:", error);
    return res.status(500).json({ message: "โหลดตัวเลือกไม่สำเร็จ" });
  }
};

// GET /users/manage/:user_id
exports.getOne = async (req, res) => {
  try {
    const user = await ChkUser.findByPk(req.params.user_id, { include: includeRefs });
    if (!user) return res.status(404).json({ message: "ไม่พบผู้ใช้งานนี้" });

    const years = await ChkUserYear.findAll({
      where: { user_id: user.user_id },
      attributes: ["year"],
      order: [["year", "DESC"]],
      raw: true,
    });

    const signCount = await Inspector.count({ where: { inspector_id: user.user_id } });

    return res.json({
      user,
      years: years.map((y) => y.year),
      sign_count: signCount,
      current_year: currentAccessYear(),
      locked: !!(user.locked_until && new Date(user.locked_until) > new Date()),
    });
  } catch (error) {
    console.error("user getOne error:", error);
    return res.status(500).json({ message: "โหลดข้อมูลผู้ใช้งานไม่สำเร็จ" });
  }
};

// POST /users/manage
exports.create = async (req, res) => {
  try {
    const body = req.body || {};

    const errors = validateUser(body, { isNew: true });
    if (errors.length) return res.status(400).json({ message: errors[0], errors });

    const row = toUserRow(body);

    const unitError = await checkUnitBelongsToOrg(row.unit_id, row.orgid);
    if (unitError) return res.status(400).json({ message: unitError });

    const duplicate = await ChkUser.findOne({ where: { usercode: row.usercode } });
    if (duplicate) {
      return res.status(409).json({ message: `มีรหัสพนักงาน ${row.usercode} อยู่แล้ว` });
    }

    const tempPassword = generateTempPassword();

    const user = await ChkUser.create({
      ...row,
      password_hash: await bcrypt.hash(tempPassword, 10),
      must_change_password: 1,
    });

    // ให้สิทธิ์ปีปัจจุบันไว้เลย ไม่งั้นสร้างเสร็จก็ยังล็อกอินไม่ได้
    const year = currentAccessYear();
    if (user.role !== "superadmin") {
      await ChkUserYear.create({ user_id: user.user_id, year, created_by: req.user.user_id });
    }

    return res.status(201).json({
      message: "เพิ่มผู้ใช้งานเรียบร้อย",
      user,
      temp_password: tempPassword,
      granted_year: user.role === "superadmin" ? null : year,
    });
  } catch (error) {
    console.error("user create error:", error);
    return res.status(500).json({ message: "เพิ่มผู้ใช้งานไม่สำเร็จ" });
  }
};

// PUT /users/manage/:user_id
exports.update = async (req, res) => {
  try {
    const user = await ChkUser.findByPk(req.params.user_id);
    if (!user) return res.status(404).json({ message: "ไม่พบผู้ใช้งานนี้" });

    const body = { ...req.body, user_id: user.user_id };

    const errors = validateUser(body, { isNew: false });
    if (errors.length) return res.status(400).json({ message: errors[0], errors });

    const row = toUserRow(body);

    const unitError = await checkUnitBelongsToOrg(row.unit_id, row.orgid);
    if (unitError) return res.status(400).json({ message: unitError });

    const duplicate = await ChkUser.findOne({
      where: { usercode: row.usercode, user_id: { [Op.ne]: user.user_id } },
    });
    if (duplicate) {
      return res.status(409).json({ message: `มีรหัสพนักงาน ${row.usercode} อยู่แล้ว` });
    }

    const guardError = await guardSelfLockout(user, row, req.user.user_id);
    if (guardError) return res.status(400).json({ message: guardError, code: "SELF_LOCKOUT" });

    await user.update(row);

    return res.json({ message: "แก้ไขผู้ใช้งานเรียบร้อย", user });
  } catch (error) {
    console.error("user update error:", error);
    return res.status(500).json({ message: "แก้ไขผู้ใช้งานไม่สำเร็จ" });
  }
};

// POST /users/manage/:user_id/reset-password
exports.resetPassword = async (req, res) => {
  try {
    const user = await ChkUser.findByPk(req.params.user_id);
    if (!user) return res.status(404).json({ message: "ไม่พบผู้ใช้งานนี้" });

    const tempPassword = generateTempPassword();

    await ChkUser.unscoped().update(
      {
        password_hash: await bcrypt.hash(tempPassword, 10),
        must_change_password: 1,
        failed_login_count: 0,
        locked_until: null,
        password_changed_at: new Date(),
      },
      { where: { user_id: user.user_id } },
    );

    return res.json({
      message: "ออกรหัสผ่านชั่วคราวใหม่เรียบร้อย",
      temp_password: tempPassword,
    });
  } catch (error) {
    console.error("reset password error:", error);
    return res.status(500).json({ message: "รีเซ็ตรหัสผ่านไม่สำเร็จ" });
  }
};

// POST /users/manage/:user_id/unlock
exports.unlock = async (req, res) => {
  try {
    const user = await ChkUser.findByPk(req.params.user_id);
    if (!user) return res.status(404).json({ message: "ไม่พบผู้ใช้งานนี้" });

    await ChkUser.unscoped().update(
      { failed_login_count: 0, locked_until: null },
      { where: { user_id: user.user_id } },
    );

    return res.json({ message: "ปลดล็อกบัญชีเรียบร้อย" });
  } catch (error) {
    console.error("unlock error:", error);
    return res.status(500).json({ message: "ปลดล็อกบัญชีไม่สำเร็จ" });
  }
};

// POST /users/manage/:user_id/years   body: { year }
exports.addYear = async (req, res) => {
  try {
    const user = await ChkUser.findByPk(req.params.user_id);
    if (!user) return res.status(404).json({ message: "ไม่พบผู้ใช้งานนี้" });

    const year = Number(req.body && req.body.year);
    const yearError = validateAccessYear(year);
    if (yearError) return res.status(400).json({ message: yearError });

    if (user.role === "superadmin") {
      return res.status(400).json({
        message: "ผู้ดูแลระบบใช้งานได้ทุกปีอยู่แล้ว ไม่ต้องให้สิทธิ์รายปี",
        code: "SUPERADMIN_NO_NEED",
      });
    }

    const [, created] = await ChkUserYear.findOrCreate({
      where: { user_id: user.user_id, year },
      defaults: { user_id: user.user_id, year, created_by: req.user.user_id },
    });

    if (!created) {
      return res.status(409).json({ message: `มีสิทธิ์ใช้งานปี ${year} อยู่แล้ว` });
    }

    return res.status(201).json({ message: `ให้สิทธิ์ใช้งานปี ${year} เรียบร้อย` });
  } catch (error) {
    console.error("add access year error:", error);
    return res.status(500).json({ message: "ให้สิทธิ์ใช้งานไม่สำเร็จ" });
  }
};

// DELETE /users/manage/:user_id/years/:year
exports.removeYear = async (req, res) => {
  try {
    const userId = Number(req.params.user_id);
    const year = Number(req.params.year);

    if (userId === req.user.user_id && year === currentAccessYear()) {
      return res.status(400).json({
        message: "ถอนสิทธิ์ใช้งานปีปัจจุบันของตัวเองไม่ได้",
        code: "SELF_LOCKOUT",
      });
    }

    const removed = await ChkUserYear.destroy({ where: { user_id: userId, year } });
    if (!removed) return res.status(404).json({ message: "ไม่พบสิทธิ์ใช้งานปีนี้" });

    return res.json({ message: `ถอนสิทธิ์ใช้งานปี ${year} เรียบร้อย` });
  } catch (error) {
    console.error("remove access year error:", error);
    return res.status(500).json({ message: "ถอนสิทธิ์ใช้งานไม่สำเร็จ" });
  }
};
