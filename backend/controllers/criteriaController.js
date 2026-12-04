// เมนู "เกณฑ์คะแนนและรูปประกอบ" ในหน้าจัดการข้อมูล (เฉพาะ superadmin)
// ตรรกะ ตรวจค่า และการบันทึกอยู่ที่ services/criteriaService.js ไฟล์นี้มีแต่การรับ-ส่ง
const criteria = require("../services/criteriaService");

// GET /criteria   เกณฑ์ปัจจุบันของทุกแบบตรวจ + ประวัติการแก้ล่าสุด
exports.list = async (req, res) => {
  try {
    const [forms, logs] = await Promise.all([criteria.listCriteria(), criteria.recentLogs()]);
    return res.json({ forms, logs });
  } catch (error) {
    console.error("criteria list error:", error);
    return res.status(500).json({ message: "โหลดเกณฑ์คะแนนไม่สำเร็จ" });
  }
};

// PUT /criteria/:formId   body: { unfit_threshold, tor_min_age_months, bands: { AGE: [...], MILEAGE: [...] }, photo_slots: [รถยนต์ 8 / จักรยานยนต์ 6 ช่อง] }
exports.save = async (req, res) => {
  try {
    const formId = Number(req.params.formId);
    if (!Number.isInteger(formId)) return res.status(400).json({ message: "รหัสแบบตรวจไม่ถูกต้อง" });

    const result = await criteria.saveCriteria(formId, req.body, req.user.user_id);
    const { status, ...payload } = result;
    return res.status(status).json(payload);
  } catch (error) {
    console.error("criteria save error:", error);
    return res.status(500).json({ message: "บันทึกเกณฑ์คะแนนไม่สำเร็จ" });
  }
};
