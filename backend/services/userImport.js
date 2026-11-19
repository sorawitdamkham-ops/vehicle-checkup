// นำเข้ารายชื่อผู้ใช้งานจากไฟล์ Excel (เมนูนำเข้าข้อมูล แท็บ "ผู้ใช้งาน")
//
// รูปแบบไฟล์: ชีตแรก หัวตาราง 1 แถว (แถว 1) ข้อมูลเริ่มแถว 2
// หาคอลัมน์จาก "ชื่อหัวตาราง" ไม่ล็อกตำแหน่ง สลับลำดับหรือเพิ่มคอลัมน์อื่นได้
// ถ้าชื่อหัวตารางในไฟล์จริงเปลี่ยน แก้ที่ HEADERS จุดเดียว
//
// สังกัดกรอกเป็น "ตัวย่อ" 3 ช่อง: ฝ่าย/ผช./สายงาน | กอง | แผนก
//   ระบบใช้ช่องที่เล็กที่สุดที่กรอก (แผนก > กอง > ฝ่าย) แล้วตรวจว่าช่องที่ใหญ่กว่าเป็นหน่วยแม่จริง
//   คนที่สังกัดสูงกว่าฝ่าย (ผช. / สายงาน) ใส่ตัวย่อนั้นในช่องแรก แล้วเว้นกอง/แผนก
//
// จับคู่กับผู้ใช้เดิมด้วยรหัสพนักงาน
//   ไม่มีในระบบ  -> เพิ่มใหม่ (ไม่มีรหัสผ่าน ผู้ใช้ตั้งเองผ่าน "สร้างรหัสผ่านครั้งแรก" ด้วย OTP ทางอีเมล)
//   มีอยู่แล้ว   -> เทียบทีละช่อง เขียนเฉพาะช่องที่เปลี่ยน เหมือนเดิมทุกช่องไม่แตะ
//   ไม่อยู่ในไฟล์ -> ไม่ลบ ไม่ปิดบัญชี (ชื่อผูกกับการลงนาม/อนุมัติในงานเก่า)
// ไม่แตะรหัสผ่าน สถานะล็อก และสถานะเปิด/ปิดบัญชีของผู้ใช้เดิมเด็ดขาด
//
// สิทธิ์ (role) จากคอลัมน์ "สิทธิ์การใช้งาน" รับ admin / superadmin (ไม่สนตัวพิมพ์และช่องว่าง)
//   คำที่ไม่รู้จัก -> ข้ามแถว ไม่เดาให้
//   หน้าตรวจไฟล์แสดงรายชื่อที่ "จะได้" และ "จะเสีย" สิทธิ์ superadmin แยกให้เห็นชัด
//   คนที่กดนำเข้าลดสิทธิ์ตัวเองไม่ได้ และต้องเหลือ superadmin ที่ใช้งานได้อย่างน้อย 1 คน
//
// สิทธิ์ใช้งานรายปี: ทุกคนในไฟล์ได้สิทธิ์ของ "ปีที่เลือกบนหน้าเว็บ" (chk_user_year)
//   คนที่ไม่อยู่ในไฟล์ปีใหม่ จะหมดสิทธิ์ไปเองเมื่อขึ้นปีใหม่ ไม่ต้องลบใคร
const ExcelJS = require("exceljs");
const sequelize = require("../config/database");
const { ChkUser, ChkOrganize, ChkOrgUnit, ChkUserYear } = require("../models");
const { validateUser, isValidEmail } = require("./userRules");

const HEADER_ROW = 1;

// ชื่อหัวตารางที่รับได้ของแต่ละช่อง (ตัวแรกคือชื่อหลัก)
const HEADERS = {
  usercode: ["รหัสพนักงาน"],
  name: ["ชื่อ-สกุล", "ชื่อ - สกุล", "ชื่อสกุล"],
  email: ["อีเมล", "email", "e-mail"],
  org: ["ฝ่าย/ผช./สายงาน", "ฝ่าย"],
  section: ["กอง"],
  department: ["แผนก"],
  position: ["ตำแหน่ง"],
  tel: ["เบอร์มือถือ", "เบอร์โทร", "โทรศัพท์"],
  role: ["สิทธิ์การใช้งาน", "สิทธิ์"],
};
const REQUIRED = ["usercode", "name", "org", "role"];

const norm = (v) => String(v ?? "").replace(/\s+/g, "").toLowerCase();

