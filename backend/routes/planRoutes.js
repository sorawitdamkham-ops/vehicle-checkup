const express = require("express");
const router = express.Router();
const planController = require("../controllers/plancontroller");

/* Plan */
// Get
router.get("/plan/status", planController.findbystatus);
router.get("/plan/year", planController.getDistinctYears);
router.get("/plan/data", planController.findbyyear);
router.get("/plan/data/machine", planController.findbydept);
router.get("/plan/machine", planController.findmachine);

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
