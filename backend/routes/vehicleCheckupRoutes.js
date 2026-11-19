const express = require("express");
const multer = require("multer");
const path = require("path");
const router = express.Router();
const vehicleController = require("../controllers/vehicleController");
const vehicleManageController = require("../controllers/vehicleManageController");
const { requireRole } = require("../middlewares/authMiddleware");
const scoringController = require("../controllers/scoringController");
const vehicleInspectionController = require("../controllers/vehicleInspectionController");
const vehicleInspectionStartController = require("../controllers/vehicleInspectionStartController");
const vehicleSignController = require("../controllers/vehicleSignController");
const vehicleInspectionFileController = require("../controllers/vehicleInspectionFileController");

// ── อัปโหลดไฟล์แนบของรอบตรวจ ─────────────────────────────
// ของเดิมรับไฟล์ทุกชนิดและไม่จำกัดขนาด ตรงนี้จำกัดชนิดและขนาด
// ตั้งชื่อไฟล์เอง ไม่ใช้ชื่อเดิมของผู้ใช้ กันอักขระแปลก ๆ และชื่อซ้ำ
//
// รับ HEIC/HEIF ด้วย แล้วแปลงเป็น JPEG ตอนบันทึก (services/imageConvert.js)
// เพราะคนที่ใช้ iPhone ไม่รู้ว่ารูปของตัวเองเป็นไฟล์ชนิดนี้
// และถ้าไม่แปลง หน้าเว็บจะแสดงรูปไม่ขึ้นและรายงาน PDF จะพัง
//
// ต้องตรวจ "นามสกุล" ประกอบกับ mimetype ไม่ใช่ดู mimetype อย่างเดียวเหมือนเดิม
// เพราะบางเบราว์เซอร์ส่ง .heic มาเป็น application/octet-stream คือไม่บอกชนิดเลย
// ถ้าเช็คแต่ mimetype ไฟล์ที่เราตั้งใจรับจะถูกปฏิเสธ
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // รูป HEIC ความละเอียดสูงเกิน 5 MB ได้ง่าย

const IMAGE_MIME = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const IMAGE_EXT = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"];

// เอกสารรับ PDF และรูป เพราะคนถ่ายรูปเอกสารด้วยมือถือบ่อยกว่าสแกนเป็น PDF
// ไม่รับ DOCX เพราะไฟล์ Word คือร่างที่แก้ได้ ไม่ใช่เอกสารรับรอง
// และเอาไปแสดงในรายงาน PDF ไม่ได้
const DOC_MIME = ["application/pdf", ...IMAGE_MIME];
const DOC_EXT = [".pdf", ...IMAGE_EXT];

const extOf = (name) => path.extname(name || "").toLowerCase();

function makeUploader({ allowedMime, allowedExt }) {
  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, "uploads/"),
      filename: (req, file, cb) => {
        const ext = extOf(file.originalname) || ".jpg";
        const kind = req.params.kind || "condition";
        // ใส่ชนิดลงในชื่อไฟล์เพื่อให้ไล่ย้อนได้ตอนดูในโฟลเดอร์
        // ไม่ใช้ file_index เหมือนเดิมเพราะ multer เจอไฟล์ก่อนเจอฟิลด์
        // ค่าจึงยังอ่านไม่ได้ตอนตั้งชื่อ (ของเดิมได้เป็น "x" ทุกครั้ง)
        const rand = Math.random().toString(36).slice(2, 8);
        cb(null, `insp${req.params.inspection_id}-${kind}-${Date.now()}-${rand}${ext}`);
      },
    }),
    limits: { fileSize: MAX_UPLOAD_BYTES },
    fileFilter: (req, file, cb) => {
      const okMime = allowedMime.includes(String(file.mimetype || "").toLowerCase());
      const okExt = allowedExt.includes(extOf(file.originalname));
      if (okMime || okExt) return cb(null, true);
      cb(new Error("UNSUPPORTED_FILE_TYPE"));
    },
  });
}

const photoUpload = makeUploader({ allowedMime: IMAGE_MIME, allowedExt: IMAGE_EXT });
const docUpload = makeUploader({ allowedMime: DOC_MIME, allowedExt: DOC_EXT });

// แปลง error ของ multer ให้เป็นข้อความไทยที่หน้าเว็บแสดงได้เลย
function runUpload(uploader, typeMessage) {
  return (req, res, next) => {
    uploader.single("file")(req, res, (err) => {
      if (!err) return next();

      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "ไฟล์ใหญ่เกิน 10 MB" });
      }
      if (err.message === "UNSUPPORTED_FILE_TYPE") {
        return res.status(400).json({ message: typeMessage });
      }

      console.error("upload error:", err);
      return res.status(500).json({ message: "อัปโหลดไฟล์ไม่สำเร็จ" });
    });
  };
}

const handlePhotoUpload = runUpload(
  photoUpload,
  "รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP, HEIC)",
);
const handleDocUpload = runUpload(
  docUpload,
  "รองรับเฉพาะไฟล์ PDF และรูปภาพ (JPG, PNG, WEBP, HEIC)",
);

