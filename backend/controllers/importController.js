// เมนู "นำเข้าข้อมูล" ในหน้าจัดการข้อมูล (ManageHome)
//
// ทำเป็นหน้าเว็บ ไม่ใช่คำสั่งใน cmd เพราะคนใช้จริงคือ superadmin ที่ไม่เขียนโค้ด
// ตรรกะการนำเข้าอยู่ใน services/vehicleImport.js ไฟล์นี้มีแต่การรับ-ส่ง
//
// ── ดีไซน์ 2 เฟส: ตรวจก่อน แล้วค่อยเขียน ──
//
// HTTP ไม่จำสถานะ แต่ละ request เป็นคนละการสนทนากัน เซิร์ฟเวอร์จบงานแล้วลืมทันที
// เฟสยืนยันจึงต้องมีไฟล์ติดมาด้วย มีทางเลือก 3 ทาง
//   ก. เก็บไฟล์ไว้ในดิสก์แล้วให้ token  -> มีไฟล์ค้างถ้าผู้ใช้ปิดแท็บหนี ต้องเขียนตัวเก็บกวาด
//   ข. ให้ส่งไฟล์มาใหม่พร้อมธง confirm  -> ไม่มีอะไรค้าง ไม่มี token หมดอายุ  <-- เลือกทางนี้
//   ค. เก็บผลพรีวิวไว้ใน session        -> session เก็บในหน่วยความจำ ปิดเซิร์ฟเวอร์หายหมด
//
// ผู้ใช้ไม่รู้สึกว่าต่างกัน เพราะเบราว์เซอร์ถือ object ไฟล์ไว้ในหน้าเว็บอยู่แล้ว
// เลือกไฟล์ครั้งเดียว กด 2 ครั้ง ส่วนที่ส่งไฟล์ซ้ำเกิดเบื้องหลัง
//
// ข้อแลกเปลี่ยนของทาง ข. คืออ่านและตรวจไฟล์ 2 รอบ แต่ได้ประโยชน์กลับมาคือ
// ผลที่เขียนลงฐานข้อมูลคำนวณจากฐานข้อมูล ณ วินาทีที่เขียน
// ไม่ใช่ผลที่คำนวณไว้ตอนพรีวิวซึ่งอาจล้าสมัยไปแล้ว
const vehicleImport = require("../services/vehicleImport");

// จำนวนตัวอย่างที่ส่งไปให้หน้าเว็บแสดง ไม่ส่งทั้งหมดเพื่อไม่ให้ JSON บวม
// หน้าเว็บมีตัวเลขสรุปครบอยู่แล้ว ตัวอย่างมีไว้ให้ดูว่า map ถูกไหม
const SAMPLE_LIMIT = 20;
const NOTE_LIMIT = 50;

const take = (list, n) => list.slice(0, n);

// สรุปผลให้หน้าเว็บ ใช้รูปแบบเดียวกันทั้งเฟสพรีวิวและเฟสยืนยัน
// หน้าเว็บจึงวาดผลลัพธ์ด้วยโค้ดชุดเดียว
function toResponse({ source, plan, existingCount }) {
  return {
    file: {
      sheet_name: source.sheetName,
      total_rows: source.totalRows,
      rows_read: plan.summary.rowsRead,
    },
    existing_count: existingCount,
    summary: plan.summary,

    // ตัวอย่างแถวที่จะเพิ่ม/อัปเดต ให้ผู้ใช้ตรวจตาว่าสังกัดและแบบตรวจถูกไหม
    sample_inserts: take(plan.inserts, SAMPLE_LIMIT).map((i) => i.data),
    // แถวที่จะแก้ พร้อมรายการช่องที่เปลี่ยน (เดิม -> ใหม่) รถที่เหมือนเดิมไม่อยู่ในนี้
    sample_updates: take(plan.updates, SAMPLE_LIMIT).map((u) => ({
      ...u.data,
      moved_org: u.movedOrg,
      changes: u.changes,
    })),

    // รถที่ไม่อยู่ในไฟล์ ส่งรายชื่อไปให้ดูก่อนตัดสินใจติ๊ก
    // ไม่ตัดให้สั้น เพราะถ้าเห็นว่ารายการยาวผิดปกติ ผู้ใช้ต้องรู้ว่าไฟล์ไม่ครบ
    missing: take(plan.missing, 500),
    missing_truncated: plan.missing.length > 500,

    notes: {
      no_chassis: take(plan.notes.noChassis, NOTE_LIMIT),
      duplicate_in_file: take(plan.notes.duplicateInFile, NOTE_LIMIT),
      unknown_org: take(plan.notes.unknownOrg, NOTE_LIMIT),
      invalid: take(plan.notes.invalid, NOTE_LIMIT),
      plate_taken: take(plan.notes.plateTaken, NOTE_LIMIT),
      asset_taken: take(plan.notes.assetTaken, NOTE_LIMIT),
      identity_changed: take(plan.notes.identityChanged, NOTE_LIMIT),
      paused_but_in_file: take(plan.notes.pausedButInFile, NOTE_LIMIT),
      disposed_but_in_file: take(plan.notes.disposedButInFile, NOTE_LIMIT),
    },
  };
}