function cellText(row, col) {
  if (!col) return "";
  const v = row.getCell(col).value;
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if (typeof v.text === "string") return v.text.trim();
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join("").trim();
    if (v.result !== undefined) return String(v.result).trim();
  }
  return String(v).trim();
}

// ---------- อ่านไฟล์ ----------
async function readSheet(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("ไม่พบชีตในไฟล์");

  // หาคอลัมน์จากชื่อหัวตาราง
  const header = ws.getRow(HEADER_ROW);
  const col = {};
  header.eachCell((cell, c) => {
    const text = norm(cellText(header, c));
    Object.entries(HEADERS).forEach(([key, names]) => {
      if (!col[key] && names.some((n) => norm(n) === text)) col[key] = c;
    });
  });
  const missing = REQUIRED.filter((k) => !col[k]).map((k) => HEADERS[k][0]);
  if (missing.length) {
    const err = new Error(`ไม่พบคอลัมน์ ${missing.map((m) => `"${m}"`).join(", ")} ในแถวหัวตาราง (แถว ${HEADER_ROW})`);
    err.userFacing = true;
    throw err;
  }

  const rows = [];
  for (let r = HEADER_ROW + 1; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const item = { excelRow: r };
    Object.keys(HEADERS).forEach((k) => { item[k] = cellText(row, col[k]); });
    // แถวว่างทั้งแถว (ไม่มีรหัสและชื่อ) = ท้ายตาราง ข้าม
    if (item.usercode || item.name) rows.push(item);
  }
  return { sheetName: ws.name, totalRows: ws.rowCount, rows };
}

// ---------- ดัชนีหน่วยงาน (ตัวย่อ -> หน่วย) ----------
async function loadOrgIndex() {
  const orgs = await ChkOrganize.findAll({ attributes: ["costctr", "abbr", "name"] });
  const units = await ChkOrgUnit.findAll({ attributes: ["unit_id", "orgid", "abbr", "unit_type", "parent_unit_id"] });
  const orgByAbbr = new Map(orgs.filter((o) => o.abbr).map((o) => [norm(o.abbr), o]));
  const unitByAbbr = new Map(units.filter((u) => u.abbr).map((u) => [norm(u.abbr), u]));
  const unitById = new Map(units.map((u) => [u.unit_id, u]));
  const orgByCode = new Map(orgs.map((o) => [o.costctr, o]));
  return { orgByAbbr, unitByAbbr, unitById, orgByCode };
}

// ตัวย่อ 3 ช่อง -> { orgid, unit_id } หรือ { error }
function resolveOrg(row, idx) {
  const org = row.org ? idx.orgByAbbr.get(norm(row.org)) : null;
  if (row.org && !org) return { error: `ไม่พบฝ่าย/ผช./สายงาน "${row.org}"` };

  const sec = row.section ? idx.unitByAbbr.get(norm(row.section)) : null;
  if (row.section && (!sec || sec.unit_type !== "กอง")) return { error: `ไม่พบกอง "${row.section}"` };

  const dep = row.department ? idx.unitByAbbr.get(norm(row.department)) : null;
  if (row.department && (!dep || dep.unit_type !== "แผนก")) return { error: `ไม่พบแผนก "${row.department}"` };

  // ช่องที่ใหญ่กว่าต้องเป็นหน่วยแม่ของช่องที่เล็กกว่า
  if (dep && sec && dep.parent_unit_id !== sec.unit_id) {
    return { error: `แผนก "${row.department}" ไม่ได้อยู่ใต้กอง "${row.section}"` };
  }
  const smallest = dep || sec;
  if (smallest && org && smallest.orgid !== org.costctr) {
    return { error: `"${row.department || row.section}" ไม่ได้อยู่ใต้ "${row.org}"` };
  }
  if (!org && !smallest) return { error: "ไม่ได้กรอกสังกัด" };

  return { orgid: smallest ? smallest.orgid : org.costctr, unit_id: smallest ? smallest.unit_id : null };
}

// "superadmin" / " SuperAdmin " -> superadmin, คำอื่น -> null
function parseRole(v) {
  const r = norm(v);
  if (r === "superadmin") return "superadmin";
  if (r === "admin") return "admin";
  return null;
}