// ชนิดไฟล์อยู่ใน path จึงเลือกตัวรับไฟล์ตามชนิดได้ตอนรับ request
function handleKindUpload(req, res, next) {
  const handler = req.params.kind === "modify_doc" ? handleDocUpload : handlePhotoUpload;
  return handler(req, res, next);
}

router.get("/vehicles/available", vehicleController.listAvailable);

// ── จัดการข้อมูลยานพาหนะ (เฉพาะผู้ดูแลระบบ) ──────────────
// ประกาศก่อน /vehicles/updateform/:vehicleId เพื่อไม่ให้ชนกัน
const onlySuperadmin = requireRole("superadmin");

router.get("/vehicles/manage", onlySuperadmin, vehicleManageController.list);
router.get("/vehicles/manage/options", onlySuperadmin, vehicleManageController.options);
router.get("/vehicles/manage/guess-form", onlySuperadmin, vehicleManageController.guessForm);
router.get("/vehicles/manage/:vehicle_id", onlySuperadmin, vehicleManageController.getOne);
router.post("/vehicles/manage", onlySuperadmin, vehicleManageController.create);
router.put("/vehicles/manage/:vehicle_id", onlySuperadmin, vehicleManageController.update);
router.put("/vehicles/updateform/:vehicleId", vehicleController.updateForm);
router.post("/scoring/preview", scoringController.preview);

// รายการที่ผู้ใช้คนนี้ต้องลงนาม
// ต้องประกาศก่อน "/vehicle-inspection/:inspection_id" ไม่งั้น express จะจับคำว่า
// pending-signatures ไปเป็นค่าของ :inspection_id
router.get("/vehicle-inspection/pending-signatures", vehicleSignController.pendingSignatures);

// ปุ่ม "เริ่มตรวจ" ในหน้า SaveData
router.get("/vehicle-inspection/form-items/:form_id", vehicleInspectionStartController.getFormItems);
router.post("/vehicle-inspection/create", vehicleInspectionStartController.createInspection);
router.post("/vehicle-inspection/details/create", vehicleInspectionStartController.createDetails);
router.post("/vehicle-inspection/subdetails/create", vehicleInspectionStartController.createSubDetails);

// บันทึกผลการตรวจสภาพ (สคีมาใหม่)
router.get("/vehicle-inspection/:inspection_id", vehicleInspectionController.getOne);
router.put("/vehicle-inspection/:inspection_id", vehicleInspectionController.save);
// อัปเดตสีในข้อมูลรถตามสีที่ผู้ตรวจยืนยัน (เตือนอยู่ในหน้าลงนาม) เฉพาะ superadmin
router.put("/vehicle-inspection/:inspection_id/apply-color", requireRole("superadmin"), vehicleInspectionController.applyColor);

// ลงนาม 3 ขั้น
router.get("/vehicle-inspection/:inspection_id/signers", vehicleSignController.getSigners);
router.post("/vehicle-inspection/:inspection_id/signers", vehicleSignController.assignSigners);
router.post("/vehicle-inspection/:inspection_id/sign", vehicleSignController.sign);
router.post("/vehicle-inspection/:inspection_id/approve", vehicleSignController.approve);
router.post("/vehicle-inspection/:inspection_id/return", vehicleSignController.returnToInspector);

// ── ไฟล์แนบของรอบตรวจ ────────────────────────────────────
// เส้นทางที่ไม่ระบุชนิด = รูปสภาพรถ 6 ช่อง (ชนิด condition) ตามพฤติกรรมเดิม
// อ้างแถวด้วยเลขช่อง 1-6 เพราะต้องตั้งชื่อช่องก่อนมีรูปได้
//
// เส้นทางที่ขึ้นต้นด้วย /files/kind/ ใช้กับชนิดที่เป็นโหมดรายการ
// (modify_photo, modify_doc) อ้างแถวด้วย id ของแถว
// ใส่คำว่า kind คั่นไว้เพื่อให้จำนวนช่วงของ path ไม่ซ้อนกับเส้นทางเดิมเลย
router.get("/vehicle-inspection/:inspection_id/files", vehicleInspectionFileController.list);
router.post(
  "/vehicle-inspection/:inspection_id/files",
  handlePhotoUpload,
  vehicleInspectionFileController.upload,
);
router.put(
  "/vehicle-inspection/:inspection_id/files/:file_index",
  vehicleInspectionFileController.updateTitle,
);
router.delete(
  "/vehicle-inspection/:inspection_id/files/:file_index",
  vehicleInspectionFileController.remove,
);

router.get(
  "/vehicle-inspection/:inspection_id/files/kind/:kind",
  vehicleInspectionFileController.list,
);
router.post(
  "/vehicle-inspection/:inspection_id/files/kind/:kind",
  handleKindUpload,
  vehicleInspectionFileController.upload,
);
router.put(
  "/vehicle-inspection/:inspection_id/files/kind/:kind/:file_id",
  vehicleInspectionFileController.updateTitle,
);
router.delete(
  "/vehicle-inspection/:inspection_id/files/kind/:kind/:file_id",
  vehicleInspectionFileController.remove,
);

module.exports = router;