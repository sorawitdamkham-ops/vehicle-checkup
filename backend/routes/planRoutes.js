const express = require("express");
const router = express.Router();
const planController = require("../controllers/plancontroller");

/* Plan */
// Get
router.get("/plan/status", planController.findbystatus);
router.get("/plan/year", planController.getDistinctYears);
router.get("/plan/data", planController.findbyyear);
router.get("/plan/data/vehicles", planController.findbydept);
router.get("/plan/vehicles", planController.findVehiclePlans);
router.get("/plan/delete-permission", planController.deletePermission);

// Update
router.put("/plan/updatestatus/:id", planController.updatestatus);

// Create
router.post("/plan/addplan", planController.addPlan);

// Delete
router.delete("/plan/delete-selected", planController.deleteSelectedPlans);

/* Form */
// Get
router.get("/form", planController.findform);

module.exports = router;
