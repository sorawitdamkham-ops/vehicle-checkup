const express = require("express");
const router = express.Router();
const organizeController = require("../controllers/organizeController");

router.get("/org", organizeController.findAll);
router.get("/org/by-costctr/:costctr", organizeController.findByCostctr);

module.exports = router;
