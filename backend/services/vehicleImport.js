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
//   F ชื่อรถ | G หมายเลขเครื่องยนต์ | H หมายเลขคัสซี | I ลักษณะ/ประเภท | J วันจดทะเบียน | K สี
//
// กุญแจจับคู่ตอนนำเข้าซ้ำคือ chassis_no (หมายเลขคัสซี)
// เพราะเป็นเลขที่ติดมากับตัวรถ ไม่ซ้ำและไม่เปลี่ยน
// ส่วนเลข กฟผ. และทะเบียนเปลี่ยนได้จริง (เดิมจับคู่ด้วยเลข กฟผ. พอเลขเปลี่ยน
// รถคันเดิมจะถูกสร้างเป็นคันใหม่ ประวัติการตรวจแยกไปอยู่คนละแถว)
// ผลคือรถที่ย้ายสังกัด เปลี่ยนทะเบียน หรือเปลี่ยนเลข กฟผ. จะถูก UPDATE บนแถวเดิม
// vehicle_id ไม่เปลี่ยน ประวัติการตรวจที่เกาะอยู่กับ chk_checkupplan.vehicle_id จึงอยู่ครบ
//
// แถวที่ไม่มีหมายเลขคัสซีจะถูกข้าม และแจ้งในขั้นตรวจไฟล์ ให้ผู้ใช้ไปแก้ไฟล์ก่อน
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
  color: 11,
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
      color: cellText(row, COL.color),
    };
    // แถวที่ไม่มีทั้งเลข กฟผ. ทะเบียน และหมายเลขคัสซี ถือว่าเป็นแถวว่าง/แถวท้ายตาราง
    // แถวที่มีข้อมูลแต่ไม่มีคัสซีต้องเก็บไว้ เพื่อไปแจ้งผู้ใช้ว่าถูกข้าม
    if (item.asset_no || item.plate_no || item.chassis_no) rows.push(item);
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

// เทียบหมายเลขคัสซีแบบไม่สนตัวพิมพ์เล็กใหญ่และช่องว่าง
// ไฟล์ Excel ที่คนพิมพ์มักมีช่องว่างหรือพิมพ์เล็กปนมา แต่เป็นรถคันเดียวกัน
const chassisKey = (value) => String(value || "").toUpperCase().replace(/\s+/g, "");

const plateText = (v) => `${v.plate_no || ""} ${v.plate_province || ""}`.trim();

// ช่องที่มาจากไฟล์ (หรือคำนวณจากไฟล์) ใช้เทียบว่ารถคันเดิมเปลี่ยนอะไร และเขียนเฉพาะช่องเหล่านี้
// ไม่รวม model / fuel_type / note เพราะไฟล์ไม่มีคอลัมน์นี้ ถ้าเขียนทั้งแถว
// ค่าที่ผู้ดูแลกรอกไว้ที่หน้าจัดการยานพาหนะจะถูกล้างเป็นค่าว่างทุกครั้งที่นำเข้าซ้ำ
// ไม่รวม status เพราะการนำเข้าไม่เปลี่ยนสถานะรถเดิม (ดูรอบที่ 1)
const FILE_FIELDS = {
  asset_no: "เลข กฟผ.",
  plate_no: "ทะเบียน",
  plate_province: "จังหวัด",
  chassis_no: "หมายเลขคัสซี",
  engine_no: "หมายเลขเครื่องยนต์",
  brand: "ชื่อยานพาหนะ",
  vehicle_type: "ลักษณะ/ประเภท",
  first_use_date: "วันจดทะเบียน",
  color: "สี",
  form_id: "แบบตรวจ",
  orgid: "ฝ่าย",
  unit_id: "กอง/แผนก",
};

const sameValue = (a, b) => String(a ?? "") === String(b ?? "");

/**
 * ตัดสินใจว่าแต่ละแถวจะเพิ่ม อัปเดต หรือข้าม และรวบรวมเรื่องที่ต้องเตือน
 * ไม่เขียนฐานข้อมูลเลย ใช้ได้ทั้งตอนพรีวิวและตอนยืนยัน
 *
 * @param {boolean} retireMissing ผู้ใช้ติ๊กสั่งให้ตั้งรถที่ไม่อยู่ในไฟล์เป็นระงับการใช้งานชั่วคราว
 */
