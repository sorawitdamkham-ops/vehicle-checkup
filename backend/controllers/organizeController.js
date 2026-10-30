const ChkOrganize = require("../models/chk_organize.js");
const sequelize = require("../config/database");

// สถานะรถที่ตรวจได้ตามปกติ (1=ใช้งาน 2=จำหน่าย 3=พักการตรวจ)
// ต้องตรงกับที่ vehicleController.listAvailable กรอง ไม่งั้นจำนวนในวงเล็บ
// จะไม่ตรงกับรายการรถที่โผล่ในหน้าถัดไป
const VEHICLE_ACTIVE = 1;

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
      attributes: ["costctr", "name", "abbr"],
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

// ───────────────────────────────────────────────────────────
// GET /org/vehicle-owners?year=2569
//
// รายการ "หน่วยงานที่มีรถ" สำหรับให้เลือกตอนสร้างแผนตรวจ
//
// ทำไมไม่ใช้ /org ที่มีอยู่
//   /org คืน chk_organize ทั้งตาราง ซึ่งหลังนำเข้าผังองค์กรจริงมี 142 แถว
//   และเป็นระดับฝ่าย/ผช. เท่านั้น ทำให้
//     1. ตัวเลือกเยอะเกินจำเป็น หน่วยงานที่ไม่มีรถก็โผล่มาด้วย
//     2. เลือกละเอียดระดับกอง/แผนกไม่ได้ ทั้งที่รถ 64 คันเป็นของกอง/แผนก
//        ต้องไปสืบก่อนว่าหน่วยงานนั้นอยู่ใต้ฝ่ายไหน ซึ่งไม่ควรเป็นภาระของผู้ใช้
//
// ทิศของคำถามจึงกลับด้าน ถามจาก "ความต้องการจริง" ไม่ใช่จาก "สารบัญ"
//   เดิม  ผังองค์กรมีหน่วยงานอะไร     -> 142 ตัวเลือก
//   ใหม่  มีรถอยู่ที่หน่วยงานไหน        -> เท่าที่มีรถจริง
//
// ตัวเลือกคือคู่ (orgid, unit_id) ซึ่งเป็นตัวระบุ "เจ้าของรถ"
//   unit_id = null  รถในชื่อฝ่าย/ผช. นั้นโดยตรง
//   unit_id มีค่า   รถในชื่อกอง/แผนกนั้น
// ปน ผช./ฝ่าย/กอง/แผนก ในลิสต์เดียว เลือกครั้งเดียว และตัวเลือกไม่ทับกันเลย
// รถทุกคันอยู่ในตัวเลือกเดียวเท่านั้น ผลรวมของทุกตัวเลือกจึงเท่ากับจำนวนรถพอดี
//
// ไม่มีตัวเลือกสังเคราะห์แบบ "ทั้งฝ่าย" โดยตั้งใจ (ผู้ใช้งานตัดสินใจแล้ว)
// เพราะจะทำลายคุณสมบัติข้างบน และจะได้หน้าที่มีรถหลายหน่วยงานปนกัน
// กลับมาเป็นทางเลือกอีก ซึ่งคือปัญหาที่เมนูนี้ตั้งใจแก้
exports.vehicleOwners = async (req, res) => {
  try {
    const year = String(req.query.year || "").trim();
    if (!year) {
      return res.status(400).json({ message: "กรุณาระบุปีของแผนตรวจ" });
    }

    // available = รถที่ยังสร้างแผนของปีนี้ได้ ต้องหักคันที่มีแผนแล้วออก
    // เพราะกฎคือ 1 คันสร้างแผนได้ครั้งเดียวต่อปี
    //
    // เงื่อนไขปีต้องอยู่ใน ON ไม่ใช่ WHERE
    // ถ้าย้ายไป WHERE แถวที่ LEFT JOIN ไม่เจอจะถูกคัดออกทั้งหมด
    // (เพราะ NULL = 2569 ไม่เป็นจริง) ผลจะกลับด้าน คือเหลือแต่รถที่มีแผนแล้ว
    const [rows] = await sequelize.query(
      `SELECT
          v.orgid,
          v.unit_id,
          COUNT(*) AS owned,
          SUM(CASE WHEN pl.id IS NULL THEN 1 ELSE 0 END) AS available,
          o.abbr AS org_abbr, o.name AS org_name,
          u.unit_type, u.abbr AS unit_abbr, u.name AS unit_name,
          p.abbr AS parent_abbr, p.name AS parent_name
       FROM chk_vehicles v
       JOIN chk_organize o ON o.costctr = v.orgid
       LEFT JOIN chk_orgunit u ON u.unit_id = v.unit_id
       LEFT JOIN chk_orgunit p ON p.unit_id = u.parent_unit_id
       LEFT JOIN chk_checkupplan pl
              ON pl.vehicle_id = v.vehicle_id
             AND pl.year = :year
       WHERE v.status = :active
       GROUP BY v.orgid, v.unit_id, o.abbr, o.name,
                u.unit_type, u.abbr, u.name, p.abbr, p.name
       ORDER BY v.orgid, u.unit_type IS NULL DESC, u.unit_type, u.abbr`,
      { replacements: { year, active: VEHICLE_ACTIVE } },
    );

    // จัดกลุ่มตามฝ่าย/ผช. ต้นสังกัด เรียงหน่วยงานของฝ่ายเดียวกันไว้ติดกัน
    // และเรียงจากหน่วยใหญ่ไปเล็ก (ฝ่าย/ผช. เอง -> กอง -> แผนก)
    //
    // หน้าเว็บแสดงเป็นลิสต์แบนโดยไม่ใช้หัวกลุ่ม แต่ยังส่งเป็นกลุ่มมาให้
    // เพราะเป็นที่รวมยอดของแต่ละฝ่าย และทำให้ลำดับที่ตั้งใจไว้ไม่หลุด
    const groups = [];
    const indexByOrg = new Map();

    rows.forEach((r) => {
      if (!indexByOrg.has(r.orgid)) {
        indexByOrg.set(r.orgid, groups.length);
        groups.push({
          orgid: r.orgid,
          org_abbr: r.org_abbr,
          org_name: r.org_name,
          options: [],
          owned: 0,
          available: 0,
        });
      }

      const group = groups[indexByOrg.get(r.orgid)];
      const owned = Number(r.owned);
      const available = Number(r.available);

      group.options.push({
        orgid: r.orgid,
        unit_id: r.unit_id,
        // ตัวย่อคือสิ่งที่คนเรียกกันจริง ใช้เป็นป้ายในกล่องตัวเลือก
        // ถ้าเป็นระดับฝ่าย/ผช. ก็ใช้ตัวย่อของฝ่ายนั้นเอง
        abbr: r.unit_abbr || r.org_abbr,
        name: r.unit_name || r.org_name,
        unit_type: r.unit_type || null,
        // กองที่แผนกนี้สังกัด มีไว้แสดงเส้นทางให้ดูว่าอยู่ใต้กองไหน
        parent_abbr: r.parent_abbr || null,
        owned,
        available,
      });

      group.owned += owned;
      group.available += available;
    });

    return res.json({
      year,
      groups,
      total_options: rows.length,
      total_owned: groups.reduce((s, g) => s + g.owned, 0),
      total_available: groups.reduce((s, g) => s + g.available, 0),
    });
  } catch (error) {
    console.error("Error fetching vehicle owners:", error);

    return res.status(500).json({
      message: "ไม่สามารถดึงรายการหน่วยงานที่มีรถได้",
      error: error.message,
    });
  }
};
