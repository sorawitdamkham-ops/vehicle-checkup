// นำเข้าผังองค์กรของ กฟผ. จากไฟล์ Excel (CO : Cost Center)
//
// ตรรกะทั้งหมดอยู่ที่นี่ที่เดียว ใช้ร่วมกัน 2 ทาง จึงได้ผลเหมือนกันเป๊ะ
//   - หน้าเว็บ เมนูนำเข้าข้อมูล แท็บหน่วยงาน (controllers/importController.js)
//   - คำสั่ง npm run import:orgs (scripts/importOrgs.js)
//
// รูปแบบไฟล์: ชีตแรก หัวตาราง 2 บรรทัด (แถว 2-3) ข้อมูลเริ่มแถว 4
//   คอลัมน์ A = Cost Center   B = ชื่อย่อ   C = Description (ชื่อเต็ม)
//
// รหัส cost center 7 ตัวของ กฟผ. บอกลำดับชั้นด้วยตำแหน่งหลัก
//   [สายงาน 1][ผช. 1][ฝ่าย 2][กอง 2][แผนก 1]
//   ตัวอย่าง D205011 = สายงาน D / ผช. 2 / ฝ่าย 05 / กอง 01 / แผนก 1
//
// จึงอ่านระดับได้จากหลักที่ไม่เป็นศูนย์ตัวขวาสุด และไต่หาหน่วยแม่ได้โดยแทนศูนย์
//   ฝ่ายที่สังกัด = 4 ตัวแรก + "000"
//   กองที่สังกัด  = 6 ตัวแรก + "0"   (ใช้เมื่อหลักกองไม่ใช่ "00" เท่านั้น)
//
// สายงาน/ผช./ฝ่าย -> ตาราง chk_organize (PK คือ costctr)
// กอง/แผนก        -> ตาราง chk_orgunit  (จับคู่ตอนนำเข้าซ้ำด้วยคอลัมน์ costctr)
//
// กติกาที่ตั้งใจไว้
//   - ไม่ลบ และไม่ปิดใช้งานอะไรเลย หน่วยงานเดิมที่ไม่มีในไฟล์ปล่อยไว้ตามเดิม
//     (มีรถ ผู้ใช้ และแผนการตรวจผูกอยู่ ลบไปจะพัง)
//   - ไม่แตะคอลัมน์ status หน่วยงานที่ผู้ดูแลปิดใช้งานไว้ ยังปิดอยู่หลังนำเข้า
//   - เขียนเฉพาะแถวที่ใหม่หรือเปลี่ยนจริง แถวที่เหมือนเดิมไม่เขียนซ้ำ
//   - เขียนในทรานแซกชันเดียว พังกลางทางย้อนกลับทั้งหมด
const ExcelJS = require("exceljs");
const sequelize = require("../config/database");

// ---------- ค่าคงที่ของรูปแบบไฟล์ ----------
const FIRST_DATA_ROW = 4;
const COL_CODE = 1; // A
const COL_ABBR = 2; // B
const COL_NAME = 3; // C

// รับเฉพาะรหัส 7 ตัว = ตัวอักษรนำหน้า + 6 ตัวที่เป็นเลขหรือตัวอักษร
// รหัส 9 ตัว (ศูนย์ต้นทุนของเครื่องจักร/สายส่ง) ไม่เข้าเกณฑ์ และยาวเกิน varchar(8) อยู่แล้ว
const CODE_RE = /^[A-Z][0-9A-Z]{6}$/;

const MAX_NAME = 128;
const MAX_ABBR = 20;

const ORGANIZE_LEVELS = new Set(["สายงาน", "ผช.", "ฝ่าย"]);
const LEVEL_ORDER = ["สายงาน", "ผช.", "ฝ่าย", "กอง", "แผนก"];

// ---------- อ่านไฟล์ Excel ----------
// ค่าในเซลล์มีช่องว่างนำหน้าเยอะ (ไฟล์ใช้การเยื้องแทนการบอกระดับ) จึง trim ทุกช่อง
// ช่องว่างที่ใช้เยื้องเป็น NBSP (U+00A0) ไม่ใช่ space ธรรมดา แต่ trim() ของ JS ตัดให้อยู่แล้ว
const cellText = (row, col) => {
  const v = row.getCell(col).value;
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if (typeof v.text === "string") return v.text.trim();
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join("").trim();
    if (v.result !== undefined) return String(v.result).trim();
  }
  return String(v).trim();
};

