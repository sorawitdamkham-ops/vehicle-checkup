// เส้นทางของแดชบอร์ด (ข้อ 9) ดูได้ทั้ง admin และ superadmin
const express = require("express");
const router = express.Router();
const dashboardController = require("../controllers/dashboardController");
const { requireRole } = require("../middlewares/authMiddleware");

const staff = requireRole("superadmin", "admin");

router.get("/dashboard/overview", staff, dashboardController.overview);
router.get("/dashboard/orgs", staff, dashboardController.orgs);
router.get("/dashboard/org/:orgid", staff, dashboardController.org);

module.exports = router;
