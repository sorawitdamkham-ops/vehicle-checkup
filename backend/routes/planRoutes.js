const express = require("express");
const router = express.Router();
const planController = require("../controllers/plancontroller");
const { authMiddleware } = require("../middlewares/authMiddleware");

/* Plan */
// Get
router.get("/plan", planController.findAll);
router.get("/plan/status", planController.findbystatus);
router.get("/plan/year", planController.getDistinctYears);
router.get("/plan/data", planController.findbyyear);
router.get("/plan/data/machine", planController.findbydept);
router.get("/plan/machine", planController.findmachine);
router.get("/plan/machine/:orgid", planController.findmachineorg);
router.get("/plan/find/:id", planController.findById);

// Update
router.put("/plan/updatestatus/:id", planController.updatestatus);

// Create
router.post("/plan/addplan", planController.addPlan);

// Delete
router.delete("/plan/delete-machines", planController.deleteSelectedMachines);

/* Form */
// Get
router.get("/form", planController.findform);

module.exports = router;