const FIELD_LABEL = {
  name: "ชื่อ-สกุล",
  email: "อีเมล",
  position: "ตำแหน่ง",
  tel: "เบอร์มือถือ",
  orgid: "ฝ่าย",
  unit_id: "กอง/แผนก",
  role: "สิทธิ์",
};
const COMPARE = Object.keys(FIELD_LABEL);
const same = (a, b) => String(a ?? "") === String(b ?? "");

// ---------- วางแผน (ยังไม่เขียน) ----------
// actingUserId = คนที่กดนำเข้า (กันลดสิทธิ์ตัวเอง)
function buildPlan(rows, idx, existing, { actingUserId, year, yearUserIds }) {
  const byCode = new Map(existing.map((u) => [u.usercode, u]));
  const notes = {
    invalid: [], // ข้อมูลไม่ผ่าน -> ข้ามแถว
    unknownOrg: [], // สังกัดหาไม่เจอ/ไม่ตรงกัน -> ข้ามแถว
    unknownRole: [], // สิทธิ์ไม่ใช่ admin/superadmin -> ข้ามแถว
    duplicateInFile: [], // รหัสซ้ำในไฟล์ -> ใช้แถวแรก
    noEmail: [], // คนใหม่ไม่มีอีเมล -> ตั้งรหัสผ่านเองไม่ได้ (ยังนำเข้า)
    inactive: [], // บัญชีถูกปิดอยู่ -> ไม่เปิดให้เอง (ยังอัปเดตข้อมูล)
    selfDemote: [], // คนที่กดนำเข้าลดสิทธิ์ตัวเองไม่ได้ -> คงสิทธิ์เดิม
  };
  const seen = new Map();
  const inserts = [];
  const updates = [];
  const unchanged = [];

  rows.forEach((row) => {
    const usercode = String(row.usercode || "").trim();
    const brief = { excelRow: row.excelRow, usercode, name: row.name };

    if (seen.has(usercode) && usercode) {
      notes.duplicateInFile.push({ ...brief, firstRow: seen.get(usercode) });
      return;
    }
    if (usercode) seen.set(usercode, row.excelRow);

    const role = parseRole(row.role);
    if (!role) {
      notes.unknownRole.push({ ...brief, value: row.role || "(ว่าง)" });
      return;
    }

    const org = resolveOrg(row, idx);
    if (org.error) {
      notes.unknownOrg.push({ ...brief, detail: org.error });
      return;
    }

    const data = {
      usercode,
      name: String(row.name || "").trim(),
      email: String(row.email || "").trim() || null,
      position: String(row.position || "").trim() || null,
      tel: String(row.tel || "").trim() || null,
      orgid: org.orgid,
      unit_id: org.unit_id,
      role,
    };
    const errors = validateUser(data);
    if (!isValidEmail(data.email)) errors.push("รูปแบบอีเมลไม่ถูกต้อง");
    if (errors.length) {
      notes.invalid.push({ ...brief, errors: [...new Set(errors)] });
      return;
    }

    const current = byCode.get(usercode);
    if (!current) {
      if (!data.email) notes.noEmail.push(brief);
      inserts.push({ data });
      return;
    }

    // คนที่กดนำเข้าลดสิทธิ์ตัวเองไม่ได้ (กันไม่ให้หลุดจากหน้าจัดการ)
    if (current.user_id === actingUserId && current.role === "superadmin" && role !== "superadmin") {
      notes.selfDemote.push(brief);
      data.role = "superadmin";
    }
    if (!current.is_active) notes.inactive.push(brief);

    const changes = COMPARE
      .filter((f) => !same(current[f], data[f]))
      .map((f) => ({ field: f, label: FIELD_LABEL[f], before: current[f] ?? null, after: data[f] ?? null }));
    const needsYear = year && !yearUserIds.has(current.user_id);

    if (!changes.length) {
      unchanged.push({ user_id: current.user_id, needsYear });
      return;
    }
    const patch = Object.fromEntries(changes.map((c) => [c.field, data[c.field]]));
    updates.push({ user_id: current.user_id, usercode, name: data.name, patch, changes, needsYear, before: current });
  });

  // รายชื่อที่ได้/เสียสิทธิ์ superadmin ให้เห็นชัดก่อนยืนยัน
  const gainSuper = [
    ...inserts.filter((i) => i.data.role === "superadmin").map((i) => ({ usercode: i.data.usercode, name: i.data.name, isNew: true })),
    ...updates.filter((u) => u.patch.role === "superadmin").map((u) => ({ usercode: u.usercode, name: u.name, isNew: false })),
  ];
  const loseSuper = updates
    .filter((u) => u.patch.role === "admin" && u.before.role === "superadmin")
    .map((u) => ({ usercode: u.usercode, name: u.name, user_id: u.user_id }));

  const inFile = new Set(seen.keys());
  const notInFile = existing.filter((u) => !inFile.has(u.usercode)).length;
  const grantYear =
    inserts.length + updates.filter((u) => u.needsYear).length + unchanged.filter((u) => u.needsYear).length;

  return {
    year,
    inserts,
    updates,
    unchanged,
    gainSuper,
    loseSuper,
    notes,
    summary: {
      rowsRead: rows.length,
      willInsert: inserts.length,
      willUpdate: updates.length,
      unchanged: unchanged.length,
      skipped: notes.invalid.length + notes.unknownOrg.length + notes.unknownRole.length + notes.duplicateInFile.length,
      grantYear,
      notInFile,
      gainSuper: gainSuper.length,
      loseSuper: loseSuper.length,
    },
  };
}

