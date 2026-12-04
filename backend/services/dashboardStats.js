// ตัวเลขของแดชบอร์ด (ข้อ 9)
//   9.1 ทั้ง กฟผ.       overview(year)
//   9.2 รายหน่วยงาน     orgDashboard(year, orgid)
//
// กติกาที่ตกลงกับผู้ใช้
//
// รถที่นับ ("ทั้งหมด")
//   รถใช้งาน (status 1) ทุกคัน + รถจำหน่าย/ระงับชั่วคราวที่มีแผนในปีนั้น
//   รถจำหน่าย/ระงับชั่วคราวที่ไม่มีแผนในปีนั้น ไม่นับ
//   ไม่อย่างนั้นรถที่ขายไปแล้วจะไปค้างในกลุ่ม "ยังไม่มีแผน" ทุกปี
//
// สถานะบนแดชบอร์ด: รวมเป็น 5 กลุ่ม ตามว่า "งานค้างอยู่ที่ใคร" (ตกลงกับผู้ใช้ 2026-12-01)
//   เดิมแสดงครบ 8 สถานะ สีปนกันจนช่องเล็ก ๆ มองไม่เห็นในกราฟ
//   0 ยังไม่มีแผน         = 0 (ไม่มีแถวใน chk_checkupplan ของปีนั้น)
//   1 รอตรวจ             = 1
//   2 กำลังตรวจ           = 2 กำลังตรวจ + 7 ส่งกลับแก้ไข (งานอยู่ในมือผู้ตรวจ)
//   4 รอลงนามและอนุมัติ    = 3 บันทึกผล + 4 ลงนามแล้ว รออนุมัติ + 5 อนุมัติแล้ว 1 คน
//   6 เสร็จสิ้น            = 6
//   เลขกลุ่มใช้เลขสถานะตัวแทน หน้าเว็บจึงใช้สีชุดเดิม (statusPalette) ได้ทันที
//   รวมเฉพาะแดชบอร์ด หน้าอื่น (บันทึกข้อมูล ลงนาม) ยังแสดงครบ 7 สถานะ
//   ตารางรถใน 9.2 ยังบอกสถานะจริงของแต่ละคัน (statusid / status_names)
//
// ผลตรวจ (คะแนน / ผ่าน / ไม่ผ่าน)
//   ใช้เฉพาะงานที่เสร็จสิ้น (สถานะ 6) และใช้ค่าที่บันทึกตอนปิดงาน (summary_score, is_unfit)
//   จึงตรงกับ PDF และ Excel เสมอ งานที่ยังไม่ปิดคะแนนยังเปลี่ยนได้ จึงไม่แสดง
//
// สังกัด
//   ใช้สังกัดปัจจุบันของรถ (chk_vehicles.orgid / unit_id) เพราะรถที่ยังไม่มีแผน
//   ไม่มีที่อื่นให้ดูสังกัด ทั้งหน้าจึงใช้แหล่งเดียวกัน ตัวเลขทุกส่วนจะรวมกันได้พอดี
//
// ปีที่ผ่านไปแล้ว: ปีใครปีมัน ไม่ขยับตามข้อมูลรถวันนี้ (ตกลงกับผู้ใช้ 2026-12-03)
//   ปีปัจจุบัน (และปีอนาคต) ใช้ข้อมูลสดตามกติกาข้างบน
//   ปีที่ผ่านไปแล้ว ใช้รายชื่อรถที่จดไว้ระหว่างปีนั้น (chk_vehicle_year, services/yearSnapshot.js)
//     รถที่นับ    = รถที่จดไว้ว่าใช้งานอยู่ + รถที่มีแผนในปีนั้น
//     สังกัด      = ตามที่จดไว้ (รถที่มีแผนแต่ไม่ได้จดไว้ ใช้หน่วยงานของแผน และแผนกตอนตรวจ)
//     สถานะรถ    = ตามที่จดไว้
//     อายุรถ      = นับถึง 31 ธ.ค. ของปีนั้น
//   สถานะของแผนและผลตรวจยังเป็นค่าจริงล่าสุด (ทางเลือก ก.)
//     งานของปีเก่าที่ปิดช้าในปีถัดไป จะเปลี่ยนเป็นเสร็จสิ้นตามจริง
//   ปีที่ไม่มีบันทึกเลย (ก่อนมีระบบจด) นับเฉพาะรถที่มีแผนในปีนั้น จึงไม่มีกลุ่ม "ยังไม่มีแผน"
//
// ขอบเขต 9.2 (แบบ ข.)
//   รถที่สังกัดหน่วยงานนั้นโดยตรง + รถในกอง/แผนกที่อยู่ใต้หน่วยงานนั้น
//   หน่วยงานเป็นฝ่ายหรือ ผช. ก็ได้ (ผช. ไม่รวมฝ่ายในสังกัด)
//
// ลำดับชั้นอ่านจากรหัส cost center 7 ตัว [สายงาน 1][ผช. 1][ฝ่าย 2][กอง 2][แผนก 1]
// (ดู scripts/importOrgs.js) รหัสที่ไม่ใช่รูปแบบนี้ เช่นหน่วยงานทดสอบ O0001
// จะไม่รู้สายงาน และไปอยู่กลุ่ม "ไม่ระบุสายงาน"
const { sequelize } = require("../models");
const { VEHICLE_STATUS, VEHICLE_STATUS_LABEL } = require("./vehicleRules");
const { currentYear } = require("./yearSnapshot");

