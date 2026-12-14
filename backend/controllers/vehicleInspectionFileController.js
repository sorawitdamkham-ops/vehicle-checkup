// ไฟล์แนบของรอบตรวจสภาพ มี 4 ชนิด เก็บในตาราง chk_inspectionfiles ตารางเดียว
//
//   condition     รูปสภาพรถ        ช่องตายตัวตามรอบตรวจ (รถยนต์ 8 / จักรยานยนต์ 6 / รอบเก่า 6) อ้างแถวด้วย file_index
//                                   ชื่อช่องและช่องบังคับอยู่ที่ services/photoSlots.js
//   modify_photo  รูปจุดที่ดัดแปลง  โหมดรายการ อ้างแถวด้วย id
//   modify_doc    เอกสารแนบ        โหมดรายการ อ้างแถวด้วย id
//   defect_photo  รูปจุดชำรุด      โหมดรายการ อ้างแถวด้วย id ไม่บังคับ
//
// เพิ่มชนิดใหม่ใน KINDS ต้องขยาย ENUM ของคอลัมน์ file_kind ด้วยเสมอ
// (migration ใหม่ + models/chk_InspectionFile.js) ไม่งั้นอัปโหลดจะพังที่ฐานข้อมูล
//
// ความต่างของสองโหมด
//   ช่องตายตัว  กล่องเกิดก่อนรูป  -> list คืน 6 ช่องเสมอ ช่องว่างก็ส่งไป
//   รายการ      รูปเกิดก่อนกล่อง  -> list คืนเฉพาะแถวที่มีจริง หน้าเว็บมีปุ่มเพิ่ม
//
// โหมดรายการไม่ใช้ file_index (ปล่อยเป็น null) เพราะ id ที่ฐานข้อมูลรันให้
// ทำหน้าที่ทั้งตัวระบุแถวและลำดับการเรียงได้อยู่แล้ว ไม่ต้องคิวรีหาเลขถัดไป
// และไม่มีโอกาสเลขชนกันถ้าอัปโหลดพร้อมกัน
//
// ** กฎเหล็กของไฟล์นี้ **
// ทุกคิวรีที่หาแถวในตารางนี้ต้องมี file_kind อยู่ใน where
// ถ้าลืม การอัปโหลดรูปดัดแปลงจะไปทับรูปสภาพรถช่องเดียวกันแล้วลบไฟล์เก่าทิ้ง
// เสียหายโดยไม่มี error ขึ้นเลย
//
// ด้วยเหตุนี้ ค่าปริยายของ kind จึงเป็น condition
// endpoint ที่ไม่ส่ง kind มาจึงเห็นแต่รูปสภาพรถ รูปดัดแปลงจะปนเข้าหน้ารูปประกอบการตรวจ
// ไม่ได้เลยโดยโครงสร้าง ไม่ใช่เพราะเราจำได้ว่าต้องกรอง
// ส่วน pdfGenerator.js ขอรูปดัดแปลงกับเอกสารแยกต่างหาก ด้วย kind ของแต่ละชนิด

const fs = require("fs");
const path = require("path");
const { ChkCheckupplan, ChkInspection, ChkVehicle, InspectionFile } = require("../models");
const { canActOn, ownerLabel } = require("../services/orgAccess");
const { convertHeicToJpeg } = require("../services/imageConvert");
const { loadTemplateFor } = require("../services/criteriaService");
const { photoSlotsOf } = require("../services/photoSlots");
const { withContact } = require("../config/support");

const STATUS_DONE = 6; // เสร็จสิ้น (ปิดงานแล้ว)
const UPLOAD_DIR = path.join(__dirname, "..", "uploads");

// จำนวนช่องรูปสภาพรถไม่ตายตัวแล้ว: รถยนต์ 8 / รถจักรยานยนต์ 6 และรอบที่เริ่มก่อนเปลี่ยนยังเป็น 6
// ใช้ตามช่องของรอบตรวจนั้น (ชื่อที่ล็อกไว้ตอนเริ่มตรวจ) ดู slotCountOf ข้างล่าง

