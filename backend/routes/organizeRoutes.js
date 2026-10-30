const express = require("express");
const router = express.Router();
const organizeController = require("../controllers/organizeController");
const orgManageController = require("../controllers/orgManageController");
const { requireRole } = require("../middlewares/authMiddleware");

router.get("/org", organizeController.findAll);

// หน่วยงานที่มีรถ สำหรับเลือกตอนสร้างแผนตรวจ (ไม่ใช่เมนูผู้ดูแลระบบ)
// ประกาศก่อน /org/by-costctr/:costctr เพื่อไม่ให้ชนกัน
router.get("/org/vehicle-owners", organizeController.vehicleOwners);

// ── จัดการหน่วยงาน (เฉพาะผู้ดูแลระบบ) ─────────────────
// ประกาศก่อน /org/by-costctr/:costctr เพื่อความชัดเจนของเส้นทาง
router.get("/org/tree", requireRole("superadmin"), orgManageController.tree);
router.get("/org/units", orgManageController.listUnits);

router.post("/org/divisions", requireRole("superadmin"), orgManageController.createDivision);
router.put("/org/divisions/:costctr", requireRole("superadmin"), orgManageController.updateDivision);

router.post("/org/units", requireRole("superadmin"), orgManageController.createUnit);
router.put("/org/units/:unit_id", requireRole("superadmin"), orgManageController.updateUnit);
router.delete("/org/units/:unit_id", requireRole("superadmin"), orgManageController.deleteUnit);

router.get("/org/by-costctr/:costctr", organizeController.findByCostctr);

module.exports = router;
