// นำเข้าผังองค์กรจริงของ กฟผ. จากไฟล์ Excel (CO : Cost Center)
//
// วิธีใช้ (สั่งจากโฟลเดอร์ backend)
//   npm run import:orgs -- --dry-run          อ่านไฟล์ ตรวจ รายงานผล แต่ไม่เขียนฐานข้อมูล
//   npm run import:orgs                       เขียนจริง
//   npm run import:orgs -- D:\path\to\x.xlsx  ระบุไฟล์เอง (ไม่ระบุ = database/import/organizes.xlsx)
//
// ตัวสคริปต์วางไว้ที่ scripts/ ไม่ใช่ข้างไฟล์ข้อมูล เพราะ .gitignore ตัดโฟลเดอร์
// import/ ทั้งก้อน โฟลเดอร์นั้นเก็บแต่ไฟล์ข้อมูลจริงของ กฟผ. ที่ต้องไม่ขึ้น git
//
// ไฟล์ Excel: ชีตแรก หัวตาราง 2 บรรทัด (แถว 2-3) ข้อมูลเริ่มแถว 4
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
// สคริปต์นี้ไม่ลบอะไรเลย ของเดิมที่ไม่มีในไฟล์จะถูกปล่อยไว้ตามเดิม
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const ExcelJS = require("exceljs");
const { sequelize } = require("../models");

// ---------- ค่าคงที่ของรูปแบบไฟล์ ----------
const DEFAULT_FILE = path.join(__dirname, "..", "database", "import", "organizes.xlsx");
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
const SAMPLE_LIMIT = 25;

// ---------- อ่านอาร์กิวเมนต์ ----------
function parseArgs(argv) {
  const flags = argv.filter((a) => a.startsWith("--"));
  const rest = argv.filter((a) => !a.startsWith("--"));
  return {
    file: rest[0] ? path.resolve(rest[0]) : DEFAULT_FILE,
    dryRun: flags.includes("--dry-run"),
  };
}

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

async function readSheet(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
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

// ---------- ตรวจก่อนเขียน ----------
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
    organizes.push({
      costctr: row.code,
      name,
      abbr: claimAbbr(orgAbbrOwner, "chk_organize", row.code, abbr),
      level: row.level,
      exists: orgByCode.has(row.code),
    });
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
      name,
      abbr: claimAbbr(unitAbbrOwner, "chk_orgunit", row.code, abbr),
      parentCode,
      exists: unitByCode.has(row.code),
    };
    (row.level === "กอง" ? sections : departments).push(item);
  });

  // ---- ชื่อซ้ำใต้หน่วยแม่เดียวกัน (uq_orgunit_name) ----
  // กองตรวจตรงได้เพราะ parent เป็น null เสมอ
  // แผนกยังไม่รู้ unit_id ของกอง จึงใช้ parentCode แทนในคีย์ชั่วคราว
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

  return {
    organizes,
    sections: dropNameClash(sections, (i) => nameKey(i.orgid, null, i.name)),
    departments: dropNameClash(departments, (i) => `${i.orgid}|p:${i.parentCode || 0}|${i.name}`),
    notes,
  };
}

