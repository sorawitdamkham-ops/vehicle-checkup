const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const passwordResetController = require("../controllers/passwordResetController");

// ไม่ต้อง login ก่อน
router.post("/auth/login", authController.login);

// ลืมรหัสผ่าน (ไม่ต้อง login) 3 จังหวะ: ขอ OTP -> ยืนยัน OTP -> ตั้งรหัสใหม่
router.post("/auth/forgot-password", passwordResetController.forgotPassword);
router.post("/auth/verify-otp", passwordResetController.verifyOtp);
router.post("/auth/reset-password", passwordResetController.resetPassword);

// ต้อง login แล้ว (ตรวจ session ภายในฟังก์ชันเอง)
router.get("/auth/check", authController.checkAuth);
router.post("/auth/logout", authController.logout);
router.post("/auth/change-password", authController.changePassword);

module.exports = router;
