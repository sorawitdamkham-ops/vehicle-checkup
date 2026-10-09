const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");

router.get("/auth/check", authController.checkAuth);
router.get("/login", authController.login);
router.get("/oauth/callback", authController.callback);
router.get("/logout", authController.logout);

module.exports = router;
