// นำเข้าผังองค์กรจริงของ กฟผ. จากไฟล์ Excel (CO : Cost Center) ผ่านบรรทัดคำสั่ง
//
// วิธีใช้ (สั่งจากโฟลเดอร์ backend)
//   npm run import:orgs -- --dry-run          อ่านไฟล์ ตรวจ รายงานผล แต่ไม่เขียนฐานข้อมูล
//   npm run import:orgs                       เขียนจริง
//   npm run import:orgs -- D:\path\to\x.xlsx  ระบุไฟล์เอง (ไม่ระบุ = database/import/organizes.xlsx)
//
// ตรรกะทั้งหมดอยู่ที่ services/orgImport.js ใช้ร่วมกับหน้าเว็บ (เมนูนำเข้าข้อมูล แท็บหน่วยงาน)
// ไฟล์นี้มีแค่อ่านอาร์กิวเมนต์ พิมพ์รายงาน และสั่งเขียน ผลจึงเหมือนหน้าเว็บทุกอย่าง
// รูปแบบไฟล์และกติกาการแปลรหัสดูที่หัวไฟล์ services/orgImport.js
//
// ตัวสคริปต์วางไว้ที่ scripts/ ไม่ใช่ข้างไฟล์ข้อมูล เพราะ .gitignore ตัดโฟลเดอร์
// import/ ทั้งก้อน โฟลเดอร์นั้นเก็บแต่ไฟล์ข้อมูลจริงของ กฟผ. ที่ต้องไม่ขึ้น git
//
// สคริปต์นี้ไม่ลบอะไรเลย ของเดิมที่ไม่มีในไฟล์จะถูกปล่อยไว้ตามเดิม
const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { sequelize } = require("../models");
const orgImport = require("../services/orgImport");

const DEFAULT_FILE = path.join(__dirname, "..", "database", "import", "organizes.xlsx");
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

// ---------- รายงาน ----------
const pad = (x) => String(x).padStart(5);

function report({ source, cls, plan, summary }) {
  console.log(`\nชีต "${source.sheetName}"  แถวในไฟล์ ${source.totalRows}  แถวที่มีรหัส ${summary.rows_read}`);

  console.log("\n--- คัดกรองรหัส ---");
  console.log(`  รหัส 7 ตัวที่ใช้ได้     ${pad(summary.valid)}`);
  console.log(`  รหัสผิดรูปแบบ (ข้าม)   ${pad(summary.bad_code)}`);
  console.log(`  รหัสซ้ำ (เก็บตัวแรก)    ${pad(summary.duplicate)}`);

  console.log("\n--- แยกตามระดับ ---");
  orgImport.LEVEL_ORDER.forEach((lv) => console.log(`  ${lv.padEnd(7)} ${pad(summary.by_level[lv] || 0)}`));

  const { organize: o, unit: u } = summary;
  console.log("\n--- สิ่งที่จะเขียน ---");
  console.log(`  chk_organize  เพิ่ม ${pad(o.new)}  แก้ไข ${pad(o.changed)}  เหมือนเดิม ${pad(o.same)}`);
  console.log(`  chk_orgunit   เพิ่ม ${pad(u.new)}  แก้ไข ${pad(u.changed)}  เหมือนเดิม ${pad(u.same)}`);
  console.log(`                กอง ${summary.sections}  แผนก ${summary.departments} (ในนี้ขึ้นตรงกับฝ่าย ${summary.direct_to_division})`);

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

  const analysis = await orgImport.analyze(await fs.promises.readFile(file));
  console.log(`ของเดิม: chk_organize ${analysis.existing.organize} แถว, chk_orgunit ${analysis.existing.unit} แถว`);
  report(analysis);

  if (dryRun) {
    console.log("\nซ้อมเสร็จ ไม่มีการเขียนฐานข้อมูล");
    return;
  }

  const stats = await orgImport.writePlan(analysis.plan);
  console.log("\n--- เขียนเสร็จ ---");
  console.log(`  chk_organize  เพิ่ม ${stats.orgInserted}  แก้ไข ${stats.orgUpdated}`);
  console.log(`  chk_orgunit   เพิ่ม ${stats.unitInserted}  แก้ไข ${stats.unitUpdated}`);
}

main()
  .then(() => sequelize.close())
  .catch(async (error) => {
    console.error("\nนำเข้าไม่สำเร็จ:", error.message);
    await sequelize.close();
    process.exitCode = 1;
  });
