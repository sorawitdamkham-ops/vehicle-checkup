// ภาพถ่ายประกอบการตรวจสภาพ (สคีมาใหม่)
// 1 รอบตรวจมีได้ 6 ช่อง (file_index 1-6) ผู้ตรวจตั้งชื่อช่องเอง
// ไม่บังคับว่าต้องแนบ เพราะบางสถานการณ์ผู้ตรวจอาจไม่มีรูป

const fs = require("fs");
const path = require("path");
const { ChkCheckupplan, ChkInspection, InspectionFile } = require("../models");

const MAX_SLOTS = 6;
const STATUS_DONE = 6; // เสร็จสิ้น (ปิดงานแล้ว)
const UPLOAD_DIR = path.join(__dirname, "..", "uploads");

// แก้ไขรูปได้ตามกฎเดียวกับการแก้ผลตรวจ: แก้ได้จนกว่าคนที่ 3 จะปิดงาน
// หลังปิดงานเหลือเฉพาะผู้ดูแลระบบ
async function loadEditableContext(inspectionId, user) {
  const inspection = await ChkInspection.findByPk(inspectionId);
  if (!inspection) return { error: { code: 404, message: "ไม่พบรอบการตรวจนี้" } };

  const plan = await ChkCheckupplan.findByPk(inspection.plan_id);
  if (!plan) return { error: { code: 404, message: "ไม่พบแผนการตรวจของรอบนี้" } };

  const editable = plan.statusid !== STATUS_DONE || user.role === "superadmin";

  return { inspection, plan, editable };
}

