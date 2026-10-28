const express = require("express");
const multer = require("multer");
const path = require("path");
const router = express.Router();
const vehicleController = require("../controllers/vehicleController");
const vehicleManageController = require("../controllers/vehicleManageController");
const { requireRole } = require("../middlewares/authMiddleware");
const templateController = require("../controllers/templateController");
const scoringController = require("../controllers/scoringController");
const vehicleInspectionController = require("../controllers/vehicleInspectionController");
const vehicleSignController = require("../controllers/vehicleSignController");
const vehicleInspectionFileController = require("../controllers/vehicleInspectionFileController");

// ── อัปโหลดภาพถ่ายประกอบการตรวจ ─────────────────────────
// ของเดิมรับไฟล์ทุกชนิดและไม่จำกัดขนาด ตรงนี้จำกัดเป็นรูปภาพและ 5 MB
// ตั้งชื่อไฟล์เอง ไม่ใช้ชื่อเดิมของผู้ใช้ กันอักขระแปลก ๆ และชื่อซ้ำ
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const photoUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, "uploads/"),
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname || "") || ".jpg").toLowerCase();
      const slot = req.body.file_index || "x";
      cb(null, `insp${req.params.inspection_id}-${slot}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(new Error("UNSUPPORTED_FILE_TYPE"));
  },
});

// แปลง error ของ multer ให้เป็นข้อความไทยที่หน้าเว็บแสดงได้เลย
function handlePhotoUpload(req, res, next) {
  photoUpload.single("file")(req, res, (err) => {
    if (!err) return next();

    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "ไฟล์ใหญ่เกิน 5 MB" });
    }
    if (err.message === "UNSUPPORTED_FILE_TYPE") {
      return res.status(400).json({ message: "รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP)" });
    }

    console.error("photo upload error:", err);
    return res.status(500).json({ message: "อัปโหลดรูปไม่สำเร็จ" });
  });
}

router.get("/vehicles", vehicleController.list);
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
router.get("/templates/:formId", templateController.getByFormId);
router.post("/scoring/preview", scoringController.preview);

// รายการที่ผู้ใช้คนนี้ต้องลงนาม
// ต้องประกาศก่อน "/vehicle-inspection/:inspection_id" ไม่งั้น express จะจับคำว่า
// pending-signatures ไปเป็นค่าของ :inspection_id
router.get("/vehicle-inspection/pending-signatures", vehicleSignController.pendingSignatures);

// บันทึกผลการตรวจสภาพ (สคีมาใหม่)
router.get("/vehicle-inspection/:inspection_id", vehicleInspectionController.getOne);
router.put("/vehicle-inspection/:inspection_id", vehicleInspectionController.save);

// ลงนาม 3 ขั้น
router.get("/vehicle-inspection/:inspection_id/signers", vehicleSignController.getSigners);
router.post("/vehicle-inspection/:inspection_id/signers", vehicleSignController.assignSigners);
router.post("/vehicle-inspection/:inspection_id/sign", vehicleSignController.sign);
router.post("/vehicle-inspection/:inspection_id/return", vehicleSignController.returnToInspector);

// ภาพถ่ายประกอบการตรวจ (6 ช่อง)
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

module.exports = router;