const NO_PLAN = 0;
const STATUS_DONE = 6;
const NO_PLAN_LABEL = "ยังไม่มีแผน";

const CODE_RE = /^[A-Z][0-9A-Z]{6}$/;

// ---------- ลำดับชั้นจากรหัส ----------

function levelOf(code) {
  if (!CODE_RE.test(code || "")) return null;
  if (code.slice(1) === "000000") return "สายงาน";
  if (code.slice(2) === "00000") return "ผช.";
  return "ฝ่าย";
}

// รหัสสายงานที่หน่วยงานนี้สังกัด (null = อ่านไม่ได้)
function lineCodeOf(code) {
  return CODE_RE.test(code || "") ? `${code[0]}000000` : null;
}

// รหัสหน่วยงานแม่ไล่จากบนลงล่าง ไม่รวมตัวเอง เช่น D203000 -> [D000000, D200000]
function ancestorCodesOf(code) {
  const level = levelOf(code);
  if (!level || level === "สายงาน") return [];
  const line = `${code[0]}000000`;
  if (level === "ผช.") return [line];
  const assistant = `${code.slice(0, 2)}00000`;
  // ฝ่ายที่ขึ้นตรงกับสายงาน (หลัก ผช. เป็น 0) จะไม่มีชั้น ผช.
  return code[1] === "0" ? [line] : [line, assistant];
}

// ---------- วันที่ / อายุ ----------

// วันนี้ตามเวลาไทย เป็น YYYY-MM-DD
function todayBangkok() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}

const dateOnly = (value) => {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
};

// ปีที่ผ่านไปแล้ว (ใช้ข้อมูลที่จดไว้) หรือไม่
const isPastYear = (year) => Number(year) < currentYear();

// วันที่ใช้คิดอายุรถ: ปีที่ผ่านไปแล้ว = 31 ธ.ค. ของปีนั้น / ปีปัจจุบัน = วันนี้
function asOfDate(year) {
  return isPastYear(year) ? `${Number(year) - 543}-12-31` : todayBangkok();
}

// อายุการใช้งานนับจากวันที่เริ่มใช้งานถึงวันที่กำหนด (today) เป็นปีและเดือนเต็ม
function ageOf(firstUseDate, today) {
  const from = dateOnly(firstUseDate);
  if (!from) return null;
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let months = (ty - fy) * 12 + (tm - fm);
  if (td < fd) months -= 1;
  if (months < 0) return null; // วันที่เริ่มใช้งานอยู่ในอนาคต ถือว่าข้อมูลผิด
  return { years: Math.floor(months / 12), months: months % 12 };
}

// ---------- กลุ่มสถานะ ----------

const STATUS_GROUPS = [
  { id: 0, name: NO_PLAN_LABEL, includes: [NO_PLAN] },
  { id: 1, name: "รอตรวจ", includes: [1] },
  { id: 2, name: "กำลังตรวจ", includes: [2, 7] },
  { id: 4, name: "รอลงนามและอนุมัติ", includes: [3, 4, 5] },
  { id: 6, name: "เสร็จสิ้น", includes: [STATUS_DONE] },
];

const GROUP_OF = new Map();
STATUS_GROUPS.forEach((g) => g.includes.forEach((s) => GROUP_OF.set(s, g.id)));

// สถานะที่ไม่รู้จัก (เพิ่มในตาราง chk_status ภายหลัง) ไปอยู่กลุ่มกำลังตรวจ ตัวเลขรวมจะไม่หาย
const groupOf = (statusid) => (GROUP_OF.has(statusid) ? GROUP_OF.get(statusid) : 2);

// ---------- ข้อมูลดิบ ----------

