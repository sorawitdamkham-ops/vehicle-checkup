const ChkMachine = require("../models/chk_machine");
const ChkCheckupplan = require("../models/chk_checkupplan");
const Sequelize = require("sequelize");
const { Op } = require("sequelize");

exports.findAll = async (req, res) => {
  try {
    const machines = await ChkMachine.findAll({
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

    const machine = await ChkMachine.findOne({
      where: { egatid },
    });

    if (!machine) {
      return res.status(404).json({ message: "Machine not found" });
    }

    res.status(200).json(machine);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findByDept = async (req, res) => {
  try {
    const { newdept, year } = req.params;

    if (!newdept || !year) {
      return res.status(400).json({
        message: "newdept and year are required",
      });
    }

    const existingPlans = await ChkCheckupplan.findAll({
      attributes: ["machineid"],
      where: { year },
      raw: true,
    });

    const existingMachineIds = existingPlans.map((item) => item.machineid);

    const whereCondition = {
      newdept,
      status: 1,
    };

    if (existingMachineIds.length > 0) {
      whereCondition.egatid = {
        [Op.notIn]: existingMachineIds,
      };
    }

    const machines = await ChkMachine.findAll({
      where: whereCondition,
      order: [["egatid", "ASC"]],
    });

    const machineIds = machines.map((machine) => machine.egatid);

    let lastCheckYearMap = {};

    if (machineIds.length > 0) {
      const completedPlans = await ChkCheckupplan.findAll({
        attributes: ["machineid", "year"],
        where: {
          machineid: {
            [Op.in]: machineIds,
          },
          statusid: 6,
        },
        raw: true,
      });

      completedPlans.forEach((plan) => {
        const machineid = plan.machineid;
        const planYear = Number(plan.year);

        if (
          !lastCheckYearMap[machineid] ||
          planYear > Number(lastCheckYearMap[machineid])
        ) {
          lastCheckYearMap[machineid] = plan.year;
        }
      });
    }

    const result = machines.map((machine) => {
      const plainMachine = machine.toJSON();

      return {
        ...plainMachine,
        lastCheckYear: lastCheckYearMap[plainMachine.egatid] || "-",
      };
    });

    res.status(200).json(result);
  } catch (error) {
    console.error("findByDept error:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.findAvailableAll = async (req, res) => {
  try {
    const { year } = req.params;

    if (!year) {
      return res.status(400).json({
        message: "year is required",
      });
    }

    const existingPlans = await ChkCheckupplan.findAll({
      attributes: ["machineid"],
      where: { year },
      raw: true,
    });

    const existingMachineIds = existingPlans.map((item) => item.machineid);

    const whereCondition = {
      status: 1,
    };

    if (existingMachineIds.length > 0) {
      whereCondition.egatid = {
        [Op.notIn]: existingMachineIds,
      };
    }

    const machines = await ChkMachine.findAll({
      where: whereCondition,
      order: [
        ["newdept", "ASC"],
        ["egatid", "ASC"],
      ],
    });

    res.status(200).json(machines);
  } catch (error) {
    console.error("findAvailableAll error:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.findByCost = async (req, res) => {
  try {
    const { costctr } = req.params;

    const machines = await ChkMachine.findAll({
      where: { costctr },
      order: [["egatid", "ASC"]],
    });

    res.status(200).json(machines);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// จุดเริ่มต้นของ status=1
exports.addPlan = async (req, res) => {
  try {
    const { machineIds, year, org } = req.body;

    if (
      !Array.isArray(machineIds) ||
      machineIds.length === 0 ||
      !year ||
      !org
    ) {
      return res.status(400).json({
        message: "machineIds, year and org are required",
      });
    }

    const existingPlans = await ChkCheckupplan.findAll({
      attributes: ["machineid"],
      where: {
        year,
        machineid: {
          [Op.in]: machineIds,
        },
      },
      raw: true,
    });

    const existingMachineIds = existingPlans.map((item) => item.machineid);

    const currentTimestamp = new Date();

    const newMachineStatusData = machineIds
      .filter((machineid) => !existingMachineIds.includes(machineid))
      .map((machineid) => ({
        year,
        orgid: org,
        machineid,
        statusid: 1,
        create: currentTimestamp,
        update: currentTimestamp,
      }));

    if (newMachineStatusData.length === 0) {
      return res.status(409).json({
        message: "เครื่องจักรกลที่เลือกถูกสร้างแผนแล้วทั้งหมด",
        added: 0,
      });
    }

    await ChkCheckupplan.bulkCreate(newMachineStatusData);

    res.status(201).json({
      message: "Add Machines To Plan Successfully",
      added: newMachineStatusData.length,
      skipped: existingMachineIds,
    });
  } catch (error) {
    console.error("addPlan error:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.deleteById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await ChkCheckupplan.destroy({
      where: { id },
    });

    if (!result) {
      return res.status(404).json({ message: "Machine not found" });
    }

    res.status(200).json({ message: "Machine deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getDistinctORG = async (req, res) => {
  try {
    const orgs = await ChkMachine.findAll({
      attributes: [
        [Sequelize.fn("DISTINCT", Sequelize.col("newdept")), "newdept"],
        "costctr",
      ],
      group: ["newdept", "costctr"],
      order: [["newdept", "ASC"]],
    });

    const distinctOrgs = orgs.map((item) => ({
      newdept: item.get("newdept"),
      costctr: item.get("costctr"),
    }));

    res.status(200).json(distinctOrgs);
  } catch (error) {
    console.error("getDistinctORG error:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.updateForm = async (req, res) => {
  try {
    const { egatid } = req.params;
    const { form_id } = req.body;

    const machine = await ChkMachine.findOne({
      where: { egatid },
    });

    if (!machine) {
      return res.status(404).json({ message: "Machine not found" });
    }

    machine.form_id = form_id;
    await machine.save();

    res.status(200).json({
      message: "Form updated successfully",
      machine,
    });
  } catch (error) {
    console.error("updateForm error:", error);
    res.status(500).json({ error: error.message });
  }
};
