const ChkMachineDetail = require("../models/chk_machinedetail");

exports.findAll = async (req, res) => {
  try {
    const machines = await ChkMachineDetail.findAll({
      order: [["egatid", "ASC"]],
    });
    res.status(200).json(machines);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findOne = async (req, res) => {
  try {
    const { egatid } = req.params;
    const machine = await ChkMachineDetail.findOne({ where: { egatid } });
    if (machine) {
      res.status(200).json(machine);
    } else {
      res.status(404).json({ message: "Machine not found" });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};