// คืน { statuses: 5 กลุ่ม (พร้อมชื่อสถานะจริงที่รวมอยู่), names: ชื่อสถานะจริงทั้ง 8 ตามเลข }
async function loadStatuses() {
  const [rows] = await sequelize.query("SELECT id, status FROM chk_status ORDER BY id");
  const names = { [NO_PLAN]: NO_PLAN_LABEL };
  rows.forEach((r) => {
    names[r.id] = r.status;
  });
  const statuses = STATUS_GROUPS.map((g) => ({
    id: g.id,
    name: g.name,
    includes: g.includes,
    include_names: g.includes.map((s) => names[s] || String(s)),
  }));
  return { statuses, names };
}

// ส่วน FROM/WHERE ที่เลือก "รถที่นับในปีนั้น" พร้อมสังกัดของปีนั้น ใช้ร่วมกันทั้งตัวเลขและรายชื่อหน่วยงาน
//   ปีปัจจุบัน: ข้อมูลสดจากตารางรถ
//   ปีที่ผ่านไปแล้ว: รายชื่อที่จดไว้ (s) + รถที่มีแผนในปีนั้น (p)
function vehicleScope(year, orgid) {
  if (!isPastYear(year)) {
    return {
      orgExpr: "v.orgid",
      unitExpr: "v.unit_id",
      statusExpr: "v.status",
      from: `FROM chk_vehicles v
             LEFT JOIN chk_checkupplan p ON p.vehicle_id = v.vehicle_id AND p.year = :year
             LEFT JOIN chk_inspections i ON i.plan_id = p.id`,
      where: `WHERE (v.status = :active OR p.id IS NOT NULL) ${orgid ? "AND v.orgid = :orgid" : ""}`,
    };
  }
  const orgExpr = "COALESCE(s.orgid, p.orgid)";
  return {
    orgExpr,
    // จดไว้ = ใช้แผนกตามที่จด / ไม่ได้จด (มีแผนแต่ไม่อยู่ในบันทึก) = แผนกที่บันทึกตอนตรวจ
    unitExpr: "CASE WHEN s.vehicle_id IS NOT NULL THEN s.unit_id ELSE i.unit_id_snapshot END",
    statusExpr: "COALESCE(s.vehicle_status, v.status)",
    from: `FROM chk_vehicles v
           LEFT JOIN chk_vehicle_year s ON s.vehicle_id = v.vehicle_id AND s.year = :year
           LEFT JOIN chk_checkupplan p ON p.vehicle_id = v.vehicle_id AND p.year = :year
           LEFT JOIN chk_inspections i ON i.plan_id = p.id`,
    where: `WHERE (p.id IS NOT NULL OR (s.vehicle_id IS NOT NULL AND s.vehicle_status = :active))
            ${orgid ? `AND ${orgExpr} = :orgid` : ""}`,
  };
}

/**
 * รถที่นับในปีนั้น พร้อมแผนและผลตรวจ (ถ้ามี)
 * orgid ไม่ระบุ = ทุกหน่วยงาน
 */
async function loadVehicles(year, orgid = null) {
  const scope = vehicleScope(year, orgid);
  const [rows] = await sequelize.query(
    `SELECT v.vehicle_id, v.asset_no, v.plate_no, v.plate_province, v.brand, v.model, v.color,
            v.first_use_date,
            ${scope.orgExpr} AS orgid, ${scope.unitExpr} AS unit_id, ${scope.statusExpr} AS vehicle_status,
            p.id AS plan_id, p.statusid,
            i.inspection_id, i.inspection_date, i.summary_score, i.is_unfit
     ${scope.from}
     ${scope.where}`,
    { replacements: { year, orgid, active: VEHICLE_STATUS.ACTIVE } },
  );
  return rows.map((r) => {
    const statusid = r.plan_id ? Number(r.statusid) : NO_PLAN;
    const done = statusid === STATUS_DONE;
    return {
      ...r,
      statusid,
      status_group: groupOf(statusid),
      done,
      // ผลตรวจใช้เฉพาะงานที่ปิดแล้ว
      score: done && r.summary_score !== null ? Number(r.summary_score) : null,
      is_unfit: done && r.is_unfit !== null ? Boolean(r.is_unfit) : null,
    };
  });
}

async function loadOrganizes(codes) {
  const list = [...new Set(codes.filter(Boolean))];
  if (!list.length) return new Map();
  const [rows] = await sequelize.query(
    "SELECT costctr, abbr, name FROM chk_organize WHERE costctr IN (:list)",
    { replacements: { list } },
  );
  return new Map(rows.map((r) => [r.costctr, r]));
}

// ---------- การนับ ----------