// ---------- เขียน ----------
async function writePlan(plan, actingUserId) {
  // ต้องเหลือ superadmin ที่ใช้งานได้อย่างน้อย 1 คนหลังนำเข้า
  if (plan.loseSuper.length) {
    const losing = new Set(plan.loseSuper.map((u) => u.user_id));
    const actives = await ChkUser.findAll({ where: { role: "superadmin", is_active: 1 }, attributes: ["user_id"] });
    const remaining = actives.filter((u) => !losing.has(u.user_id)).length + plan.gainSuper.length;
    if (remaining === 0) {
      const err = new Error("หลังนำเข้าจะไม่เหลือผู้ดูแลระบบ (superadmin) ที่ใช้งานได้เลย กรุณาแก้คอลัมน์สิทธิ์ในไฟล์");
      err.userFacing = true;
      throw err;
    }
  }

  const stats = { inserted: 0, updated: 0, yearGranted: 0 };
  await sequelize.transaction(async (t) => {
    const grant = async (userId) => {
      if (!plan.year) return;
      const [, created] = await ChkUserYear.findOrCreate({
        where: { user_id: userId, year: plan.year },
        defaults: { user_id: userId, year: plan.year, created_by: actingUserId || null },
        transaction: t,
      });
      if (created) stats.yearGranted += 1;
    };

    for (const u of plan.updates) {
      await ChkUser.update(u.patch, { where: { user_id: u.user_id }, transaction: t });
      stats.updated += 1;
      await grant(u.user_id);
    }
    for (const u of plan.unchanged) {
      if (u.needsYear) await grant(u.user_id);
    }
    for (const i of plan.inserts) {
      // ไม่มีรหัสผ่าน: "!" ไม่ใช่ bcrypt hash จึงล็อกอินด้วยรหัสใด ๆ ไม่ได้
      // ผู้ใช้ตั้งรหัสเองผ่าน "สร้างรหัสผ่านครั้งแรก" (OTP ทางอีเมล)
      const user = await ChkUser.create(
        { ...i.data, password_hash: "!", is_active: 1, must_change_password: 1 },
        { transaction: t },
      );
      stats.inserted += 1;
      await grant(user.user_id);
    }
  });
  return stats;
}

// ---------- ตัวครอบ ----------
async function analyze(buffer, { year, actingUserId } = {}) {
  const source = await readSheet(buffer);
  const idx = await loadOrgIndex();
  const existing = await ChkUser.findAll({
    attributes: ["user_id", "usercode", "name", "email", "position", "tel", "orgid", "unit_id", "role", "is_active"],
    raw: true,
  });
  const yearRows = year ? await ChkUserYear.findAll({ where: { year }, attributes: ["user_id"], raw: true }) : [];
  const plan = buildPlan(source.rows, idx, existing, {
    actingUserId,
    year,
    yearUserIds: new Set(yearRows.map((r) => r.user_id)),
  });

  // ป้ายหน่วยงานให้ตัวอย่าง อ่านง่ายกว่ารหัส
  const label = (orgid, unitId) => {
    const unit = unitId ? idx.unitById.get(unitId) : null;
    const org = idx.orgByCode.get(orgid);
    return unit ? `${unit.abbr} (${org ? org.abbr : orgid})` : org ? org.abbr || org.costctr : orgid;
  };
  return { source, plan, existingCount: existing.length, label };
}

module.exports = { readSheet, buildPlan, writePlan, analyze, HEADERS };