// รับเป็น buffer (หน้าเว็บอัปโหลดมาในหน่วยความจำ / สคริปต์อ่านไฟล์มาเป็น buffer)
async function readSheet(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("ไม่พบชีตในไฟล์");

  const rows = [];
  for (let r = FIRST_DATA_ROW; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const code = cellText(row, COL_CODE).toUpperCase();
    if (!code) continue;
    rows.push({
      excelRow: r,
      code,
      abbr: cellText(row, COL_ABBR),
      name: cellText(row, COL_NAME),
    });
  }
  return { sheetName: ws.name, totalRows: ws.rowCount, rows };
}

// ---------- แปลรหัสเป็นลำดับชั้น ----------
function splitCode(code) {
  return {
    sector: code.slice(0, 1),
    asst: code.slice(1, 2),
    div: code.slice(2, 4),
    sec: code.slice(4, 6),
    dep: code.slice(6, 7),
  };
}

function levelOf(p) {
  if (p.dep !== "0") return "แผนก";
  if (p.sec !== "00") return "กอง";
  if (p.div !== "00") return "ฝ่าย";
  if (p.asst !== "0") return "ผช.";
  return "สายงาน";
}

function classify(rows) {
  const kept = [];
  const dropped = { badCode: [], duplicate: [] };
  const seen = new Map();

  rows.forEach((row) => {
    if (!CODE_RE.test(row.code)) {
      dropped.badCode.push(row);
      return;
    }
    const first = seen.get(row.code);
    if (first) {
      dropped.duplicate.push({ ...row, firstSeenRow: first.excelRow, firstSeenAbbr: first.abbr });
      return;
    }
    seen.set(row.code, row);

    const parts = splitCode(row.code);
    const level = levelOf(parts);
    kept.push({
      ...row,
      level,
      // ฝ่าย (หรือหน่วยที่สูงกว่าฝ่าย) ที่หน่วยนี้สังกัด
      orgid: `${row.code.slice(0, 4)}000`,
      // กองที่หน่วยนี้สังกัด มีเฉพาะแผนกที่หลักกองไม่ใช่ "00"
      parentCode: level === "แผนก" && parts.sec !== "00" ? `${row.code.slice(0, 6)}0` : null,
    });
  });

  return { kept, dropped };
}

// ---------- ของเดิมในฐานข้อมูล ----------
// ฐานข้อมูลมี unique 3 ตัวที่ข้อมูลจริงอาจชนได้ ต้องกันไว้ก่อน ไม่ใช่ปล่อยให้ INSERT พัง
//   chk_organize : abbr
//   chk_orgunit  : abbr  และ (orgid, parent_key, name)
async function loadExisting() {
  const [orgs] = await sequelize.query("SELECT costctr, name, abbr FROM chk_organize");
  const [units] = await sequelize.query(
    "SELECT unit_id, costctr, orgid, parent_unit_id, unit_type, name, abbr FROM chk_orgunit",
  );
  return { orgs, units };
}

const nameKey = (orgid, parentUnitId, name) => `${orgid}|${parentUnitId || 0}|${name}`;

// ชื่อช่องสำหรับบอกผู้ใช้ว่าแถวเดิมเปลี่ยนอะไรบ้าง
const FIELD_LABEL = {
  name: "ชื่อ",
  abbr: "ตัวย่อ",
  orgid: "ฝ่ายต้นสังกัด",
  unit_type: "ระดับ",
  parent: "กองที่สังกัด",
};

// เทียบแถวเดิมกับแถวจากไฟล์ คืนรายการช่องที่ต่าง [{ field, label, before, after }]
function diff(before, after, fields) {
  return fields
    .filter((f) => String(before[f] ?? "") !== String(after[f] ?? ""))
    .map((f) => ({ field: f, label: FIELD_LABEL[f], before: before[f] ?? null, after: after[f] ?? null }));
}