// เพดานกันดิสก์เต็ม ไม่ใช่ข้อจำกัดเชิงธุรกิจ
// รถที่ดัดแปลง 30 จุดไม่มีจริง ถ้าถึงเพดานนี้แปลว่ามีอะไรผิดปกติ
const LIST_HARD_CAP = 30;

const KINDS = {
  condition: { mode: "slots", noun: "รูป", label: "รูปสภาพยานพาหนะ" },
  modify_photo: { mode: "list", noun: "รูป", label: "รูปจุดที่ดัดแปลง" },
  modify_doc: { mode: "list", noun: "เอกสาร", label: "เอกสารแนบ" },
  defect_photo: { mode: "list", noun: "รูป", label: "รูปจุดชำรุด" },
};

const DEFAULT_KIND = "condition";

// ไม่ส่ง kind มา = condition ซึ่งเป็นพฤติกรรมเดิมก่อนมีฟีเจอร์นี้
function parseKind(value) {
  if (value === undefined || value === null || value === "") return DEFAULT_KIND;
  const kind = String(value);
  return KINDS[kind] ? kind : null;
}

function parseSlot(value, maxSlots) {
  const slot = Number(value);
  return Number.isInteger(slot) && slot >= 1 && slot <= maxSlots ? slot : null;
}

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// แก้ไขไฟล์แนบได้ตามกฎเดียวกับการแก้ผลตรวจ: แก้ได้จนกว่าจะอนุมัติครบและปิดงาน
// หลังปิดงานเหลือเฉพาะผู้ดูแลระบบ
// และต้องเป็นรถในฝ่ายของผู้ใช้ (services/orgAccess.js) คนนอกฝ่ายดูได้อย่างเดียว
async function loadEditableContext(inspectionId, user) {
  const inspection = await ChkInspection.findByPk(inspectionId);
  if (!inspection) return { error: { code: 404, message: "ไม่พบรอบการตรวจนี้" } };

  const plan = await ChkCheckupplan.findByPk(inspection.plan_id);
  if (!plan) return { error: { code: 404, message: "ไม่พบแผนการตรวจของรอบนี้" } };

  const vehicle = await ChkVehicle.findByPk(plan.vehicle_id, { attributes: ["orgid", "form_id"] });
  const vehicleOrgid = vehicle ? vehicle.orgid : null;
  const canAct = canActOn(user, vehicleOrgid);

  const editable = (plan.statusid !== STATUS_DONE || user?.role === "superadmin") && canAct; // ผู้ชม (user = null) แก้ไม่ได้

  return { inspection, plan, editable, canAct, vehicleOrgid, formId: vehicle ? vehicle.form_id : null };
}

// ลบไฟล์จริงออกจากดิสก์ ไม่ให้ไฟล์ขยะค้าง
// รอให้ลบเสร็จก่อนตอบกลับ เพื่อให้ผลลัพธ์แน่นอน ไม่ใช่ลบทิ้งไว้เบื้องหลัง
async function removeFileFromDisk(filePath) {
  if (!filePath) return;

  const fullPath = path.join(UPLOAD_DIR, path.basename(filePath));

  try {
    await fs.promises.unlink(fullPath);
  } catch (err) {
    // ไฟล์หายไปแล้วไม่ถือเป็นข้อผิดพลาด แค่บันทึกไว้ดู
    if (err.code !== "ENOENT") console.error("ลบไฟล์ไม่สำเร็จ:", fullPath, err.message);
  }
}

const rowJson = (row) => ({
  id: row.id,
  file_kind: row.file_kind,
  file_index: row.file_index,
  file_title: row.file_title || "",
  file_path: row.file_path || null,
  uploaded_at: row.uploaded_at,
});

// จำนวนช่องรูปสภาพรถของรอบตรวจ ตามชื่อชุดที่ล็อกไว้ตอนเริ่มตรวจ (รอบเก่า 6 / รถยนต์รอบใหม่ 8)
async function slotCountOf(ctx) {
  const template = ctx.formId ? await loadTemplateFor(ctx.formId, ctx.inspection.criteria_snapshot) : null;
  return photoSlotsOf(template).length;
}

