// เส้นทางของเมนู "นำเข้าข้อมูล" (เฉพาะผู้ดูแลระบบ)
const express = require("express");
const multer = require("multer");
const path = require("path");
const router = express.Router();

const importController = require("../controllers/importController");
const { requireRole } = require("../middlewares/authMiddleware");

// ใช้ memoryStorage ไม่ใช่ diskStorage เพราะไฟล์ Excel อ่านแล้วทิ้ง
// ไม่ต้องเก็บไว้ จึงไม่มีไฟล์ขยะใน uploads/ ให้ต้องตามเก็บกวาดเลย
const MAX_BYTES = 10 * 1024 * 1024;

const ALLOWED_MIME = [
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
  "application/vnd.ms-excel.sheet.macroEnabled.12", // .xlsm
];

// ตรวจนามสกุลประกอบ mimetype เหมือนที่ทำกับไฟล์แนบรอบตรวจ
// เพราะบางเครื่องส่ง .xlsx มาเป็น application/octet-stream คือไม่บอกชนิดเลย
const ALLOWED_EXT = [".xlsx", ".xlsm"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const okMime = ALLOWED_MIME.includes(String(file.mimetype || "").toLowerCase());
    if (okMime || ALLOWED_EXT.includes(ext)) return cb(null, true);
    cb(new Error("UNSUPPORTED_FILE_TYPE"));
  },
});

// แปลง error ของ multer ให้เป็นข้อความไทยที่หน้าเว็บแสดงได้เลย
function handleSheetUpload(req, res, next) {
  upload.single("file")(req, res, (err) => {
    if (!err) return next();

    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "ไฟล์ใหญ่เกิน 10 MB" });
    }
    if (err.message === "UNSUPPORTED_FILE_TYPE") {
      return res.status(400).json({ message: "รองรับเฉพาะไฟล์ Excel (.xlsx)" });
    }

    console.error("import upload error:", err);
    return res.status(500).json({ message: "อัปโหลดไฟล์ไม่สำเร็จ" });
  });
}

const onlySuperadmin = requireRole("superadmin");

// เส้นทางเดียวทำทั้งตรวจและเขียน แยกด้วยธง confirm ในฟอร์มดาต้า
// ไม่แยกเป็นสอง endpoint เพราะทั้งสองเฟสต้องคิดด้วยตรรกะชุดเดียวกันเป๊ะ
// ถ้าแยกแล้ววันหลังมีคนแก้ฝั่งเดียว พรีวิวกับของจริงจะไม่ตรงกัน
router.post("/import/vehicles", onlySuperadmin, handleSheetUpload, importController.importVehicles);

// ผังองค์กร (ฝ่าย/กอง/แผนก) ควรนำเข้าก่อนรถ เพราะไฟล์รถอ้างรหัสหน่วยงาน
router.post("/import/orgs", onlySuperadmin, handleSheetUpload, importController.importOrgs);

// รายชื่อผู้ใช้งานประจำปี (ต้องนำเข้าหน่วยงานก่อน เพราะไฟล์อ้างตัวย่อหน่วยงาน)
router.post("/import/users", onlySuperadmin, handleSheetUpload, importController.importUsers);

module.exports = router;