function buildPlan(rows, orgIndex, existing, { retireMissing = false } = {}) {
  const byChassis = new Map();
  existing.forEach((v) => {
    const key = chassisKey(v.chassis_no);
    if (key) byChassis.set(key, v);
  });

  const notes = {
    noChassis: [],
    duplicateInFile: [],
    unknownOrg: [],
    invalid: [],
    plateTaken: [],
    assetTaken: [],
    identityChanged: [],
    pausedButInFile: [],
    disposedButInFile: [],
  };

  const seenChassis = new Set();
  const candidates = [];

  // ── รอบที่ 1: ตรวจทีละแถว ──
  rows.forEach((row) => {
    const key = chassisKey(row.chassis_no);

    // ไม่มีคัสซี = จับคู่กับรถในระบบไม่ได้ ข้ามไว้ให้ผู้ใช้ไปแก้ไฟล์
    if (!key) {
      notes.noChassis.push({ excelRow: row.excelRow, asset_no: row.asset_no, plate: plateText(row) });
      return;
    }

    if (seenChassis.has(key)) {
      notes.duplicateInFile.push({ excelRow: row.excelRow, asset_no: row.asset_no, chassis_no: row.chassis_no });
      return;
    }
    seenChassis.add(key);

    const org = orgIndex.get(row.orgAbbr);
    if (!org) {
      // ไม่เดาสังกัดให้ ปล่อยให้คนตัดสินทีละแถว เพราะตัวย่อของ กฟผ. เปลี่ยนได้
      notes.unknownOrg.push({ excelRow: row.excelRow, asset_no: row.asset_no, orgAbbr: row.orgAbbr });
      return;
    }

    const current = byChassis.get(key);

    // สถานะ: ไม่เอาจากไฟล์ (ไฟล์ไม่มีคอลัมน์นี้) แต่คำนวณจากสถานะเดิม
    //   ไม่มีในฐานข้อมูล       -> ใช้งาน
    //   ระงับการใช้งานชั่วคราว -> ไม่แตะ เพราะผู้ดูแลอาจตั้งเอง เช่น รถเข้าอู่
    //   จำหน่าย                -> ไม่แตะ เพราะคนเป็นคนบันทึกไว้
    //   ใช้งาน                 -> คงเดิม
    // กระบวนการอัตโนมัติห้ามลบล้างการตัดสินใจของคน จึงแค่แจ้งให้เห็น
    let status = VEHICLE_STATUS.ACTIVE;
    if (current) {
      status = current.status;
      const brief = { asset_no: row.asset_no, plate: plateText(row) };
      if (current.status === VEHICLE_STATUS.PAUSED) notes.pausedButInFile.push(brief);
      if (current.status === VEHICLE_STATUS.DISPOSED) notes.disposedButInFile.push(brief);
    }

    const input = {
      ...row,
      orgid: org.orgid,
      unit_id: org.unit_id,
      // เดาแบบตรวจจากเลข กฟผ. ถ้าเดาไม่ได้ให้คงแบบเดิมของรถ ไม่ใช่ปล่อยให้ว่าง
      form_id: guessFormId(row.asset_no) || (current ? current.form_id : null),
      status,
      // ต้องส่ง vehicle_id ไปด้วยเมื่อเป็นการแก้ไข เพราะ validateVehicle
      // ตรวจว่า "ไม่พบรหัสรถที่จะแก้ไข" ถ้าไม่มี
      vehicle_id: current ? current.vehicle_id : undefined,
    };

    const errors = validateVehicle(input, { isNew: !current });
    if (errors.length) {
      notes.invalid.push({ excelRow: row.excelRow, asset_no: row.asset_no, errors });
      return;
    }

    candidates.push({ row, current, data: toVehicleRow(input) });
  });

  // ── รอบที่ 2: ทะเบียนและเลข กฟผ. ต้องไม่ชนกับรถคันอื่น ──
  // ทั้งสองค่าเป็น UNIQUE ในตาราง ต้องจับได้ตอนนี้ ไม่ใช่ปล่อยให้พังตอนเขียนจริง
  //
  // เทียบกับ "สภาพหลังนำเข้า" ไม่ใช่สภาพปัจจุบัน
  // เพราะรถสองคันในไฟล์อาจสลับทะเบียนหรือเลข กฟผ. กันได้ ถ้าเทียบกับของเดิม
  // จะเข้าใจผิดว่าชนกันทั้งที่หลังนำเข้าครบแล้วไม่ชน
  //
  // แถวที่ถูกตัดทิ้งทำให้รถคันนั้นคงค่าเดิม ซึ่งอาจไปชนกับแถวอื่นต่อ
  // จึงวนตรวจซ้ำจนไม่มีแถวถูกตัดเพิ่ม
  let accepted = candidates;
  for (;;) {
    const changing = new Set(accepted.filter((c) => c.current).map((c) => c.current.vehicle_id));
    const plateOwner = new Map();
    const assetOwner = new Map();

    // รถที่ไฟล์นี้ไม่แตะ ถือค่าเดิมต่อไป
    existing.forEach((v) => {
      if (changing.has(v.vehicle_id)) return;
      plateOwner.set(plateKey(v.plate_no, v.plate_province), v);
      if (v.asset_no) assetOwner.set(v.asset_no, v);
    });

    const keep = [];
    const rejected = [];
    accepted.forEach((c) => {
      const pk = plateKey(c.data.plate_no, c.data.plate_province);
      const plateHolder = plateOwner.get(pk);
      const assetHolder = c.data.asset_no ? assetOwner.get(c.data.asset_no) : null;

      if (plateHolder) {
        rejected.push(c);
        notes.plateTaken.push({
          excelRow: c.row.excelRow,
          asset_no: c.row.asset_no,
          plate: plateText(c.data),
          ownerAsset: plateHolder.asset_no || plateHolder.chassis_no || "-",
        });
        return;
      }
      if (assetHolder) {
        rejected.push(c);
        notes.assetTaken.push({
          excelRow: c.row.excelRow,
          asset_no: c.row.asset_no,
          detail: `เลข กฟผ. นี้เป็นของยานพาหนะทะเบียน ${plateText(assetHolder) || "-"}`,
        });
        return;
      }

      plateOwner.set(pk, c.data);
      if (c.data.asset_no) assetOwner.set(c.data.asset_no, c.data);
      keep.push(c);
    });

    accepted = keep;
    // ไม่มีแถวถูกตัดเพิ่ม = สภาพนิ่งแล้ว
    // ถ้ามีแถวของรถเดิมถูกตัด รถคันนั้นกลับไปถือค่าเดิม ต้องตรวจใหม่อีกรอบ
    if (!rejected.some((c) => c.current)) break;
  }

  const inserts = [];
  const updates = [];
  const unchanged = [];
  accepted.forEach(({ current, data }) => {
    if (!current) {
      inserts.push({ data });
      return;
    }

    // เทียบทีละช่อง เหมือนทุกช่อง = ไม่แตะรถคันนี้เลย
    const changes = Object.entries(FILE_FIELDS)
      .filter(([field]) => !sameValue(current[field], data[field]))
      .map(([field, label]) => ({ field, label, before: current[field] ?? null, after: data[field] ?? null }));
    if (!changes.length) {
      unchanged.push({ vehicle_id: current.vehicle_id });
      return;
    }

    const plateChanged = plateKey(current.plate_no, current.plate_province) !== plateKey(data.plate_no, data.plate_province);
    const assetChanged = (current.asset_no || null) !== (data.asset_no || null);
    if (plateChanged || assetChanged) {
      const parts = [];
      if (plateChanged) parts.push(`ทะเบียน ${plateText(current) || "-"} → ${plateText(data) || "-"}`);
      if (assetChanged) parts.push(`เลข กฟผ. ${current.asset_no || "-"} → ${data.asset_no || "-"}`);
      notes.identityChanged.push({ asset_no: data.asset_no, text: parts.join(" · ") });
    }

    // เขียนเฉพาะช่องที่เปลี่ยน
    // รถที่เปลี่ยนทะเบียน/เลข กฟผ. ต้องเขียนทั้ง 3 ช่องนี้เสมอ เพราะ writePlan
    // ปลดค่าเดิมออกก่อน (ทะเบียนชั่วคราว / เลข กฟผ. ว่าง) แล้วค่อยใส่ค่าใหม่
    const fields = new Set(changes.map((c) => c.field));
    if (plateChanged || assetChanged) ["plate_no", "plate_province", "asset_no"].forEach((f) => fields.add(f));
    const patch = Object.fromEntries([...fields].map((f) => [f, data[f]]));

    updates.push({
      vehicle_id: current.vehicle_id,
      data,
      patch,
      changes,
      before: { orgid: current.orgid, unit_id: current.unit_id, status: current.status },
      movedOrg: current.orgid !== data.orgid || current.unit_id !== data.unit_id,
      identityChanged: plateChanged || assetChanged,
    });
  });

  // รถในฐานข้อมูลที่ไม่อยู่ในไฟล์
  //
  // "ไม่อยู่ในไฟล์" ไม่ใช่หลักฐานว่าถูกจำหน่าย ไฟล์อาจเป็นบัญชีบางส่วน
  // จึงไม่เปลี่ยนสถานะเองเด็ดขาด รายงานออกไปให้คนเห็นรายชื่อก่อนตัดสินใจ
  // และนับเฉพาะรถที่สถานะใช้งาน เพราะรถที่จำหน่ายหรือระงับอยู่แล้วไม่ต้องทำอะไร
  const missing = existing
    .filter((v) => v.status === VEHICLE_STATUS.ACTIVE)
    .filter((v) => !seenChassis.has(chassisKey(v.chassis_no)))
    .map((v) => ({
      vehicle_id: v.vehicle_id,
      asset_no: v.asset_no,
      plate: plateText(v),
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
      unchanged: unchanged.length,
      movedOrg: updates.filter((u) => u.movedOrg).length,
      identityChanged: notes.identityChanged.length,
      skipped:
        notes.noChassis.length +
        notes.duplicateInFile.length +
        notes.unknownOrg.length +
        notes.invalid.length +
        notes.plateTaken.length +
        notes.assetTaken.length,
      missingCount: missing.length,
      willRetire: retireMissing ? missing.length : 0,
    },
  };
}

// ───────────────────────────────────────────────────────────
// เขียนฐานข้อมูล
// ───────────────────────────────────────────────────────────

/**
 * เขียนตามแผนใน transaction เดียว พังกลางทางคือ rollback หมด ไม่เหลือครึ่ง ๆ
 *
 * รถที่เปลี่ยนทะเบียนหรือเลข กฟผ. เขียน 2 จังหวะ
 *   1) ปลดค่าเดิมออกก่อน (ทะเบียนชั่วคราวที่ไม่ซ้ำใคร / เลข กฟผ. เป็นค่าว่าง)
 *   2) ค่อยใส่ค่าใหม่
 * เพราะถ้ารถสองคันสลับทะเบียนกัน การเขียนทีละคันจะชน UNIQUE ตั้งแต่คันแรก
 * ทั้งที่ผลสุดท้ายไม่ชน (buildPlan ตรวจสภาพสุดท้ายไว้แล้ว)
 * รถใหม่เพิ่มหลังสุด เผื่อทะเบียนที่ใช้เป็นของรถเดิมที่เพิ่งเปลี่ยนไป
 */
async function writePlan(plan) {
  const stats = { inserted: 0, updated: 0, retired: 0 };

  await sequelize.transaction(async (t) => {
    for (const item of plan.updates.filter((u) => u.identityChanged)) {
      await ChkVehicle.update(
        { plate_no: `~tmp${item.vehicle_id}`, asset_no: null },
        { where: { vehicle_id: item.vehicle_id }, transaction: t },
      );
    }

    // เขียนเฉพาะช่องที่เปลี่ยน (patch) รถที่เหมือนเดิมไม่อยู่ใน updates อยู่แล้ว
    for (const item of plan.updates) {
      await ChkVehicle.update(item.patch, {
        where: { vehicle_id: item.vehicle_id },
        transaction: t,
      });
      stats.updated += 1;
    }

    for (const item of plan.inserts) {
      await ChkVehicle.create(item.data, { transaction: t });
      stats.inserted += 1;
    }

    // ตั้งเป็นระงับการใช้งานชั่วคราวเฉพาะเมื่อผู้ใช้ติ๊กสั่งเท่านั้น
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
    // ต้องมีทุกช่องใน FILE_FIELDS เพื่อเทียบว่ารถคันเดิมเปลี่ยนอะไร
    attributes: [
      "vehicle_id", "chassis_no", "asset_no", "plate_no", "plate_province",
      "engine_no", "brand", "vehicle_type", "first_use_date", "color",
      "orgid", "unit_id", "form_id", "status",
    ],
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
  chassisKey,
  VEHICLE_STATUS_LABEL,
  COL,
  FIRST_DATA_ROW,
};