// รวมขั้นตอนเปิดหัวเรื่องที่ทุก endpoint ต้องทำเหมือนกัน
// คืน { error } ถ้าไม่ผ่าน เพื่อให้ผู้เรียกตัดสินใจเองว่าจะเก็บกวาดไฟล์ด้วยไหม
async function prepare(req, { requireEditable }) {
  const inspectionId = Number(req.params.inspection_id);
  if (!Number.isInteger(inspectionId)) {
    return { error: { code: 400, message: "inspection_id ไม่ถูกต้อง" } };
  }

  const kind = parseKind(req.params.kind !== undefined ? req.params.kind : req.query.kind);
  if (!kind) return { error: { code: 400, message: "ชนิดไฟล์แนบไม่ถูกต้อง" } };

  const ctx = await loadEditableContext(inspectionId, req.user);
  if (ctx.error) return { error: ctx.error };

  if (requireEditable && !ctx.canAct) {
    const owner = await ownerLabel(ctx.vehicleOrgid);
    return {
      error: {
        code: 403,
        message: `ยานพาหนะนี้อยู่ในฝ่าย ${owner} ทำรายการได้เฉพาะผู้ใช้ในฝ่ายนั้น`,
      },
    };
  }

  if (requireEditable && !ctx.editable) {
    return {
      error: {
        code: 403,
        message: withContact(`ผลการตรวจนี้ปิดงานแล้ว แก้ไข${KINDS[kind].label}ไม่ได้`),
      },
    };
  }

  // โหมดช่องตายตัว: จำนวนช่องของรอบตรวจนี้
  const slotCount = KINDS[kind].mode === "slots" ? await slotCountOf(ctx) : 0;

  return { inspectionId, kind, config: KINDS[kind], editable: ctx.editable, slotCount };
}

