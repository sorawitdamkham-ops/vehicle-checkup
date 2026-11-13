// แดชบอร์ด (ข้อ 9) อ่านอย่างเดียว ไม่แก้ข้อมูลใด ๆ
// superadmin และ admin เห็นได้ทุกหน่วยงานเหมือนกัน (ตกลงกับผู้ใช้แล้ว)
// กติกาการนับทั้งหมดอยู่ที่ services/dashboardStats.js
const { overview, orgOptions, orgDashboard } = require("../services/dashboardStats");

// ปี พ.ศ. 4 หลัก
function readYear(req, res) {
  const year = Number(req.query.year);
  if (!Number.isInteger(year) || year < 2500 || year > 2700) {
    res.status(400).json({ message: "ระบุปีไม่ถูกต้อง" });
    return null;
  }
  return year;
}

// GET /dashboard/overview?year=2569  (9.1 ทั้ง กฟผ.)
exports.overview = async (req, res) => {
  const year = readYear(req, res);
  if (year === null) return undefined;
  try {
    return res.json(await overview(year));
  } catch (error) {
    console.error("dashboard overview error:", error);
    return res.status(500).json({ message: "โหลดข้อมูลแดชบอร์ดไม่สำเร็จ" });
  }
};

// GET /dashboard/orgs?year=2569  (รายการให้เลือกในช่อง "ดูหน่วยงาน")
exports.orgs = async (req, res) => {
  const year = readYear(req, res);
  if (year === null) return undefined;
  try {
    return res.json({ items: await orgOptions(year) });
  } catch (error) {
    console.error("dashboard orgs error:", error);
    return res.status(500).json({ message: "โหลดรายชื่อหน่วยงานไม่สำเร็จ" });
  }
};

// GET /dashboard/org/:orgid?year=2569  (9.2 รายหน่วยงาน)
exports.org = async (req, res) => {
  const year = readYear(req, res);
  if (year === null) return undefined;
  const orgid = String(req.params.orgid || "").trim().toUpperCase();
  try {
    const data = await orgDashboard(year, orgid);
    if (!data) return res.status(404).json({ message: "ไม่พบหน่วยงานนี้" });
    return res.json(data);
  } catch (error) {
    console.error("dashboard org error:", error);
    return res.status(500).json({ message: "โหลดข้อมูลแดชบอร์ดไม่สำเร็จ" });
  }
};