// ───────────────────────────────────────────────────────────
// POST /import/vehicles
// multipart: file (.xlsx), confirm ("true" = เขียนจริง)
exports.importVehicles = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ message: "ไม่พบไฟล์ที่อัปโหลด" });
    }

    const confirm = req.body.confirm === "true" || req.body.confirm === true;
    const retireMissing = req.body.retire_missing === "true" || req.body.retire_missing === true;

    const analysis = await vehicleImport.analyze(req.file.buffer, { retireMissing });
    const payload = toResponse(analysis);

    if (!confirm) {
      return res.json({
        ...payload,
        confirmed: false,
        message: "ตรวจไฟล์เรียบร้อย ยังไม่มีการเขียนฐานข้อมูล",
      });
    }

    const stats = await vehicleImport.writePlan(analysis.plan);

    return res.json({
      ...payload,
      confirmed: true,
      written: stats,
      message: `นำเข้าเรียบร้อย เพิ่ม ${stats.inserted} คัน แก้ไข ${stats.updated} คัน`,
    });
  } catch (error) {
    console.error("import vehicles error:", error);

    // ไฟล์ที่ไม่ใช่ Excel จริง (เปลี่ยนนามสกุลมา) จะพังตอน exceljs อ่าน
    // แปลงเป็นข้อความที่ผู้ใช้อ่านรู้เรื่อง ไม่โชว์ error ของไลบรารี
    const message = /zip|xlsx|corrupt|end of central/i.test(String(error.message))
      ? "อ่านไฟล์ไม่สำเร็จ ไฟล์อาจไม่ใช่ .xlsx จริงหรือเสียหาย"
      : error.message || "นำเข้าข้อมูลไม่สำเร็จ";

    return res.status(400).json({ message });
  }
};

// ───────────────────────────────────────────────────────────
// POST /import/orgs   นำเข้าผังองค์กร (แท็บ "หน่วยงาน")
// multipart: file (.xlsx), confirm ("true" = เขียนจริง)
//
// ตรรกะอยู่ที่ services/orgImport.js ใช้ร่วมกับคำสั่ง npm run import:orgs
// ใช้ดีไซน์ 2 เฟสแบบเดียวกับนำเข้ารถ (ส่งไฟล์มาใหม่พร้อมธง confirm)
// ไม่ลบและไม่ปิดใช้งานหน่วยงานที่ไม่มีในไฟล์ จึงไม่มีตัวเลือกแบบ retire_missing
const orgImport = require("../services/orgImport");

// ตัดฟิลด์ภายในออก ส่งเฉพาะที่หน้าเว็บใช้แสดง
const orgRow = (x) => ({
  costctr: x.costctr,
  level: x.level,
  abbr: x.abbr,
  name: x.name,
  parent: x.parentCode || null,
  changes: x.changes || [],
});