// ───────────────────────────────────────────────────────────
// GET /vehicle-inspection/:inspection_id/files            (condition)
// GET /vehicle-inspection/:inspection_id/files/kind/:kind  (ชนิดอื่น)
exports.list = async (req, res) => {
  try {
    const p = await prepare(req, { requireEditable: false });
    if (p.error) return res.status(p.error.code).json({ message: p.error.message });

    const rows = await InspectionFile.findAll({
      where: { inspection_id: p.inspectionId, file_kind: p.kind },
      order: p.config.mode === "slots" ? [["file_index", "ASC"]] : [["id", "ASC"]],
    });

    if (p.config.mode === "list") {
      return res.json({
        mode: "list",
        kind: p.kind,
        items: rows.map(rowJson),
        editable: p.editable,
        hard_cap: LIST_HARD_CAP,
      });
    }

    // โหมดช่องตายตัว: คืนครบทุกช่องของรอบตรวจนี้เสมอ ช่องที่ยังไม่มีรูปจะเป็นค่าว่าง
    // หน้าเว็บจะได้วาดตารางได้ตรง ๆ (รูปแบบคำตอบเดิม ห้ามเปลี่ยน)
    const byIndex = {};
    rows.forEach((row) => {
      byIndex[row.file_index] = row;
    });

    const slots = [];
    for (let i = 1; i <= p.slotCount; i += 1) {
      const row = byIndex[i];
      slots.push({
        file_index: i,
        file_title: row ? row.file_title || "" : "",
        file_path: row && row.file_path ? row.file_path : null,
        uploaded_at: row ? row.uploaded_at : null,
      });
    }

    return res.json({
      mode: "slots",
      kind: p.kind,
      slots,
      editable: p.editable,
      max_slots: p.slotCount,
    });
  } catch (error) {
    console.error("list inspection files error:", error);
    return res.status(500).json({ message: "โหลดรายการไฟล์แนบไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/files            (condition, ต้องมี file_index)
// POST /vehicle-inspection/:inspection_id/files/kind/:kind  (ชนิดอื่น, สร้างแถวใหม่)
//
// ไฟล์ HEIC จะถูกแปลงเป็น JPEG ก่อนบันทึกลงฐานข้อมูล
// สิ่งที่เก็บจึงเป็น JPEG เสมอ โค้ดปลายน้ำไม่ต้องรู้เรื่อง HEIC เลย
exports.upload = async (req, res) => {
  // ตรวจความถูกต้องก่อน ถ้าไม่ผ่านต้องลบไฟล์ที่ multer รับไว้แล้วทิ้ง
  const reject = async (code, message) => {
    if (req.file) await removeFileFromDisk(req.file.filename);
    return res.status(code).json({ message });
  };

  try {
    const p = await prepare(req, { requireEditable: true });
    if (p.error) return await reject(p.error.code, p.error.message);
    if (!req.file) return await reject(400, "ไม่พบไฟล์ที่อัปโหลด");

    const slot = p.config.mode === "slots" ? parseSlot(req.body.file_index, p.slotCount) : null;
    if (p.config.mode === "slots" && !slot) {
      return await reject(400, `ช่องรูปต้องอยู่ระหว่าง 1-${p.slotCount}`);
    }

    if (p.config.mode === "list") {
      const used = await InspectionFile.count({
        where: { inspection_id: p.inspectionId, file_kind: p.kind },
      });
      if (used >= LIST_HARD_CAP) {
        return await reject(400, `แนบ${p.config.noun}ได้ไม่เกิน ${LIST_HARD_CAP} รายการ`);
      }
    }

    // แปลง HEIC เป็น JPEG ทำหลังตรวจผ่านแล้ว เพื่อไม่เสียแรงแปลงของที่จะถูกปฏิเสธ
    let storedName = req.file.filename;
    try {
      storedName = await convertHeicToJpeg(UPLOAD_DIR, req.file.filename, req.file.mimetype);
    } catch (err) {
      console.error("แปลงไฟล์ HEIC ไม่สำเร็จ:", req.file.filename, err.message);
      return await reject(400, "อ่านไฟล์รูปนี้ไม่ได้ กรุณาบันทึกเป็น JPG แล้วลองอีกครั้ง");
    }

    const filePath = `uploads/${storedName}`;
    const title = req.body.file_title !== undefined ? String(req.body.file_title).slice(0, 255) : "";

    // โหมดรายการ: แนบใหม่ = แถวใหม่เสมอ ไม่มีการทับของเดิม
    if (p.config.mode === "list") {
      const created = await InspectionFile.create({
        inspection_id: p.inspectionId,
        file_kind: p.kind,
        file_index: null,
        file_title: title,
        file_path: filePath,
        uploaded_at: new Date(),
      });

      return res.status(201).json({ message: `แนบ${p.config.noun}เรียบร้อย`, item: rowJson(created) });
    }

    // โหมดช่องตายตัว: ช่องเดิมมีรูปอยู่แล้วให้ทับ และลบไฟล์เก่าออกจากดิสก์
    const existing = await InspectionFile.findOne({
      where: { inspection_id: p.inspectionId, file_kind: p.kind, file_index: slot },
    });

    if (existing) {
      const oldPath = existing.file_path;

      await existing.update({
        file_path: filePath,
        file_title: req.body.file_title !== undefined ? title : existing.file_title,
        uploaded_at: new Date(),
      });

      if (oldPath && oldPath !== filePath) await removeFileFromDisk(oldPath);

      return res.json({ message: "เปลี่ยนรูปเรียบร้อย", slot: existing });
    }

    const created = await InspectionFile.create({
      inspection_id: p.inspectionId,
      file_kind: p.kind,
      file_index: slot,
      file_title: title,
      file_path: filePath,
      uploaded_at: new Date(),
    });

    return res.status(201).json({ message: "อัปโหลดรูปเรียบร้อย", slot: created });
  } catch (error) {
    console.error("upload inspection file error:", error);
    return await reject(500, "อัปโหลดไฟล์ไม่สำเร็จ");
  }
};

// ───────────────────────────────────────────────────────────
// PUT /vehicle-inspection/:inspection_id/files/:file_index           (condition)
// PUT /vehicle-inspection/:inspection_id/files/kind/:kind/:file_id   (ชนิดอื่น)
// body: { file_title }
//
// โหมดช่องตายตัวตั้งชื่อช่องก่อนมีรูปได้ (findOrCreate) ซึ่งเป็นพฤติกรรมเดิม
// โหมดรายการทำไม่ได้ เพราะไม่มีแถวว่างให้ตั้งชื่อ ต้องมีไฟล์ก่อนจึงมีคำกำกับ
exports.updateTitle = async (req, res) => {
  try {
    const p = await prepare(req, { requireEditable: true });
    if (p.error) return res.status(p.error.code).json({ message: p.error.message });

    const title = String((req.body && req.body.file_title) || "").slice(0, 255);

    if (p.config.mode === "list") {
      const fileId = parseId(req.params.file_id);
      if (!fileId) return res.status(400).json({ message: "รหัสไฟล์ไม่ถูกต้อง" });

      const row = await InspectionFile.findOne({
        where: { id: fileId, inspection_id: p.inspectionId, file_kind: p.kind },
      });
      if (!row) return res.status(404).json({ message: `ไม่พบ${p.config.noun}รายการนี้` });

      if (row.file_title !== title) await row.update({ file_title: title });

      return res.json({ message: "บันทึกคำกำกับเรียบร้อย", item: rowJson(row) });
    }

    const slot = parseSlot(req.params.file_index, p.slotCount);
    if (!slot) return res.status(400).json({ message: `ช่องรูปต้องอยู่ระหว่าง 1-${p.slotCount}` });

    const [row] = await InspectionFile.findOrCreate({
      where: { inspection_id: p.inspectionId, file_kind: p.kind, file_index: slot },
      defaults: {
        inspection_id: p.inspectionId,
        file_kind: p.kind,
        file_index: slot,
        file_title: title,
        file_path: "",
        uploaded_at: new Date(),
      },
    });

    if (row.file_title !== title) await row.update({ file_title: title });

    return res.json({ message: "บันทึกชื่อรูปเรียบร้อย", slot: row });
  } catch (error) {
    console.error("update inspection file title error:", error);
    return res.status(500).json({ message: "บันทึกคำกำกับไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// DELETE /vehicle-inspection/:inspection_id/files/:file_index          (condition)
// DELETE /vehicle-inspection/:inspection_id/files/kind/:kind/:file_id  (ชนิดอื่น)
exports.remove = async (req, res) => {
  try {
    const p = await prepare(req, { requireEditable: true });
    if (p.error) return res.status(p.error.code).json({ message: p.error.message });

    const where = { inspection_id: p.inspectionId, file_kind: p.kind };

    if (p.config.mode === "list") {
      const fileId = parseId(req.params.file_id);
      if (!fileId) return res.status(400).json({ message: "รหัสไฟล์ไม่ถูกต้อง" });
      where.id = fileId;
    } else {
      const slot = parseSlot(req.params.file_index, p.slotCount);
      if (!slot) return res.status(400).json({ message: `ช่องรูปต้องอยู่ระหว่าง 1-${p.slotCount}` });
      where.file_index = slot;
    }

    const row = await InspectionFile.findOne({ where });
    if (!row) return res.status(404).json({ message: `ไม่พบ${p.config.noun}รายการนี้` });

    const filePath = row.file_path;
    await row.destroy();
    await removeFileFromDisk(filePath);

    return res.json({ message: `ลบ${p.config.noun}เรียบร้อย` });
  } catch (error) {
    console.error("delete inspection file error:", error);
    return res.status(500).json({ message: "ลบไฟล์ไม่สำเร็จ" });
  }
};

// ให้ส่วนอื่นเรียกใช้ค่าคงที่ร่วมกันได้ ไม่ต้องเขียนเลขซ้ำหลายที่
module.exports.KINDS = KINDS;
module.exports.LIST_HARD_CAP = LIST_HARD_CAP;
