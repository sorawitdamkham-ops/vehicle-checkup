const { ChkVehicle, ChkInspection, ChkCheckupplan } = require("../models");
const { loadTemplate } = require("../services/templateService");
const { loadTemplateFor } = require("../services/criteriaService");
const { scoreInspection, sanitizeAnswers } = require("../services/scoring");

// POST /scoring/preview  คำนวณคะแนนจากคำตอบ โดยไม่บันทึกอะไรลงฐานข้อมูล
// หมายเหตุ: แบบตรวจและวันเริ่มใช้งานมาจากรถในฐานข้อมูล ไม่เชื่อค่าที่ client ส่งมา
exports.preview = async (req, res) => {
    try {
        const body = req.body || {};
        const vehicleId = Number(body.vehicle_id);
        if (!Number.isInteger(vehicleId)) return res.status(400).json({ message: "vehicle_id ไม่ถูกต้อง" });

        const vehicle = await ChkVehicle.findByPk(vehicleId);
        if (!vehicle) return res.status(404).json({ message: "ไม่พบยานพาหนะ" });

        // มีรอบตรวจ = ใช้เกณฑ์ที่ล็อกไว้ตอนเริ่มตรวจ พรีวิวจะได้ตรงกับคะแนนที่บันทึกจริง
        // ตรวจด้วยว่ารอบตรวจเป็นของรถคันนี้ ไม่งั้นยิง inspection_id ของคันอื่นมาปนได้
        let template = null;
        const inspectionId = Number(body.inspection_id);
        if (Number.isInteger(inspectionId) && inspectionId > 0) {
            const inspection = await ChkInspection.findByPk(inspectionId, { attributes: ["plan_id", "criteria_snapshot"] });
            const plan = inspection ? await ChkCheckupplan.findByPk(inspection.plan_id, { attributes: ["vehicle_id"] }) : null;
            if (plan && Number(plan.vehicle_id) === vehicleId) {
                template = await loadTemplateFor(vehicle.form_id, inspection.criteria_snapshot);
            }
        }
        if (!template) template = await loadTemplate(vehicle.form_id);
        if (!template) return res.status(404).json({ message: "ไม่พบแบบตรวจของยานพาหนะคันนี้" });

        const result = scoreInspection(template, {
            inspectionDate: body.inspection_date,
            firstUseDate: vehicle.first_use_date, // มีค่า = คำนวณอายุเอง
            ageManual: body.age_manual,           // ใช้เฉพาะรถที่ไม่ทราบวันเริ่มใช้งาน
            mileage: body.mileage,
            torResult: body.tor_result,
            torManualScore: body.tor_manual_score,
            // ข้อย่อย "อื่นๆ" ติ๊กได้แค่ "ไม่ปกติ" ต้องกรองที่นี่ด้วย
            // ไม่งั้นคะแนนที่โชว์ในหน้าให้คะแนนจะสูงกว่าคะแนนที่บันทึกได้จริง
            answers: sanitizeAnswers(template, body.answers),
        });

        res.json({
            vehicle: { vehicle_id: vehicle.vehicle_id, plate_no: vehicle.plate_no, form_id: vehicle.form_id },
            ...result,
        });
    } catch (error) {
        console.error("scoring preview error:", error);
        res.status(500).json({ message: "คำนวณคะแนนไม่สำเร็จ" });
    }
};