// ---------- วางแผน (ยังไม่เขียน) ----------
// state ของแต่ละแถว: "new" เพิ่มใหม่ / "changed" มีอยู่แล้วแต่ต่าง / "same" เหมือนเดิมทุกช่อง
function buildPlan(kept, existing) {
  const notes = {
    missingOrg: [],
    orphanDepartment: [],
    abbrTaken: [],
    nameTaken: [],
    nameTooLong: [],
    abbrTooLong: [],
  };

  // ตัวย่อที่ถูกใช้แล้ว แยกกันคนละตาราง เพราะ unique อยู่คนละตาราง
  const orgAbbrOwner = new Map(existing.orgs.filter((o) => o.abbr).map((o) => [o.abbr, o.costctr]));
  const unitAbbrOwner = new Map(
    existing.units.filter((u) => u.abbr).map((u) => [u.abbr, u.costctr || `unit#${u.unit_id}`]),
  );

  // ของเดิมใน chk_orgunit จับคู่ด้วย costctr แถวเดโมที่ยังไม่มี costctr จะไม่ถูกแตะ
  const unitByCode = new Map(existing.units.filter((u) => u.costctr).map((u) => [u.costctr, u]));
  const orgByCode = new Map(existing.orgs.map((o) => [o.costctr, o]));
  // ใช้เทียบว่ากองที่สังกัดเปลี่ยนไหม (ของเดิมเก็บเป็น unit_id ไฟล์บอกเป็นรหัส)
  const unitCodeById = new Map(existing.units.map((u) => [u.unit_id, u.costctr || null]));

  // ตัดชื่อ/ตัวย่อให้พอดีช่อง ชื่อยาวเกินให้ตัดท้าย ตัวย่อยาวเกินให้ทิ้งตัวย่อ
  const fit = (row) => {
    let name = row.name || row.abbr || row.code;
    if (name.length > MAX_NAME) {
      notes.nameTooLong.push({ code: row.code, length: name.length });
      name = name.slice(0, MAX_NAME);
    }
    let abbr = row.abbr || null;
    if (abbr && abbr.length > MAX_ABBR) {
      notes.abbrTooLong.push({ code: row.code, abbr });
      abbr = null;
    }
    return { name, abbr };
  };

  // ตัวย่อชนกับหน่วยอื่น ให้ทิ้งตัวย่อของแถวใหม่ ไม่ทิ้งทั้งแถว
  const claimAbbr = (owners, table, code, abbr) => {
    if (!abbr) return null;
    const owner = owners.get(abbr);
    if (owner && owner !== code) {
      notes.abbrTaken.push({ table, code, abbr, owner });
      return null;
    }
    owners.set(abbr, code);
    return abbr;
  };

  // ---- ระดับที่ลงตาราง chk_organize ----
  const organizes = [];
  const orgCodes = new Set();
  kept.filter((r) => ORGANIZE_LEVELS.has(r.level)).forEach((row) => {
    const { name, abbr } = fit(row);
    const item = {
      costctr: row.code,
      name,
      abbr: claimAbbr(orgAbbrOwner, "chk_organize", row.code, abbr),
      level: row.level,
    };
    const old = orgByCode.get(row.code);
    item.changes = old ? diff(old, item, ["name", "abbr"]) : [];
    item.state = !old ? "new" : item.changes.length ? "changed" : "same";
    organizes.push(item);
    orgCodes.add(row.code);
  });

  // ---- กอง/แผนก ----
  const sections = [];
  const departments = [];
  const sectionCodes = new Set(kept.filter((r) => r.level === "กอง").map((r) => r.code));

  kept.filter((r) => r.level === "กอง" || r.level === "แผนก").forEach((row) => {
    if (!orgCodes.has(row.orgid) && !orgByCode.has(row.orgid)) {
      // ไม่มีฝ่ายต้นสังกัดทั้งในไฟล์และในฐานข้อมูล ใส่ไม่ได้เพราะติด FK
      notes.missingOrg.push({ code: row.code, abbr: row.abbr, orgid: row.orgid });
      return;
    }

    const { name, abbr } = fit(row);

    let parentCode = row.parentCode;
    if (parentCode && !sectionCodes.has(parentCode) && !unitByCode.has(parentCode)) {
      // รหัสบอกว่ามีกองคั่น แต่ไม่มีแถวของกองนั้นจริง ให้ขึ้นตรงกับฝ่ายไปก่อน
      notes.orphanDepartment.push({ code: row.code, abbr: row.abbr, parentCode });
      parentCode = null;
    }

    const item = {
      costctr: row.code,
      orgid: row.orgid,
      unit_type: row.level,
      level: row.level,
      name,
      abbr: claimAbbr(unitAbbrOwner, "chk_orgunit", row.code, abbr),
      parentCode,
    };
    const old = unitByCode.get(row.code);
    if (old) {
      const before = { ...old, parent: old.parent_unit_id ? unitCodeById.get(old.parent_unit_id) : null };
      item.changes = diff(before, { ...item, parent: parentCode }, ["name", "abbr", "orgid", "unit_type", "parent"]);
    } else {
      item.changes = [];
    }
    item.state = !old ? "new" : item.changes.length ? "changed" : "same";
    (row.level === "กอง" ? sections : departments).push(item);
  });

  // ---- ชื่อซ้ำใต้หน่วยแม่เดียวกัน (uq_orgunit_name) ----
  // คีย์ต้องเขียนหน่วยแม่แบบเดียวกับของเดิมในฐานข้อมูล (unit_id) ไม่งั้นเทียบกันไม่เจอ
  // แล้วไปพังตอน INSERT ทั้งไฟล์ (เดิมแผนกใช้รหัสกองในคีย์ จึงไม่เคยชนกับแผนกเดิม)
  // กองตรวจตรงได้เพราะ parent เป็น null เสมอ
  const takenNames = new Map();
  existing.units.forEach((u) => {
    takenNames.set(nameKey(u.orgid, u.parent_unit_id, u.name), u.costctr || `unit#${u.unit_id}`);
  });

  const dropNameClash = (list, keyOf) =>
    list.filter((item) => {
      const key = keyOf(item);
      const owner = takenNames.get(key);
      if (owner && owner !== item.costctr) {
        notes.nameTaken.push({ code: item.costctr, name: item.name, owner });
        return false;
      }
      takenNames.set(key, item.costctr);
      return true;
    });

  const keptSections = dropNameClash(sections, (i) => nameKey(i.orgid, null, i.name));
  const keptSectionCodes = new Set(keptSections.map((s) => s.costctr));

  // หน่วยแม่ของแผนกในคีย์ ให้ตรงกับที่ writePlan จะบันทึกจริง
  //   กองมีในฐานข้อมูลแล้ว       -> unit_id ของกองนั้น (เทียบกับแผนกเดิมได้)
  //   กองใหม่ในไฟล์เดียวกัน      -> รหัสกอง (ยังไม่มี unit_id แต่ก็ยังไม่มีแผนกเดิมให้ชน)
  //   ไม่มีกอง หรือกองถูกข้ามไป -> 0 เพราะ writePlan จะบันทึกเป็นแผนกขึ้นตรงกับฝ่าย
  const deptParentKey = (i) => {
    if (!i.parentCode) return 0;
    const existingParent = unitByCode.get(i.parentCode);
    if (existingParent) return existingParent.unit_id;
    return keptSectionCodes.has(i.parentCode) ? `p:${i.parentCode}` : 0;
  };

  return {
    organizes,
    sections: keptSections,
    departments: dropNameClash(departments, (i) => nameKey(i.orgid, deptParentKey(i), i.name)),
    notes,
  };
}

