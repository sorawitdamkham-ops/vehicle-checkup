// นำเข้าข้อมูลรถจากไฟล์ Excel
//
// ตรรกะทั้งหมดอยู่ที่นี่ ไม่อยู่ในคอนโทรลเลอร์ เพื่อให้
//   - หน้าเว็บเรียกได้ (controllers/importController.js)
//   - ถ้าวันหลังอยากมีคำสั่งบรรทัดคำสั่งก็เรียกตัวเดียวกัน ไม่ต้องเขียนกฎซ้ำ
//
// กฎการแปลงข้อมูลรถใช้ services/vehicleRules.js ร่วมกับหน้าจัดการรถ (เมนู 5.3)
// ไม่ได้เขียนกฎใหม่ที่นี่เลย จะได้ไม่หลุดไม่ตรงกันสองที่
//   guessFormId   เดาแบบตรวจจาก 2 หลักแรกของเลข กฟผ. (01->1 02->2 03->3 04->4)
//   toIsoDate     แปลงวันที่ พ.ศ. แบบ 11/10/2549 เป็น ค.ศ.
//   validateVehicle / toVehicleRow
//
// รูปแบบไฟล์: ชีตแรก หัวตาราง 2 บรรทัด (แถว 2-3) ข้อมูลเริ่มแถว 4
//   A ลำดับ | B สังกัด | C เลข กฟผ. | D ทะเบียนรถ | E จังหวัด
//   F ชื่อรถ | G หมายเลขเครื่องยนต์ | H หมายเลขคัสซี | I ลักษณะ/ประเภท | J วันจดทะเบียน
//
// กุญแจจับคู่ตอนนำเข้าซ้ำคือ asset_no (เลข กฟผ.) ซึ่งเป็น UNIQUE ในตาราง
// เพราะเป็นเลขทรัพย์สินที่ระบุ "ตัวรถ" ไม่ใช่ระบุสังกัดหรือทะเบียนที่เปลี่ยนได้
// ผลคือรถที่ย้ายสังกัดจะถูก UPDATE บนแถวเดิม vehicle_id ไม่เปลี่ยน
// ประวัติการตรวจที่เกาะอยู่กับ chk_checkupplan.vehicle_id จึงอยู่ครบทุกรอบ
const ExcelJS = require("exceljs");
const sequelize = require("../config/database");
const { ChkVehicle, ChkOrganize, ChkOrgUnit } = require("../models");
const {
  guessFormId,
  validateVehicle,
  toVehicleRow,
  VEHICLE_STATUS,
  VEHICLE_STATUS_LABEL,
} = require("./vehicleRules");

const FIRST_DATA_ROW = 4;
const COL = {
  seq: 1,
  org: 2,
  asset: 3,
  plate: 4,
  province: 5,
  brand: 6,
  engine: 7,
  chassis: 8,
  vehicleType: 9,
  registerDate: 10,
};

// ───────────────────────────────────────────────────────────
// อ่านไฟล์
// ───────────────────────────────────────────────────────────

// ค่าในเซลล์อาจเป็น object (สูตร, rich text) และมีช่องว่างปนมา จึงต้องปรับให้เป็นข้อความเสมอ
// ช่องว่างที่ใช้เยื้องในไฟล์ของ กฟผ. เป็น NBSP (U+00A0) ซึ่ง trim() ของ JS ตัดให้อยู่แล้ว
function cellText(row, col) {
  const v = row.getCell(col).value;
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    // เซลล์ที่ Excel เก็บเป็นวันที่จริง แปลงเป็น YYYY-MM-DD ให้ toIsoDate รับต่อได้
    const p = (n) => String(n).padStart(2, "0");
    return `${v.getUTCFullYear()}-${p(v.getUTCMonth() + 1)}-${p(v.getUTCDate())}`;
  }
  if (typeof v === "object") {
    if (typeof v.text === "string") return v.text.trim();
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join("").trim();
    if (v.result !== undefined) return String(v.result).trim();
  }
  return String(v).trim();
}

