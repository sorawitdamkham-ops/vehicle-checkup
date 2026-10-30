const { ChkVehicle, ChkOrganize, ChkForm, ChkCheckupplan } = require("../models");
const { Op } = require("sequelize");

// GET /vehicles?status=1&orgid=O0002  (อ่านอย่างเดียว ส่วนเพิ่ม/แก้ไขรถไว้ทำภายหลัง)
exports.list = async (req, res) => {
  try {
    const status =
      req.query.status === undefined ? 1 : Number(req.query.status);
    if (![1, 2].includes(status))
      return res.status(400).json({ message: "status ต้องเป็น 1 หรือ 2" });

    const where = { status };
    if (req.query.orgid) where.orgid = String(req.query.orgid);

    const vehicles = await ChkVehicle.findAll({
      where,
      include: [
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
        { model: ChkForm, as: "form", attributes: ["id", "form_title"] },
      ],
      order: [
        ["orgid", "ASC"],
        ["plate_no", "ASC"],
      ],
    });
    res.json(vehicles);
  } catch (error) {
    console.error("vehicle list error:", error);
    res.status(500).json({ message: "ดึงรายการรถไม่สำเร็จ" });
  }
};

// GET /vehicles/available?orgid=O0002&year=2569&unit_id=500
// ดึงรถที่ status=1 ของหน่วยงาน (orgid + unit_id) ที่ "ยังไม่อยู่ในแผน" ของปี (year) นั้น
// พร้อมแนบ lastCheckYear (ปีล่าสุดที่ตรวจเสร็จ statusid=6)
exports.listAvailable = async (req, res) => {
  try {
    const { orgid, year } = req.query;

    if (!orgid || !year) {
      return res
        .status(400)
        .json({ message: "กรุณาระบุ orgid และ year" });
    }

    // ── หา vehicle_id ที่อยู่ในแผนของปีนี้แล้ว ──
    const existingPlans = await ChkCheckupplan.findAll({
      attributes: ["vehicle_id"],
      where: { year },
      raw: true,
    });
    const existingIds = existingPlans.map((p) => p.vehicle_id);

    // ── ดึงรถที่ยังไม่อยู่ในแผน ──
    const whereCondition = {
      orgid,
      status: 1,
    };

    // กรองตามหน่วยย่อยด้วย เพื่อให้ตรงกับที่ /org/vehicle-owners นับไว้
    //
    // ตัวเลือกใน dropdown คือคู่ (orgid, unit_id) ซึ่งระบุ "เจ้าของรถ"
    // ถ้าที่นี่กรองแต่ orgid จำนวนในวงเล็บจะไม่ตรงกับรถที่โผล่จริง
    // ตัวอย่างที่เกิดจริง ผช. ชธธ. ถือรถในชื่อตัวเอง 1 คัน
    // แต่ใต้สังกัดมี กบห-ธ. 2 คัน และ หบย-ธ. 3 คัน
    //   ไม่กรอง unit_id -> ตัวเลือกบอก 1 คัน แต่กดเข้าไปเจอ 6 คัน
    // ซึ่งเป็นการหลอกผู้ใช้ให้เห็นเลขหนึ่งแล้วได้อีกเลขหนึ่ง
    //
    // ไม่ส่ง unit_id มา = รถในชื่อฝ่าย/ผช. นั้นโดยตรง (unit_id เป็น NULL)
    // ส่งมา              = รถของกอง/แผนกนั้นเท่านั้น
    const unitId = req.query.unit_id;
    whereCondition.unit_id =
      unitId === undefined || unitId === "" || unitId === "null"
        ? null
        : Number(unitId);

    if (existingIds.length > 0) {
      whereCondition.vehicle_id = { [Op.notIn]: existingIds };
    }

    const vehicles = await ChkVehicle.findAll({
      where: whereCondition,
      include: [
        {
          model: ChkOrganize,
          as: "organization",
          attributes: ["costctr", "name"],
        },
        { model: ChkForm, as: "form", attributes: ["id", "form_title"] },
      ],
      order: [["vehicle_id", "ASC"]],
    });

    // ── หาปีที่ตรวจล่าสุด (statusid=6) ของแต่ละคัน ──
    const vehicleIds = vehicles.map((v) => v.vehicle_id);
    let lastCheckYearMap = {};

    if (vehicleIds.length > 0) {
      const completedPlans = await ChkCheckupplan.findAll({
        attributes: ["vehicle_id", "year"],
        where: {
          vehicle_id: { [Op.in]: vehicleIds },
          statusid: 6,
        },
        raw: true,
      });

      completedPlans.forEach((plan) => {
        const vid = plan.vehicle_id;
        const planYear = Number(plan.year);

        if (!lastCheckYearMap[vid] || planYear > Number(lastCheckYearMap[vid])) {
          lastCheckYearMap[vid] = plan.year;
        }
      });
    }

    // ── แนบ lastCheckYear เข้ากับแต่ละรายการ ──
    const result = vehicles.map((vehicle) => {
      const plain = vehicle.toJSON();
      return {
        ...plain,
        lastCheckYear: lastCheckYearMap[plain.vehicle_id] || "-",
      };
    });

    res.json(result);
  } catch (error) {
    console.error("listAvailable error:", error);
    res.status(500).json({ message: "ดึงรายการรถไม่สำเร็จ" });
  }
};

// PUT /vehicles/updateform/:vehicleId — อัปเดตแบบฟอร์มของยานพาหนะ
exports.updateForm = async (req, res) => {
  try {
    const { vehicleId } = req.params;
    const { form_id } = req.body;

    if (!form_id) {
      return res.status(400).json({ message: "กรุณาระบุ form_id" });
    }

    const vehicle = await ChkVehicle.findByPk(vehicleId);

    if (!vehicle) {
      return res.status(404).json({ message: "ไม่พบยานพาหนะ" });
    }

    await vehicle.update({ form_id });

    res.json({ message: "อัปเดตแบบฟอร์มเรียบร้อย" });
  } catch (error) {
    console.error("updateForm error:", error);
    res.status(500).json({ message: "อัปเดตแบบฟอร์มไม่สำเร็จ" });
  }
};