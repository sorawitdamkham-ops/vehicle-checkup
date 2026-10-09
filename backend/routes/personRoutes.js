const express = require('express');
const router = express.Router();
const personController = require('../controllers/personController');

router.get("/person/:personCode", personController.getPersonByCode);

module.exports = router;