// ---------- สรุปตัวเลข (ใช้ทั้งหน้าเว็บและสคริปต์) ----------
function summarize(source, cls, plan) {
  const byLevel = Object.fromEntries(LEVEL_ORDER.map((lv) => [lv, 0]));
  cls.kept.forEach((r) => { byLevel[r.level] += 1; });

  const count = (list) => ({
    new: list.filter((x) => x.state === "new").length,
    changed: list.filter((x) => x.state === "changed").length,
    same: list.filter((x) => x.state === "same").length,
  });
  const units = [...plan.sections, ...plan.departments];

  return {
    rows_read: source.rows.length,
    valid: cls.kept.length,
    bad_code: cls.dropped.badCode.length,
    duplicate: cls.dropped.duplicate.length,
    by_level: byLevel,
    organize: count(plan.organizes),
    unit: count(units),
    sections: plan.sections.length,
    departments: plan.departments.length,
    direct_to_division: plan.departments.filter((d) => !d.parentCode).length,
  };
}

// ---------- เขียนฐานข้อมูล ----------
// เขียนเฉพาะแถว new/changed จับคู่ด้วย costctr แถวเดิมที่ไม่มีในไฟล์ไม่ถูกแตะ
// ไม่แตะ status จึงไม่เปิดหน่วยงานที่ผู้ดูแลปิดไว้กลับขึ้นมาเอง
async function writePlan(plan) {
  const stats = { orgInserted: 0, orgUpdated: 0, unitInserted: 0, unitUpdated: 0 };

  await sequelize.transaction(async (t) => {
    const opts = { transaction: t };

    for (const o of plan.organizes) {
      if (o.state === "changed") {
        await sequelize.query(
          "UPDATE chk_organize SET name = :name, abbr = :abbr WHERE costctr = :costctr",
          { replacements: o, ...opts },
        );
        stats.orgUpdated += 1;
      } else if (o.state === "new") {
        await sequelize.query(
          "INSERT INTO chk_organize (costctr, name, abbr, status) VALUES (:costctr, :name, :abbr, 1)",
          { replacements: o, ...opts },
        );
        stats.orgInserted += 1;
      }
    }

    // แผนกต้องรู้ unit_id ของกอง จึงต้องใส่กองให้เสร็จก่อนแล้วจำ unit_id ไว้
    const unitIdByCode = new Map();
    const [before] = await sequelize.query(
      "SELECT unit_id, costctr FROM chk_orgunit WHERE costctr IS NOT NULL",
      opts,
    );
    before.forEach((r) => unitIdByCode.set(r.costctr, r.unit_id));

    const upsertUnit = async (u, parentUnitId) => {
      if (u.state === "same") return;
      const repl = {
        costctr: u.costctr,
        orgid: u.orgid,
        unit_type: u.unit_type,
        name: u.name,
        abbr: u.abbr,
        parent_unit_id: parentUnitId,
      };
      if (u.state === "changed") {
        await sequelize.query(
          `UPDATE chk_orgunit
              SET orgid = :orgid, parent_unit_id = :parent_unit_id, unit_type = :unit_type,
                  name = :name, abbr = :abbr
            WHERE costctr = :costctr`,
          { replacements: repl, ...opts },
        );
        stats.unitUpdated += 1;
        return;
      }
      const [insertId] = await sequelize.query(
        `INSERT INTO chk_orgunit (costctr, orgid, parent_unit_id, unit_type, name, abbr, status)
         VALUES (:costctr, :orgid, :parent_unit_id, :unit_type, :name, :abbr, 1)`,
        { replacements: repl, ...opts },
      );
      stats.unitInserted += 1;
      unitIdByCode.set(u.costctr, insertId);
    };

    for (const s of plan.sections) await upsertUnit(s, null);
    for (const d of plan.departments) {
      const parentId = d.parentCode ? unitIdByCode.get(d.parentCode) ?? null : null;
      await upsertUnit(d, parentId);
    }
  });

  return stats;
}

// ---------- ตัวครอบที่คอนโทรลเลอร์และสคริปต์เรียก ----------
// อ่าน ตรวจ และวางแผน โดยไม่เขียนฐานข้อมูล
// ใช้ทั้งตอนตรวจไฟล์และตอนยืนยัน สองเฟสจึงคิดด้วยตรรกะชุดเดียวกันแน่นอน
async function analyze(buffer) {
  const source = await readSheet(buffer);
  const cls = classify(source.rows);
  const existing = await loadExisting();
  const plan = buildPlan(cls.kept, existing);
  return {
    source,
    cls,
    plan,
    existing: { organize: existing.orgs.length, unit: existing.units.length },
    summary: summarize(source, cls, plan),
  };
}

module.exports = {
  readSheet,
  classify,
  loadExisting,
  buildPlan,
  summarize,
  writePlan,
  analyze,
  LEVEL_ORDER,
  FIRST_DATA_ROW,
};