function emptyTally(statuses) {
  const counts = {};
  statuses.forEach((s) => {
    counts[s.id] = 0;
  });
  return { total: 0, counts, done: 0, pass: 0, fail: 0, unknown: 0 };
}

function addTo(tally, v) {
  tally.total += 1;
  tally.counts[v.status_group] = (tally.counts[v.status_group] || 0) + 1;
  if (!v.done) return;
  tally.done += 1;
  if (v.is_unfit === false) tally.pass += 1;
  else if (v.is_unfit === true) tally.fail += 1;
  else tally.unknown += 1; // ปิดงานแล้วแต่ไม่มีผลผ่าน/ไม่ผ่าน (ไม่ควรเกิด แต่กันตัวเลขรวมไม่ลง)
}

const percent = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);

// แยกส่วน "ผลการตรวจของรถที่เสร็จสิ้นแล้ว" ออกจาก tally ให้หน้าเว็บใช้ตรง ๆ
function summaryOf(tally) {
  return {
    total: tally.total,
    counts: tally.counts,
    result: {
      done: tally.done,
      pass: tally.pass,
      fail: tally.fail,
      unknown: tally.unknown,
      done_percent: percent(tally.done, tally.total),
    },
  };
}

// ข้อมูลประกอบป้าย "ข้อมูล ณ สิ้นปี" บนหน้าเว็บ
//   frozen       = ปีที่ผ่านไปแล้ว (ตัวเลขไม่ขยับตามข้อมูลรถวันนี้)
//   has_snapshot = มีรายชื่อรถที่จดไว้ของปีนั้น (ไม่มี = นับเฉพาะรถที่มีแผน)
//   captured_at  = เวลาที่จดครั้งสุดท้ายของปีนั้น
async function snapshotInfo(year) {
  if (!isPastYear(year)) return { frozen: false, has_snapshot: false, captured_at: null };
  const [[row]] = await sequelize.query(
    "SELECT COUNT(*) AS n, MAX(captured_at) AS captured_at FROM chk_vehicle_year WHERE `year` = :year",
    { replacements: { year } },
  );
  return { frozen: true, has_snapshot: Number(row.n) > 0, captured_at: row.captured_at || null };
}

const orgLabel = (org, code) => ({
  abbr: org ? org.abbr : null,
  name: org ? org.name : code,
});

// ---------- 9.1 ทั้ง กฟผ. ----------

async function overview(year) {
  const { statuses } = await loadStatuses();
  const vehicles = await loadVehicles(year);

  const all = emptyTally(statuses);
  const lines = new Map(); // รหัสสายงาน (null = ไม่ระบุ) -> tally
  const orgs = new Map(); // orgid -> tally

  vehicles.forEach((v) => {
    addTo(all, v);
    const line = lineCodeOf(v.orgid);
    if (!lines.has(line)) lines.set(line, emptyTally(statuses));
    addTo(lines.get(line), v);
    if (!orgs.has(v.orgid)) orgs.set(v.orgid, emptyTally(statuses));
    addTo(orgs.get(v.orgid), v);
  });

  const orgInfo = await loadOrganizes([...orgs.keys(), ...[...lines.keys()].filter(Boolean)]);

  // เรียงตามรหัส สายงานที่ไม่รู้ไว้ท้ายสุด
  const lineRows = [...lines.entries()]
    .sort(([a], [b]) => (a === null) - (b === null) || String(a).localeCompare(String(b)))
    .map(([code, tally]) => ({
      costctr: code,
      ...(code ? orgLabel(orgInfo.get(code), code) : { abbr: null, name: "ไม่ระบุสายงาน" }),
      ...summaryOf(tally),
    }));

  const orgRows = [...orgs.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, tally]) => {
      const line = lineCodeOf(code);
      const lineOrg = line ? orgInfo.get(line) : null;
      return {
        orgid: code,
        ...orgLabel(orgInfo.get(code), code),
        level: levelOf(code),
        line: line ? { costctr: line, abbr: lineOrg ? lineOrg.abbr : null } : null,
        ...summaryOf(tally),
      };
    });

  return {
    year,
    snapshot: await snapshotInfo(year),
    statuses,
    ...summaryOf(all),
    lines: lineRows,
    orgs: orgRows,
  };
}

// รายชื่อหน่วยงานที่มีรถนับในปีนั้น สำหรับช่อง "ดูหน่วยงาน"
async function orgOptions(year) {
  const scope = vehicleScope(year, null);
  const [rows] = await sequelize.query(
    `SELECT DISTINCT ${scope.orgExpr} AS orgid
     ${scope.from}
     ${scope.where}`,
    { replacements: { year, active: VEHICLE_STATUS.ACTIVE } },
  );
  const codes = rows.map((r) => r.orgid).sort();
  const info = await loadOrganizes(codes);
  return codes.map((code) => ({ orgid: code, ...orgLabel(info.get(code), code), level: levelOf(code) }));
}

