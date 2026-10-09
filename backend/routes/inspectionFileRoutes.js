const express = require("express");
const multer = require("multer");
const router = express.Router();
const inspectionFileController = require("../controllers/inspectionFileController");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

const upload = multer({ storage });

router.post(
  "/file/uploads",
  upload.single("file"),
  inspectionFileController.uploadFile,
);

router.post("/file/create", inspectionFileController.create);

router.get("/file/all", inspectionFileController.getAll);
router.get(
  "/file/inspection/:inspection_id",
  inspectionFileController.getByInspectionId,
);
router.get("/file/:id", inspectionFileController.getById);

router.put("/file/updatetitle", inspectionFileController.updateTitle);

module.exports = router;
