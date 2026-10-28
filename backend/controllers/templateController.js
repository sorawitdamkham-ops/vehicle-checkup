const { loadTemplate } = require("../services/templateService");

// GET /templates/:formId  ส่งแบบตรวจ (หมวด ข้อย่อย ช่วงคะแนน เกณฑ์) ของแบบนั้น
exports.getByFormId = async (req, res) => {
    try {
        const formId = Number(req.params.formId);
        if (!Number.isInteger(formId)) return res.status(400).json({ message: "formId ไม่ถูกต้อง" });

        const template = await loadTemplate(formId);
        if (!template) return res.status(404).json({ message: "ไม่พบแบบตรวจ" });
        res.json(template);
    } catch (error) {
        console.error("template error:", error);
        res.status(500).json({ message: "ดึงแบบตรวจไม่สำเร็จ" });
    }
};