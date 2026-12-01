// โหลดแบบตรวจ (หมวด + ข้อย่อย + ช่วงคะแนน) จากฐานข้อมูล ในรูปแบบวัตถุธรรมดา
const { ChkForm, ChkScoreBand, InspectionItem, InspectionSubItem } = require("../models");

async function loadTemplate(formId) {
    const form = await ChkForm.findOne({ where: { id: formId, status: 1 } });
    if (!form) return null;

    const bands = await ChkScoreBand.findAll({
        where: { form_id: formId },
        order: [["band_type", "ASC"], ["score", "DESC"]],
    });

    const items = await InspectionItem.findAll({
        where: { form_id: formId, status: 1 },
        include: [{ model: InspectionSubItem, as: "subitemList", required: false, where: { status: 1 } }],
        order: [
            ["sort_order", "ASC"],
            [{ model: InspectionSubItem, as: "subitemList" }, "sort_order", "ASC"],
        ],
    });

    return {
        form: {
            id: form.id,
            form_title: form.form_title,
            tor_min_age_months: form.tor_min_age_months,
            unfit_threshold: Number(form.unfit_threshold),
            // ค่าดิบจากฐานข้อมูล อ่านผ่าน photoSlotsOf() ของ services/photoSlots.js เสมอ
            photo_slots: form.photo_slots,
        },
        bands: bands.map((b) => ({
            band_type: b.band_type,
            over_value: b.over_value,
            up_to_value: b.up_to_value,
            score: Number(b.score),
        })),
        items: items.map((i) => ({
            item_id: i.item_id,
            item_name: i.item_name,
            item_type: i.item_type,
            total_score: i.total_score,
            sort_order: i.sort_order,
            subitems: (i.subitemList || []).map((s) => ({
                subitem_id: s.subitem_id,
                subitem_name: s.subitem_name,
                is_other: s.is_other,
                sort_order: s.sort_order,
            })),
        })),
    };
}

module.exports = { loadTemplate };