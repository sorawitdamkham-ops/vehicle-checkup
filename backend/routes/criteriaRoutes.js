// เส้นทางของเมนู "เกณฑ์คะแนนและรูปประกอบ"
// ล็อกสิทธิ์ superadmin ที่ระดับเส้นทาง ยิง API ตรงด้วยบัญชีอื่นจะได้ 403 เสมอ
// (การซ่อนเมนูในหน้าเว็บเป็นแค่ความสะดวก ไม่ใช่การป้องกัน)
const express = require("express");
const router = express.Router();

const criteriaController = require("../controllers/criteriaController");
const { requireRole } = require("../middlewares/authMiddleware");

const onlySuperadmin = requireRole("superadmin");

router.get("/criteria", onlySuperadmin, criteriaController.list);
router.put("/criteria/:formId", onlySuperadmin, criteriaController.save);

module.exports = router;
