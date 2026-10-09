const ChkOrganize = require("../models/chk_organize.js");

exports.findAll = async (req, res) => {
  try {
    const chkOrganizes = await ChkOrganize.findAll({
      order: [["name", "ASC"]],
    });

    return res.status(200).json(chkOrganizes);
  } catch (error) {
    console.error("Error fetching organizations:", error);

    return res.status(500).json({
      message: "ไม่สามารถดึงข้อมูลหน่วยงานได้",
      error: error.message,
    });
  }
};

exports.findByCostctr = async (req, res) => {
  try {
    const { costctr } = req.params;

    if (!costctr) {
      return res.status(400).json({
        message: "กรุณาระบุรหัสหน่วยงาน",
      });
    }

    const organization = await ChkOrganize.findOne({
      where: {
        costctr,
      },
      attributes: ["costctr", "name", "longtext"],
    });

    if (!organization) {
      return res.status(404).json({
        message: "ไม่พบข้อมูลหน่วยงาน",
        costctr,
      });
    }

    return res.status(200).json(organization);
  } catch (error) {
    console.error("Error fetching organization:", error);

    return res.status(500).json({
      message: "ไม่สามารถดึงข้อมูลหน่วยงานได้",
      error: error.message,
    });
  }
};