/**
 * อ่าน Excel จาก buffer ในหน่วยความจำ ไม่เขียนลงดิสก์
 * ไฟล์อ่านแล้วทิ้ง จึงไม่มีไฟล์ขยะให้ต้องตามเก็บกวาด
 */
async function readSheet(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);

  const ws = wb.worksheets[0];
  if (!ws) throw new Error("ไม่พบชีตข้อมูลในไฟล์");

  const rows = [];
  for (let r = FIRST_DATA_ROW; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const item = {
      excelRow: r,
      orgAbbr: cellText(row, COL.org),
      asset_no: cellText(row, COL.asset),
      plate_no: cellText(row, COL.plate),
      plate_province: cellText(row, COL.province),
      brand: cellText(row, COL.brand),
      engine_no: cellText(row, COL.engine),
      chassis_no: cellText(row, COL.chassis),
      vehicle_type: cellText(row, COL.vehicleType),
      first_use_date: cellText(row, COL.registerDate),
    };
    // แถวที่ไม่มีทั้งเลข กฟผ. และทะเบียน ถือว่าเป็นแถวว่าง/แถวท้ายตาราง
    if (item.asset_no || item.plate_no) rows.push(item);
  }

  return { sheetName: ws.name, totalRows: ws.rowCount, rows };
}

// ───────────────────────────────────────────────────────────
// จับคู่สังกัด
// ───────────────────────────────────────────────────────────

/**
 * สร้างดัชนีตัวย่อ -> สังกัด
 *
 * คอลัมน์สังกัดในไฟล์จริงอยู่คนละระดับกัน (ตรวจแล้ว: ฝ่าย/ผช. 20 หน่วย, กอง/แผนก 9 หน่วย)
 * จึงต้องค้นทั้งสองตาราง
 *   เจอใน chk_organize (สายงาน/ผช./ฝ่าย) -> orgid = costctr, unit_id = null
 *   เจอใน chk_orgunit  (กอง/แผนก)        -> orgid = ฝ่ายต้นสังกัด, unit_id = unit_id
 *
 * ตรวจแล้วว่าไม่มีตัวย่อใดอยู่ทั้งสองตารางพร้อมกัน การจับคู่จึงไม่กำกวม
 */
async function loadOrgIndex() {
  const index = new Map();

  const orgs = await ChkOrganize.findAll({ attributes: ["costctr", "abbr", "name"] });
  orgs.forEach((o) => {
    if (!o.abbr) return;
    index.set(o.abbr, { orgid: o.costctr, unit_id: null, label: `${o.abbr} (ฝ่าย/ผช.)` });
  });

  const units = await ChkOrgUnit.findAll({
    attributes: ["unit_id", "orgid", "abbr", "unit_type", "name"],
  });
  units.forEach((u) => {
    if (!u.abbr || index.has(u.abbr)) return;
    index.set(u.abbr, {
      orgid: u.orgid,
      unit_id: u.unit_id,
      label: `${u.abbr} (${u.unit_type})`,
    });
  });

  return index;
}

// ───────────────────────────────────────────────────────────
// วางแผนก่อนเขียน
// ───────────────────────────────────────────────────────────

const plateKey = (plate, province) => `${plate}|${province}`;

/**
 * ตัดสินใจว่าแต่ละแถวจะเพิ่ม อัปเดต หรือข้าม และรวบรวมเรื่องที่ต้องเตือน
 * ไม่เขียนฐานข้อมูลเลย ใช้ได้ทั้งตอนพรีวิวและตอนยืนยัน
 *
 * @param {boolean} retireMissing ผู้ใช้ติ๊กสั่งให้ตั้งรถที่ไม่อยู่ในไฟล์เป็นพักการตรวจ
 */