function toOrgResponse({ source, cls, plan, existing, summary }) {
  const all = [...plan.organizes, ...plan.sections, ...plan.departments];
  const ofState = (state) => all.filter((x) => x.state === state);

  return {
    file: { sheet_name: source.sheetName, total_rows: source.totalRows, rows_read: summary.rows_read },
    existing,
    summary,
    // ตัวอย่างแถวที่จะเพิ่ม และแถวที่จะแก้ (พร้อมค่าเดิม -> ค่าใหม่) ให้ผู้ใช้ตรวจตาก่อนยืนยัน
    sample_new: take(ofState("new"), SAMPLE_LIMIT).map(orgRow),
    sample_changed: take(ofState("changed"), SAMPLE_LIMIT).map(orgRow),
    notes: {
      missing_org: take(plan.notes.missingOrg, NOTE_LIMIT),
      orphan_department: take(plan.notes.orphanDepartment, NOTE_LIMIT),
      abbr_taken: take(plan.notes.abbrTaken, NOTE_LIMIT),
      name_taken: take(plan.notes.nameTaken, NOTE_LIMIT),
      name_too_long: take(plan.notes.nameTooLong, NOTE_LIMIT),
      abbr_too_long: take(plan.notes.abbrTooLong, NOTE_LIMIT),
      duplicate_in_file: take(cls.dropped.duplicate, NOTE_LIMIT),
      // รหัสผิดรูปแบบมีได้เป็นพันแถว (ศูนย์ต้นทุนเครื่องจักร/สายส่ง) ส่งแค่ตัวอย่าง
      bad_code: take(cls.dropped.badCode, 10),
    },
  };
}

exports.importOrgs = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ message: "ไม่พบไฟล์ที่อัปโหลด" });
    }

    const confirm = req.body.confirm === "true" || req.body.confirm === true;

    const analysis = await orgImport.analyze(req.file.buffer);
    const payload = toOrgResponse(analysis);

    if (analysis.summary.valid === 0) {
      return res.status(400).json({
        ...payload,
        message: "ไม่พบรหัสหน่วยงาน 7 หลักในไฟล์ ตรวจว่ารหัสอยู่คอลัมน์ A และข้อมูลเริ่มแถว 4",
      });
    }

    if (!confirm) {
      return res.json({ ...payload, confirmed: false, message: "ตรวจไฟล์เรียบร้อย ยังไม่มีการเขียนฐานข้อมูล" });
    }

    const stats = await orgImport.writePlan(analysis.plan);
    const added = stats.orgInserted + stats.unitInserted;
    const updated = stats.orgUpdated + stats.unitUpdated;

    return res.json({
      ...payload,
      confirmed: true,
      written: stats,
      message: `นำเข้าเรียบร้อย เพิ่ม ${added} หน่วยงาน แก้ไข ${updated} หน่วยงาน`,
    });
  } catch (error) {
    console.error("import orgs error:", error);

    // กันเหนียว: ตัววางแผนดักชื่อ/ตัวย่อซ้ำไว้แล้ว ถ้ายังหลุดถึงฐานข้อมูล ทั้งไฟล์ถูกย้อนกลับ
    // บอกเป็นภาษาคนพร้อมค่าที่ชน แทน "Validation error"
    if (error.name === "SequelizeUniqueConstraintError") {
      const value = (error.errors || []).map((e) => e.value).filter(Boolean).join(", ");
      return res.status(409).json({
        message:
          `มีหน่วยงานชื่อหรือตัวย่อซ้ำกับที่มีอยู่แล้ว${value ? ` (${value})` : ""} ` +
          "ระบบยกเลิกการนำเข้าทั้งไฟล์ ข้อมูลเดิมไม่เปลี่ยน",
      });
    }

    const message = /zip|xlsx|corrupt|end of central/i.test(String(error.message))
      ? "อ่านไฟล์ไม่สำเร็จ ไฟล์อาจไม่ใช่ .xlsx จริงหรือเสียหาย"
      : error.message || "นำเข้าหน่วยงานไม่สำเร็จ";

    return res.status(400).json({ message });
  }
};

