const express = require("express");
const router = express.Router();
const reportController = require("../controllers/reportController");
const { requireRole } = require("../middlewares/authMiddleware");

// ออกรายงานได้ทั้ง admin และ superadmin
const staff = requireRole("superadmin", "admin");

router.get("/reports/inspections/excel", staff, reportController.inspectionsExcel);

module.exports = router;
