const Chkplan = require("../models/chk_checkupplan.js");
const ChkStatus = require("../models/chk_status.js");
const ChkInspection = require("../models/chk_inspection.js");
const ChkOrganize = require("../models/chk_organize.js");
const ChkMachine = require("../models/chk_machine.js");
const ChkForm = require("../models/chk_forms.js");
const { Sequelize } = require("sequelize");
const { Op } = require("sequelize");

exports.findAll = async (req, res) => {
  try {
    const chkplan = await Chkplan.findAll({
      attributes: [
        "year",
        "orgid",
        [Sequelize.fn("COUNT", Sequelize.col("machineid")), "machineCount"],
      ],
      group: ["year", "orgid"],
      order: [
        ["year", "ASC"],
        ["orgid", "ASC"],
      ],
    });

    const yearlySums = await Chkplan.findAll({
      attributes: [
        "year",
        [
          Sequelize.fn("COUNT", Sequelize.col("machineid")),
          "totalMachineCount",
        ],
      ],
      group: ["year"],
      order: [["year", "ASC"]],
    });

    const combinedResults = chkplan.map((item) => {
      const yearSum = yearlySums.find((sum) => sum.year === item.year);
      return {
        ...item.toJSON(),
        totalMachineCount: yearSum ? yearSum.dataValues.totalMachineCount : 0,
      };
    });

    res.status(200).json(combinedResults);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findform = async (req, res) => {
  try {
    const forms = await ChkForm.findAll({
      attributes: ["id", "form_type", "form_title"],
    });
    res.status(200).json(forms);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getDistinctYears = async (req, res) => {
  try {
    const years = await Chkplan.findAll({
      attributes: [[Sequelize.fn("DISTINCT", Sequelize.col("year")), "year"]],
      order: [["year", "ASC"]],
    });

    res.status(200).json(years);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getDistinctYearsDept = async (req, res) => {
  try {
    if (!req.session.user || !req.session.user.dept) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const dept = req.session.user.dept;

    const years = await Chkplan.findAll({
      attributes: [[Sequelize.fn("DISTINCT", Sequelize.col("year")), "year"]],
      where: { orgid: dept },
      order: [["year", "ASC"]],
    });

    res.status(200).json(years);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findById = async (req, res) => {
  try {
    const { id } = req.params;

    const idArray = id
      .split(",")
      .map(Number)
      .filter((item) => !Number.isNaN(item));

    if (idArray.length === 0) {
      return res.status(400).json({ message: "Invalid plan id" });
    }

    const item = await Chkplan.findAll({
      where: {
        id: {
          [Op.in]: idArray,
        },
      },
      include: [
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
        {
          model: ChkInspection,
          as: "inspections",
          attributes: [
            "inspection_id",
            "plan_id",
            "inspection_date",
            "summary_score",
            "summary_result",
            "currentresult",
          ],
        },
        {
          model: ChkMachine,
          as: "detail",
          attributes: ["budgetdesc", "newdept"],
          include: [
            {
              model: ChkForm,
              as: "form",
              attributes: ["id", "form_type", "form_title"],
            },
          ],
        },
      ],
      attributes: [
        "id",
        "year",
        "orgid",
        "machineid",
        "create",
        "update",
        "statusid",
      ],
      order: [["machineid", "ASC"]],
    });

    if (item.length > 0) {
      return res.status(200).json(item);
    }

    return res.status(404).json({
      message: "No items found with these IDs",
    });
  } catch (error) {
    console.error("findById error:", error);
    return res.status(500).json({ error: error.message });
  }
};

exports.findbydept = async (req, res) => {
  try {
    const { year, orgid } = req.query;

    const conditions = {};

    if (year) conditions.year = year;
    if (orgid) conditions.orgid = orgid;

    const chkplans = await Chkplan.findAll({
      where: conditions,
      include: [
        {
          model: ChkMachine,
          as: "detail",
          attributes: ["recvdd", "newdept", "budgetdesc"],
        },
      ],
      attributes: [
        "id",
        "year",
        "orgid",
        "machineid",
        "statusid",
        "create",
        "update",
      ],
      order: [["machineid", "ASC"]],
    });

    const machineIds = chkplans.map((item) => item.machineid);

    let lastCheckYearMap = {};

    if (machineIds.length > 0) {
      const completedPlans = await Chkplan.findAll({
        attributes: ["machineid", "year", "statusid"],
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

    const result = chkplans.map((plan) => {
      const plainPlan = plan.toJSON();

      return {
        ...plainPlan,
        lastCheckYear: lastCheckYearMap[plainPlan.machineid] || "-",
      };
    });

    res.status(200).json(result);
  } catch (error) {
    console.error("findbydept error:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.findbyyear = async (req, res) => {
  try {
    const { year, orgid: requestedOrgid } = req.query;
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        error: "Not authenticated",
      });
    }

    const whereCondition = {};

    if (year) {
      whereCondition.year = year;
    }

    if (user.role === "admin") {
      if (requestedOrgid) {
        whereCondition.orgid = requestedOrgid;
      }
    } else {
      if (!user.orgid) {
        return res.status(400).json({
          error: "User organization was not found",
        });
      }

      whereCondition.orgid = user.orgid;
    }

    const chkplans = await Chkplan.findAll({
      attributes: [
        "year",
        "orgid",
        [Sequelize.fn("COUNT", Sequelize.col("machineid")), "machineCount"],
      ],

      where: whereCondition,

      include: [
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
      ],

      group: [
        "ChkCheckupplan.year",
        "ChkCheckupplan.orgid",
        "organization.costctr",
        "organization.name",
      ],

      order: [
        ["year", "ASC"],
        ["orgid", "ASC"],
      ],
    });

    const totalMachineCount = chkplans.reduce(
      (total, chkplan) => total + Number(chkplan.get("machineCount") || 0),
      0,
    );

    return res.status(200).json({
      data: chkplans,
      totalMachineCount,
    });
  } catch (error) {
    console.error("findbyyear error:", error);

    return res.status(500).json({
      error: error.message,
    });
  }
};

exports.findmachine = async (req, res) => {
  try {
    const { year } = req.query;
    const user = req.user;
    if (process.env.NODE_ENV === "development") {
      console.log("USER:", user);
      console.log("YEAR:", year);
      console.log("isAuth:", req.isAuthenticated());
    }
    const whereCondition = {};

    if (year) {
      whereCondition.year = year;
    }

    if (user.role !== "admin") {
      whereCondition.orgid = user.orgid;
    }

    const machines = await Chkplan.findAll({
      where: whereCondition,
      include: [
        {
          model: ChkStatus,
          as: "status",
          attributes: ["status"],
        },
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
        {
          model: ChkInspection,
          as: "inspections",
          attributes: [
            "inspection_id",
            "plan_id",
            "inspection_date",
            "summary_score",
            "summary_result",
          ],
        },
        {
          model: ChkMachine,
          as: "detail",
          attributes: ["budgetdesc", "newdept"],
          include: [
            {
              model: ChkForm,
              as: "form",
              attributes: ["id", "form_type", "form_title"],
            },
          ],
        },
      ],
      attributes: [
        "id",
        "year",
        "orgid",
        "machineid",
        "create",
        "update",
        "statusid",
      ],
      order: [["machineid", "ASC"]],
    });

    res.status(200).json(machines);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.findmachineorg = async (req, res) => {
  try {
    const { orgid } = req.params;

    const machines = await Chkplan.findAll({
      include: [
        {
          model: ChkStatus,
          as: "status",
          attributes: ["status"],
        },
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
        {
          model: ChkInspection,
          as: "inspections",
          attributes: ["inspection_id", "plan_id", "inspection_date"],
        },
        {
          model: ChkMachine,
          as: "detail",
          attributes: ["budgetdesc"],
        },
      ],
      attributes: [
        "id",
        "year",
        "orgid",
        "machineid",
        "create",
        "update",
        "statusid",
      ],
      where: orgid ? { orgid } : {},
      order: [["machineid", "ASC"]],
    });

    res.status(200).json(machines);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updatestatus = async (req, res) => {
  const { id } = req.params;
  const { statusid: requestedStatus } = req.body;

  if (!requestedStatus) {
    return res.status(400).json({ error: "Status ID is required" });
  }

  try {
    const record = await Chkplan.findOne({ where: { id } });

    if (!record) {
      return res.status(404).json({ error: "Record not found" });
    }

    const currentStatus = record.statusid || 0;

    let finalStatus;

    if (requestedStatus === currentStatus + 1) {
      finalStatus = requestedStatus;
    } else if (requestedStatus > currentStatus + 1) {
      return res.status(400).json({
        error: "Cannot skip status steps",
      });
    } else {
      finalStatus = currentStatus;
    }

    record.statusid = finalStatus;
    await record.save();

    res.json({
      message: "Status updated successfully",
      record,
      finalStatus,
    });
  } catch (error) {
    console.error("Error updating status:", error);
    res.status(500).json({ error: "Internal Server Error" });
  }
};

exports.deleteSelectedMachines = async (req, res) => {
  try {
    const { id } = req.query;
    if (!id || id.length === 0) {
      return res
        .status(400)
        .json({ error: "No machines selected for deletion." });
    }

    await Chkplan.destroy({
      where: {
        id: id,
      },
    });

    res
      .status(200)
      .json({ message: "Selected machines deleted successfully." });
  } catch (error) {
    console.error("Error deleting machines:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.findbystatus = async (req, res) => {
  try {
    const { statusid, year, orgid: requestedOrgid } = req.query;

    const user = req.user;

    if (!user) {
      return res.status(401).json({
        error: "Not authenticated",
      });
    }

    const whereCondition = {};

    if (statusid !== undefined && statusid !== "") {
      whereCondition.statusid = statusid;
    }

    if (year) {
      whereCondition.year = year;
    }

    if (user.role === "admin") {
      if (requestedOrgid) {
        whereCondition.orgid = requestedOrgid;
      }
    } else {
      if (!user.orgid) {
        return res.status(400).json({
          error: "User organization was not found",
        });
      }

      whereCondition.orgid = user.orgid;
    }

    const machines = await Chkplan.findAll({
      include: [
        {
          model: ChkStatus,
          as: "status",
          attributes: ["status"],
        },
        {
          model: ChkInspection,
          as: "inspections",
          attributes: ["inspection_id", "plan_id", "inspection_date"],
        },
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
      ],

      attributes: [
        "id",
        "year",
        "orgid",
        "machineid",
        "create",
        "update",
        "statusid",
      ],

      where: whereCondition,

      order: [["machineid", "ASC"]],
    });

    return res.status(200).json({
      machines,
      count: machines.length,
    });
  } catch (error) {
    console.error("findbystatus error:", error);

    return res.status(500).json({
      error: error.message,
    });
  }
};