// ───────────────────────────────────────────────────────────
// POST /import/users   นำเข้ารายชื่อผู้ใช้งาน (แท็บ "ผู้ใช้งาน")
// multipart: file (.xlsx), year (พ.ศ. ของรายชื่อ), confirm ("true" = เขียนจริง)
//
// ตรรกะอยู่ที่ services/userImport.js ดีไซน์ 2 เฟสเหมือนนำเข้ารถ/หน่วยงาน
// ไม่ลบและไม่ปิดบัญชีคนที่ไม่อยู่ในไฟล์ ไม่แตะรหัสผ่าน/สถานะล็อก/สถานะบัญชีของคนเดิม
const userImport = require("../services/userImport");
const { validateAccessYear } = require("../services/userRules");

function toUserResponse({ source, plan, existingCount, label }) {
  // สังกัดเปลี่ยน (orgid / unit_id) รวมเป็นบรรทัดเดียวที่อ่านรู้เรื่อง
  const readable = (u) => {
    const orgChanged = u.changes.some((c) => c.field === "orgid" || c.field === "unit_id");
    const rest = u.changes.filter((c) => c.field !== "orgid" && c.field !== "unit_id");
    if (orgChanged) {
      rest.unshift({
        field: "org",
        label: "สังกัด",
        before: label(u.before.orgid, u.before.unit_id),
        after: label(u.patch.orgid ?? u.before.orgid, "unit_id" in u.patch ? u.patch.unit_id : u.before.unit_id),
      });
    }
    return rest;
  };

  return {
    file: { sheet_name: source.sheetName, total_rows: source.totalRows, rows_read: plan.summary.rowsRead },
    year: plan.year,
    existing_count: existingCount,
    summary: plan.summary,
    gain_super: plan.gainSuper,
    lose_super: plan.loseSuper.map(({ usercode, name }) => ({ usercode, name })),
    sample_inserts: take(plan.inserts, SAMPLE_LIMIT).map((i) => ({
      ...i.data,
      org_label: label(i.data.orgid, i.data.unit_id),
    })),
    sample_updates: take(plan.updates, SAMPLE_LIMIT).map((u) => ({
      usercode: u.usercode,
      name: u.name,
      changes: readable(u),
    })),
    notes: {
      invalid: take(plan.notes.invalid, NOTE_LIMIT),
      unknown_org: take(plan.notes.unknownOrg, NOTE_LIMIT),
      unknown_role: take(plan.notes.unknownRole, NOTE_LIMIT),
      duplicate_in_file: take(plan.notes.duplicateInFile, NOTE_LIMIT),
      inactive: take(plan.notes.inactive, NOTE_LIMIT),
      self_demote: take(plan.notes.selfDemote, NOTE_LIMIT),
    },
  };
}

exports.importUsers = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ message: "ไม่พบไฟล์ที่อัปโหลด" });
    }
    const yearError = validateAccessYear(req.body.year);
    if (yearError) return res.status(400).json({ message: `ปีของรายชื่อ: ${yearError}` });

    const confirm = req.body.confirm === "true" || req.body.confirm === true;
    const analysis = await userImport.analyze(req.file.buffer, {
      year: Number(req.body.year),
      actingUserId: req.user.user_id,
    });
    const payload = toUserResponse(analysis);

    if (!confirm) {
      return res.json({ ...payload, confirmed: false, message: "ตรวจไฟล์เรียบร้อย ยังไม่มีการเขียนฐานข้อมูล" });
    }

    const stats = await userImport.writePlan(analysis.plan, req.user.user_id);
    return res.json({
      ...payload,
      confirmed: true,
      written: stats,
      message: `นำเข้าเรียบร้อย เพิ่ม ${stats.inserted} คน แก้ไข ${stats.updated} คน ให้สิทธิ์ปี ${analysis.plan.year} เพิ่ม ${stats.yearGranted} คน`,
    });
  } catch (error) {
    if (!error.userFacing) console.error("import users error:", error);
    const message = error.userFacing
      ? error.message
      : /zip|xlsx|corrupt|end of central/i.test(String(error.message))
        ? "อ่านไฟล์ไม่สำเร็จ ไฟล์อาจไม่ใช่ .xlsx จริงหรือเสียหาย"
        : error.message || "นำเข้าผู้ใช้งานไม่สำเร็จ";
    return res.status(400).json({ message });
  }
};
