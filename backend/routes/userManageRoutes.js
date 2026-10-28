const express = require("express");
const router = express.Router();
const userManageController = require("../controllers/userManageController");
const { requireRole } = require("../middlewares/authMiddleware");

// จัดการข้อมูลผู้ใช้งาน เฉพาะผู้ดูแลระบบ
const onlySuperadmin = requireRole("superadmin");

// ประกาศเส้นทางที่เป็นคำเฉพาะก่อน /:user_id ไม่งั้นจะถูกจับเป็น id
router.get("/users/manage/options", onlySuperadmin, userManageController.options);
router.get("/users/manage", onlySuperadmin, userManageController.list);
router.get("/users/manage/:user_id", onlySuperadmin, userManageController.getOne);

router.post("/users/manage", onlySuperadmin, userManageController.create);
router.put("/users/manage/:user_id", onlySuperadmin, userManageController.update);

router.post("/users/manage/:user_id/reset-password", onlySuperadmin, userManageController.resetPassword);
router.post("/users/manage/:user_id/unlock", onlySuperadmin, userManageController.unlock);

router.post("/users/manage/:user_id/years", onlySuperadmin, userManageController.addYear);
router.delete("/users/manage/:user_id/years/:year", onlySuperadmin, userManageController.removeYear);

module.exports = router;
