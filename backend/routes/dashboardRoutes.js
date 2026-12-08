// เส้นทางของแดชบอร์ด (ข้อ 9) ดูได้ทั้ง admin และ superadmin
const express = require("express");
const router = express.Router();
const dashboardController = require("../controllers/dashboardController");

// เปิดให้ทุกคนดูได้โดยไม่ต้องเข้าสู่ระบบ (2026-12-04 ลิงก์บนเว็บ อหท.) ด่านอยู่ที่ requireAuthExceptPublicRead ใน index.js

router.get("/dashboard/overview", dashboardController.overview);
router.get("/dashboard/orgs", dashboardController.orgs);
router.get("/dashboard/org/:orgid", dashboardController.org);

module.exports = router;