function buildPlan(rows, orgIndex, existing, { retireMissing = false } = {}) {
  const byAsset = new Map();
  const byPlate = new Map();
  existing.forEach((v) => {
    if (v.asset_no) byAsset.set(v.asset_no, v);
    byPlate.set(plateKey(v.plate_no, v.plate_province), v);
  });

  const inserts = [];
  const updates = [];
  const notes = {
    noAssetNo: [],
    duplicateInFile: [],
    unknownOrg: [],
    invalid: [],
    plateTaken: [],
    reactivated: [],
    disposedButInFile: [],
  };

  const seenAsset = new Set();

  rows.forEach((row) => {
    // ไม่มีเลข กฟผ. = จับคู่ตอนนำเข้าซ้ำไม่ได้ ข้ามไว้ให้คนไปใส่เองในเมนูจัดการรถ
    if (!row.asset_no) {
      notes.noAssetNo.push({ excelRow: row.excelRow, plate_no: row.plate_no });
      return;
    }

    if (seenAsset.has(row.asset_no)) {
      notes.duplicateInFile.push({ excelRow: row.excelRow, asset_no: row.asset_no });
      return;
    }
    seenAsset.add(row.asset_no);

    const org = orgIndex.get(row.orgAbbr);
    if (!org) {
      // ไม่เดาสังกัดให้ ปล่อยให้คนตัดสินทีละแถว เพราะตัวย่อของ กฟผ. เปลี่ยนได้
      notes.unknownOrg.push({
        excelRow: row.excelRow,
        asset_no: row.asset_no,
        orgAbbr: row.orgAbbr,
      });
      return;
    }

    const current = byAsset.get(row.asset_no);

    // สถานะ: ไม่เอาจากไฟล์ (ไฟล์ไม่มีคอลัมน์นี้) แต่คำนวณจากสถานะเดิม
    //   ไม่มีในฐานข้อมูล -> ใช้งาน
    //   พักการตรวจ       -> กลับเป็นใช้งาน เพราะกลับมาอยู่ในบัญชีแล้ว
    //   จำหน่าย          -> ไม่แตะ เพราะคนเป็นคนบันทึกไว้
    //                       กระบวนการอัตโนมัติห้ามลบล้างการตัดสินใจของคน
    //   ใช้งาน           -> คงเดิม
    let status = VEHICLE_STATUS.ACTIVE;
    if (current) {
      if (current.status === VEHICLE_STATUS.PAUSED) {
        status = VEHICLE_STATUS.ACTIVE;
        notes.reactivated.push({ asset_no: row.asset_no, plate_no: row.plate_no });
      } else if (current.status === VEHICLE_STATUS.DISPOSED) {
        status = VEHICLE_STATUS.DISPOSED;
        notes.disposedButInFile.push({ asset_no: row.asset_no, plate_no: row.plate_no });
      } else {
        status = current.status;
      }
    }

    const input = {
      ...row,
      orgid: org.orgid,
      unit_id: org.unit_id,
      form_id: guessFormId(row.asset_no),
      status,
      // ต้องส่ง vehicle_id ไปด้วยเมื่อเป็นการแก้ไข เพราะ validateVehicle
      // ตรวจว่า "ไม่พบรหัสรถที่จะแก้ไข" ถ้าไม่มี
      // ถ้าลืมส่ง ทุกแถวที่เป็นรถเดิมจะถูกข้ามทั้งหมด = นำเข้าซ้ำไม่ได้เลย
      vehicle_id: current ? current.vehicle_id : undefined,
    };

    const errors = validateVehicle(input, { isNew: !current });
    if (errors.length) {
      notes.invalid.push({ excelRow: row.excelRow, asset_no: row.asset_no, errors });
      return;
    }

    // ทะเบียน+จังหวัดเป็น UNIQUE ถ้าค่าใหม่ไปตรงกับรถคันอื่น INSERT/UPDATE จะพัง
    // ต้องจับได้ตอนนี้ ไม่ใช่ปล่อยให้พังตอนเขียนจริง
    const owner = byPlate.get(plateKey(row.plate_no, row.plate_province));
    if (owner && (!current || owner.vehicle_id !== current.vehicle_id)) {
      notes.plateTaken.push({
        excelRow: row.excelRow,
        asset_no: row.asset_no,
        plate: `${row.plate_no} ${row.plate_province}`,
        ownerAsset: owner.asset_no,
      });
      return;
    }

    const data = toVehicleRow(input);

    if (current) {
      updates.push({
        vehicle_id: current.vehicle_id,
        data,
        before: {
          orgid: current.orgid,
          unit_id: current.unit_id,
          status: current.status,
        },
        movedOrg: current.orgid !== data.orgid || current.unit_id !== data.unit_id,
      });
    } else {
      inserts.push({ data });
    }
  });

  // รถในฐานข้อมูลที่ไม่อยู่ในไฟล์
  //
  // "ไม่อยู่ในไฟล์" ไม่ใช่หลักฐานว่าถูกจำหน่าย ไฟล์อาจเป็นบัญชีบางส่วน
  // จึงไม่เปลี่ยนสถานะเองเด็ดขาด รายงานออกไปให้คนเห็นรายชื่อก่อนตัดสินใจ
  // และนับเฉพาะรถที่สถานะใช้งาน เพราะรถที่จำหน่ายหรือพักอยู่แล้วไม่ต้องทำอะไร
  const missing = existing
    .filter((v) => v.status === VEHICLE_STATUS.ACTIVE)
    .filter((v) => !v.asset_no || !seenAsset.has(v.asset_no))
    .map((v) => ({
      vehicle_id: v.vehicle_id,
      asset_no: v.asset_no,
      plate: `${v.plate_no} ${v.plate_province}`.trim(),
      orgid: v.orgid,
    }));

  return {
    inserts,
    updates,
    missing,
    retireMissing: !!retireMissing,
    notes,
    summary: {
      rowsRead: rows.length,
      willInsert: inserts.length,
      willUpdate: updates.length,
      movedOrg: updates.filter((u) => u.movedOrg).length,
      skipped:
        notes.noAssetNo.length +
        notes.duplicateInFile.length +
        notes.unknownOrg.length +
        notes.invalid.length +
        notes.plateTaken.length,
      missingCount: missing.length,
      willRetire: retireMissing ? missing.length : 0,
      reactivated: notes.reactivated.length,
    },
  };
}

