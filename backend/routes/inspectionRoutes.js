const express = require("express");
const multer = require("multer");
const path = require("path");
const router = express.Router();
const inspectionController = require("../controllers/inspectionController.js");

// Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeName = `${Date.now()}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({ storage });

/* Inspection */

// Get
router.get("/inspection/item", inspectionController.findAll);
router.get("/inspection/item/:machinetype_id", inspectionController.findBytype);
router.get("/inspection/subitem/:item_id", inspectionController.findsubitem);
router.get("/inspection/cond/:cond_code", inspectionController.findcond);
router.get("/inspection/score/:inspection_id", inspectionController.findscore);
router.get(
  "/inspection/result/:inspection_id",
  inspectionController.inspectionresult,
);

// Create
router.post("/inspection/create", inspectionController.createInspection);
router.post("/inspection/form/create", inspectionController.createForm);
router.post(
  "/inspection/subitem/create",
  inspectionController.createSubInspection,
);

// Update
router.put("/inspection/sumscore", inspectionController.updateSummaryScores);
router.put("/inspection/updatescore/:id", inspectionController.updateScore);
router.put("/inspection/updateremark/:id", inspectionController.updateRemark);
router.put(
  "/inspection/updateinspection/:id",
  inspectionController.updateInspection,
);
router.put(
  "/inspection/updatesubinspection/:id",
  inspectionController.updateSubInspection,
);

// File Upload
router.put(
  "/inspection/attach/:inspection_id",
  upload.single("file"),
  inspectionController.attachFile,
);
router.put("/inspection/updateattachFile/:id", inspectionController.attachFile);

/* Inspector */

// Get
router.get("/inspector/:inspection_id", inspectionController.getInspectorById);

router.get(
  "/inspector/find/:inspection_id/:order_approve",
  inspectionController.findInspectorByInspectionIdAndOrderApprove,
);

// Create
router.post("/inspector/create", inspectionController.createInspector);

router.post(
  "/inspector/find-or-create/:inspection_id/:order_approve",
  inspectionController.findOrCreateInspector,
);

// Update
router.put("/inspector/update/:id", inspectionController.updateInspectorById);

router.put(
  "/inspector/update-status/:id",
  inspectionController.updateInspectorStatus,
);

module.exports = router;
