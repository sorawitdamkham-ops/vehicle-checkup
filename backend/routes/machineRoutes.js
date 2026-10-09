const express = require("express");
const router = express.Router();
const machineController = require("../controllers/machineController");
const machinedetailController = require("../controllers/machinedetailController");

/* Machine */
// Get
router.get("/machine", machineController.findAll);
router.get("/machine/available/:year", machineController.findAvailableAll);
router.get("/machine/dept/:newdept/:year", machineController.findByDept);
router.get("/machine/costctr/:costctr", machineController.findByCost);
router.get("/machine/:egatid", machineController.findOne);

// Create
router.post("/machine/addplan", machineController.addPlan);

// Update
router.put("/machine/updateform/:egatid", machineController.updateForm);

// Delete
router.delete("/machine/:id", machineController.deleteById);

/* Machine Detail */
router.get("/detail/machine", machinedetailController.findAll);
router.get("/detail/machine/:egatid", machinedetailController.findOne);

/* Organization */
router.get("/org/machine", machineController.getDistinctORG);

module.exports = router;