// ───────────────────────────────────────────────────────────
// เขียนฐานข้อมูล
// ───────────────────────────────────────────────────────────

/**
 * เขียนตามแผนใน transaction เดียว พังกลางทางคือ rollback หมด ไม่เหลือครึ่ง ๆ
 */
async function writePlan(plan) {
  const stats = { inserted: 0, updated: 0, retired: 0 };

  await sequelize.transaction(async (t) => {
    for (const item of plan.inserts) {
      await ChkVehicle.create(item.data, { transaction: t });
      stats.inserted += 1;
    }

    for (const item of plan.updates) {
      await ChkVehicle.update(item.data, {
        where: { vehicle_id: item.vehicle_id },
        transaction: t,
      });
      stats.updated += 1;
    }

    // ตั้งเป็นพักการตรวจเฉพาะเมื่อผู้ใช้ติ๊กสั่งเท่านั้น
    if (plan.retireMissing && plan.missing.length) {
      await ChkVehicle.update(
        { status: VEHICLE_STATUS.PAUSED },
        {
          where: { vehicle_id: plan.missing.map((m) => m.vehicle_id) },
          transaction: t,
        },
      );
      stats.retired = plan.missing.length;
    }
  });

  return stats;
}

// ───────────────────────────────────────────────────────────
// ตัวครอบที่คอนโทรลเลอร์เรียก
// ───────────────────────────────────────────────────────────

/**
 * อ่านไฟล์ ตรวจ และวางแผน โดยไม่เขียนฐานข้อมูล
 * ใช้ทั้งตอนพรีวิวและตอนยืนยัน เพื่อให้สองเฟสคิดด้วยตรรกะชุดเดียวกันแน่นอน
 */
async function analyze(buffer, { retireMissing = false } = {}) {
  const source = await readSheet(buffer);
  const orgIndex = await loadOrgIndex();
  const existing = await ChkVehicle.findAll({
    attributes: ["vehicle_id", "asset_no", "plate_no", "plate_province", "orgid", "unit_id", "status"],
  });

  const plan = buildPlan(source.rows, orgIndex, existing, { retireMissing });

  return { source, plan, existingCount: existing.length };
}

module.exports = {
  readSheet,
  loadOrgIndex,
  buildPlan,
  writePlan,
  analyze,
  VEHICLE_STATUS_LABEL,
  COL,
  FIRST_DATA_ROW,
};