// ---------- 9.2 รายหน่วยงาน ----------

/** คืน null ถ้าไม่มีหน่วยงานนี้ในตาราง chk_organize */
async function orgDashboard(year, orgid) {
  const ancestors = ancestorCodesOf(orgid);
  const info = await loadOrganizes([orgid, ...ancestors]);
  const self = info.get(orgid);
  if (!self) return null;

  const { statuses, names } = await loadStatuses();
  const vehicles = await loadVehicles(year, orgid);

  const unitIds = [...new Set(vehicles.map((v) => v.unit_id).filter(Boolean))];
  const unitInfo = new Map();
  if (unitIds.length) {
    const [rows] = await sequelize.query(
      "SELECT unit_id, costctr, unit_type, abbr, name FROM chk_orgunit WHERE unit_id IN (:ids)",
      { replacements: { ids: unitIds } },
    );
    rows.forEach((r) => unitInfo.set(r.unit_id, r));
  }

  const all = emptyTally(statuses);
  const units = new Map(); // unit_id (null = สังกัดหน่วยงานโดยตรง) -> tally
  const today = asOfDate(year); // ปีที่ผ่านไปแล้วคิดอายุถึง 31 ธ.ค. ของปีนั้น

  const vehicleRows = vehicles.map((v) => {
    addTo(all, v);
    const key = v.unit_id || null;
    if (!units.has(key)) units.set(key, emptyTally(statuses));
    addTo(units.get(key), v);

    const unit = key ? unitInfo.get(key) : null;
    return {
      vehicle_id: v.vehicle_id,
      plate_no: v.plate_no,
      plate_province: v.plate_province,
      asset_no: v.asset_no,
      brand: v.brand,
      model: v.model,
      color: v.color, // สีปัจจุบันของรถ (หน้าต่างรายละเอียดรถ)
      first_use_date: dateOnly(v.first_use_date),
      age: ageOf(v.first_use_date, today),
      unit: unit ? { unit_id: unit.unit_id, abbr: unit.abbr, name: unit.name, unit_type: unit.unit_type } : null,
      statusid: v.statusid,
      status_group: v.status_group,
      vehicle_status: v.vehicle_status,
      vehicle_status_label: VEHICLE_STATUS_LABEL[v.vehicle_status] || "-",
      plan_id: v.plan_id,
      inspection_id: v.inspection_id,
      inspection_date: dateOnly(v.inspection_date),
      score: v.score,
      is_unfit: v.is_unfit,
    };
  });

  // กราฟแท่ง: "หน่วยงานโดยตรง" ก่อน แล้วตามรหัสกอง/แผนก (แผนกจะต่อท้ายกองของตัวเอง)
  // ซ่อนกอง/แผนกที่ไม่มีรถ (ไม่มีอยู่ใน map ตั้งแต่แรก)
  const unitRows = [...units.entries()]
    .map(([key, tally]) => {
      const u = key ? unitInfo.get(key) : null;
      return {
        unit_id: key,
        direct: key === null,
        costctr: u ? u.costctr : null,
        unit_type: u ? u.unit_type : null,
        abbr: u ? u.abbr : self.abbr,
        name: u ? u.name : `${self.abbr || self.name} โดยตรง`,
        ...summaryOf(tally),
      };
    })
    .sort((a, b) => (b.direct - a.direct)
      || String(a.costctr || "~").localeCompare(String(b.costctr || "~"))
      || String(a.name).localeCompare(String(b.name), "th"));

  return {
    year,
    snapshot: await snapshotInfo(year),
    age_as_of: today,
    org: {
      orgid,
      abbr: self.abbr,
      name: self.name,
      level: levelOf(orgid),
      // สายบังคับบัญชาเหนือหน่วยงานนี้ ไล่จากบนลงล่าง (เฉพาะที่มีในตาราง)
      path: ancestors.filter((c) => info.has(c)).map((c) => ({ costctr: c, ...orgLabel(info.get(c), c) })),
    },
    statuses,
    status_names: names, // ชื่อสถานะจริงของรถแต่ละคันในตาราง
    ...summaryOf(all),
    units: unitRows,
    vehicles: vehicleRows,
  };
}

module.exports = {
  overview,
  orgOptions,
  orgDashboard,
  // ใช้ในการทดสอบ
  levelOf,
  ancestorCodesOf,
  ageOf,
  asOfDate,
};