function parseSlot(value) {
  const slot = Number(value);
  return Number.isInteger(slot) && slot >= 1 && slot <= MAX_SLOTS ? slot : null;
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

// ───────────────────────────────────────────────────────────
// GET /vehicle-inspection/:inspection_id/files
// คืน 6 ช่องเสมอ ช่องที่ยังไม่มีรูปจะเป็นค่าว่าง หน้าเว็บจะได้วาดตารางได้ตรง ๆ
exports.list = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }

    const ctx = await loadEditableContext(inspectionId, req.user);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    const rows = await InspectionFile.findAll({
      where: { inspection_id: inspectionId },
      order: [["file_index", "ASC"]],
    });

    const byIndex = {};
    rows.forEach((row) => {
      byIndex[row.file_index] = row;
    });

    const slots = [];
    for (let i = 1; i <= MAX_SLOTS; i += 1) {
      const row = byIndex[i];
      slots.push({
        file_index: i,
        file_title: row ? row.file_title || "" : "",
        file_path: row && row.file_path ? row.file_path : null,
        uploaded_at: row ? row.uploaded_at : null,
      });
    }

    return res.json({ slots, editable: ctx.editable, max_slots: MAX_SLOTS });
  } catch (error) {
    console.error("list inspection files error:", error);
    return res.status(500).json({ message: "โหลดรายการภาพถ่ายไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// POST /vehicle-inspection/:inspection_id/files
// form-data: file (รูป), file_index (1-6), file_title (ไม่บังคับ)
exports.upload = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    const slot = parseSlot(req.body.file_index);

    // ตรวจความถูกต้องก่อน ถ้าไม่ผ่านต้องลบไฟล์ที่ multer รับไว้แล้วทิ้ง
    const reject = async (code, message) => {
      if (req.file) await removeFileFromDisk(req.file.filename);
      return res.status(code).json({ message });
    };

    if (!Number.isInteger(inspectionId)) return await reject(400, "inspection_id ไม่ถูกต้อง");
    if (!slot) return await reject(400, `ช่องรูปต้องอยู่ระหว่าง 1-${MAX_SLOTS}`);
    if (!req.file) return await reject(400, "ไม่พบไฟล์ที่อัปโหลด");

    const ctx = await loadEditableContext(inspectionId, req.user);
    if (ctx.error) return await reject(ctx.error.code, ctx.error.message);

    if (!ctx.editable) {
      return await reject(403, "ผลการตรวจนี้ปิดงานแล้ว แก้ไขภาพถ่ายได้เฉพาะผู้ดูแลระบบ");
    }

    const filePath = `uploads/${req.file.filename}`;

    const existing = await InspectionFile.findOne({
      where: { inspection_id: inspectionId, file_index: slot },
    });

    if (existing) {
      // เปลี่ยนรูปในช่องเดิม ลบไฟล์เก่าออกจากดิสก์ด้วย
      const oldPath = existing.file_path;

      await existing.update({
        file_path: filePath,
        file_title:
          req.body.file_title !== undefined ? req.body.file_title : existing.file_title,
        uploaded_at: new Date(),
      });

      if (oldPath && oldPath !== filePath) await removeFileFromDisk(oldPath);

      return res.json({ message: "เปลี่ยนรูปเรียบร้อย", slot: existing });
    }

    const created = await InspectionFile.create({
      inspection_id: inspectionId,
      file_index: slot,
      file_title: req.body.file_title || "",
      file_path: filePath,
      uploaded_at: new Date(),
    });

    return res.status(201).json({ message: "อัปโหลดรูปเรียบร้อย", slot: created });
  } catch (error) {
    console.error("upload inspection file error:", error);
    if (req.file) await removeFileFromDisk(req.file.filename);
    return res.status(500).json({ message: "อัปโหลดรูปไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// PUT /vehicle-inspection/:inspection_id/files/:file_index
// body: { file_title }  เปลี่ยนชื่อช่อง (ตั้งชื่อก่อนมีรูปก็ได้)
exports.updateTitle = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    const slot = parseSlot(req.params.file_index);

    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }
    if (!slot) return res.status(400).json({ message: `ช่องรูปต้องอยู่ระหว่าง 1-${MAX_SLOTS}` });

    const ctx = await loadEditableContext(inspectionId, req.user);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    if (!ctx.editable) {
      return res.status(403).json({
        message: "ผลการตรวจนี้ปิดงานแล้ว แก้ไขภาพถ่ายได้เฉพาะผู้ดูแลระบบ",
      });
    }

    const title = String((req.body && req.body.file_title) || "").slice(0, 255);

    const [row] = await InspectionFile.findOrCreate({
      where: { inspection_id: inspectionId, file_index: slot },
      defaults: {
        inspection_id: inspectionId,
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
    return res.status(500).json({ message: "บันทึกชื่อรูปไม่สำเร็จ" });
  }
};

// ───────────────────────────────────────────────────────────
// DELETE /vehicle-inspection/:inspection_id/files/:file_index
exports.remove = async (req, res) => {
  try {
    const inspectionId = Number(req.params.inspection_id);
    const slot = parseSlot(req.params.file_index);

    if (!Number.isInteger(inspectionId)) {
      return res.status(400).json({ message: "inspection_id ไม่ถูกต้อง" });
    }
    if (!slot) return res.status(400).json({ message: `ช่องรูปต้องอยู่ระหว่าง 1-${MAX_SLOTS}` });

    const ctx = await loadEditableContext(inspectionId, req.user);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });

    if (!ctx.editable) {
      return res.status(403).json({
        message: "ผลการตรวจนี้ปิดงานแล้ว แก้ไขภาพถ่ายได้เฉพาะผู้ดูแลระบบ",
      });
    }

    const row = await InspectionFile.findOne({
      where: { inspection_id: inspectionId, file_index: slot },
    });

    if (!row) return res.status(404).json({ message: "ไม่พบรูปในช่องนี้" });

    const filePath = row.file_path;
    await row.destroy();
    await removeFileFromDisk(filePath);

    return res.json({ message: "ลบรูปเรียบร้อย" });
  } catch (error) {
    console.error("delete inspection file error:", error);
    return res.status(500).json({ message: "ลบรูปไม่สำเร็จ" });
  }
};