// ---------- เขียนฐานข้อมูล ----------
// upsert ทีละแถวโดยจับคู่ด้วย costctr แถวเดิมที่ไม่มีในไฟล์ไม่ถูกแตะ
async function writePlan(plan, t) {
  const stats = { orgInserted: 0, orgUpdated: 0, unitInserted: 0, unitUpdated: 0 };
  const opts = { transaction: t };

  for (const o of plan.organizes) {
    if (o.exists) {
      await sequelize.query(
        "UPDATE chk_organize SET name = :name, abbr = :abbr WHERE costctr = :costctr",
        { replacements: o, ...opts },
      );
      stats.orgUpdated += 1;
    } else {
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
    const repl = {
      costctr: u.costctr,
      orgid: u.orgid,
      unit_type: u.unit_type,
      name: u.name,
      abbr: u.abbr,
      parent_unit_id: parentUnitId,
    };
    if (u.exists) {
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

  return stats;
}

// ---------- รายงาน ----------
const pad = (x) => String(x).padStart(5);

function report(src, cls, plan) {
  const byLevel = {};
  cls.kept.forEach((r) => { byLevel[r.level] = (byLevel[r.level] || 0) + 1; });

  console.log(`\nชีต "${src.sheetName}"  แถวในไฟล์ ${src.totalRows}  แถวที่มีรหัส ${src.rows.length}`);

  console.log("\n--- คัดกรองรหัส ---");
  console.log(`  รหัส 7 ตัวที่ใช้ได้     ${pad(cls.kept.length)}`);
  console.log(`  รหัสผิดรูปแบบ (ข้าม)   ${pad(cls.dropped.badCode.length)}`);
  console.log(`  รหัสซ้ำ (เก็บตัวแรก)    ${pad(cls.dropped.duplicate.length)}`);

  console.log("\n--- แยกตามระดับ ---");
  LEVEL_ORDER.forEach((lv) => console.log(`  ${lv.padEnd(7)} ${pad(byLevel[lv] || 0)}`));

  const units = [...plan.sections, ...plan.departments];
  const newOrg = plan.organizes.filter((o) => !o.exists).length;
  const newUnit = units.filter((u) => !u.exists).length;
  const directToDivision = plan.departments.filter((d) => !d.parentCode).length;

  console.log("\n--- สิ่งที่จะเขียน ---");
  console.log(`  chk_organize  เพิ่ม ${pad(newOrg)}  อัปเดต ${pad(plan.organizes.length - newOrg)}`);
  console.log(`  chk_orgunit   เพิ่ม ${pad(newUnit)}  อัปเดต ${pad(units.length - newUnit)}`);
  console.log(`                กอง ${plan.sections.length}  แผนก ${plan.departments.length} (ในนี้ขึ้นตรงกับฝ่าย ${directToDivision})`);

  const { notes } = plan;
  const blocks = [
    ["ไม่มีฝ่ายต้นสังกัด จึงข้ามแถวนี้", notes.missingOrg, (x) => `${x.code} ${x.abbr} -> ต้องการฝ่าย ${x.orgid}`],
    ["แผนกที่ไม่มีกองคั่นจริง ให้ขึ้นตรงกับฝ่าย", notes.orphanDepartment, (x) => `${x.code} ${x.abbr} (กองที่หายไป ${x.parentCode})`],
    ["ตัวย่อซ้ำกับหน่วยอื่น จึงไม่ใส่ตัวย่อ", notes.abbrTaken, (x) => `${x.table} ${x.code} ตัวย่อ ${x.abbr} ถูกใช้โดย ${x.owner}`],
    ["ชื่อซ้ำใต้หน่วยแม่เดียวกัน จึงข้ามแถวนี้", notes.nameTaken, (x) => `${x.code} "${x.name}" ชนกับ ${x.owner}`],
    ["ชื่อยาวเกิน 128 ตัว จึงตัดท้าย", notes.nameTooLong, (x) => `${x.code} (${x.length} ตัว)`],
    ["ตัวย่อยาวเกิน 20 ตัว จึงไม่ใส่ตัวย่อ", notes.abbrTooLong, (x) => `${x.code} ${x.abbr}`],
    ["รหัสซ้ำในไฟล์", cls.dropped.duplicate, (x) => `${x.code} แถว ${x.excelRow} ${x.abbr} ซ้ำกับแถว ${x.firstSeenRow} ${x.firstSeenAbbr}`],
  ];

  blocks.forEach(([title, list, fmt]) => {
    if (!list.length) return;
    console.log(`\n--- ${title} (${list.length}) ---`);
    list.slice(0, SAMPLE_LIMIT).forEach((x) => console.log(`  ${fmt(x)}`));
    if (list.length > SAMPLE_LIMIT) console.log(`  ... และอีก ${list.length - SAMPLE_LIMIT} รายการ`);
  });
}

// ---------- main ----------
async function main() {
  const { file, dryRun } = parseArgs(process.argv.slice(2));
  console.log(`ไฟล์: ${file}`);
  console.log(dryRun ? "โหมด: ซ้อม (--dry-run) ไม่เขียนฐานข้อมูล" : "โหมด: เขียนจริง");

  const src = await readSheet(file);
  const cls = classify(src.rows);
  const existing = await loadExisting();
  console.log(`ของเดิม: chk_organize ${existing.orgs.length} แถว, chk_orgunit ${existing.units.length} แถว`);

  const plan = buildPlan(cls.kept, existing);
  report(src, cls, plan);

  if (dryRun) {
    console.log("\nซ้อมเสร็จ ไม่มีการเขียนฐานข้อมูล");
    return;
  }

  const t = await sequelize.transaction();
  try {
    const stats = await writePlan(plan, t);
    await t.commit();
    console.log("\n--- เขียนเสร็จ ---");
    console.log(`  chk_organize  เพิ่ม ${stats.orgInserted}  อัปเดต ${stats.orgUpdated}`);
    console.log(`  chk_orgunit   เพิ่ม ${stats.unitInserted}  อัปเดต ${stats.unitUpdated}`);
  } catch (error) {
    await t.rollback();
    throw error;
  }
}

main()
  .then(() => sequelize.close())
  .catch(async (error) => {
    console.error("\nนำเข้าไม่สำเร็จ:", error.message);
    await sequelize.close();
    process.exitCode = 1;
  });
