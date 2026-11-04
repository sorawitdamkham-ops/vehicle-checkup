const express = require("express");
const router = express.Router();
const inspectionController = require("../controllers/inspectionController.js");

// เส้นเขียนข้อมูลของระบบเดิม (แก้คะแนน แก้ผลสรุป ลงนาม แนบไฟล์) ถูกถอดออกแล้ว
// เพราะไม่เช็คว่างานปิดหรือยัง และไม่เช็คลำดับการลงนาม
// การแก้ผลตรวจต้องผ่าน PUT /vehicle-inspection/:inspection_id
// และการลงนามต้องผ่าน /vehicle-inspection/:inspection_id/sign เท่านั้น

/* Inspection */

// Get
router.get("/inspection/item", inspectionController.findAll);
router.get("/inspection/item/:form_id", inspectionController.findBytype);
router.get("/inspection/subitem/:item_id", inspectionController.findsubitem);
router.get("/inspection/cond/:cond_code", inspectionController.findcond);
router.get("/inspection/score/:inspection_id", inspectionController.findscore);
router.get(
  "/inspection/result/:inspection_id",
  inspectionController.inspectionresult,
);

// Create (ปุ่ม "เริ่มตรวจ" ในหน้า SaveData ใช้ 3 เส้นนี้)
router.post("/inspection/create", inspectionController.createInspection);
router.post("/inspection/form/create", inspectionController.createForm);
router.post(
  "/inspection/subitem/create",
  inspectionController.createSubInspection,
);

/* Inspector */

// Get
router.get("/inspector/:inspection_id", inspectionController.getInspectorById);

router.get(
  "/inspector/find/:inspection_id/:order_approve",
  inspectionController.findInspectorByInspectionIdAndOrderApprove,
);

module.exports = router;
