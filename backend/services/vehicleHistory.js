// ประวัติการตรวจทุกปีของยานพาหนะ 1 คัน (2026-12-14) ดูอย่างเดียว
// ใช้ในหน้าต่าง "ประวัติการตรวจ" ที่เปิดจากแดชบอร์ด (ทุกคน รวมคนที่ไม่ได้เข้าสู่ระบบ)
// และจากหน้าจัดการยานพาหนะ (superadmin) เห็นได้ทุกฝ่าย ตามกฎ "ดูได้ทุกฝ่าย ทำได้แค่ฝ่ายตัวเอง"
//
// 1 ปี = 1 แผน = 1 รอบตรวจ
// แสดงเฉพาะงานที่เสร็จสิ้น (สถานะ 6 อนุมัติครบและปิดงานแล้ว) ตกลงกับผู้ใช้ 2026-12-14
//   ประวัติคือผลที่จบแล้ว งานที่ยังค้างดูได้ที่หน้าบันทึกข้อมูลและแดชบอร์ดของปีนั้น
//   กรองที่นี่ คนที่ไม่ได้เข้าสู่ระบบจึงได้รับเฉพาะผลที่ปิดแล้วเช่นกัน
// คะแนนและผลผ่าน/ไม่ผ่านใช้ค่าที่บันทึกตอนปิดงาน ตรงกับแดชบอร์ด PDF และ Excel
// หน่วยงานเจ้าของ: ส่งผลแล้วใช้ค่าที่จดไว้ตอนส่งผล ยังไม่ส่งผลใช้สังกัดปัจจุบัน (services/unitLabel.js)
const { ChkVehicle, ChkCheckupplan, ChkInspection } = require("../models");
const { ownerOf, vehicleOrgInclude, vehicleUnitInclude, OWNER_SNAPSHOT_FIELDS } = require("./unitLabel");

const STATUS_DONE = 6;

// จำนวนปีที่ปิดงานแล้ว ใช้เขียนบนปุ่ม "ประวัติการตรวจ (N ปี)" ในหน้าจัดการยานพาหนะ
async function historyCount(vehicleId) {
  return ChkCheckupplan.count({ where: { vehicle_id: vehicleId, statusid: STATUS_DONE } });
}

const dateOnly = (value) => {
  if (!value) return null;
  const text = value instanceof Date ? value.toISOString() : String(value);
  return text.slice(0, 10);
};

async function vehicleHistory(vehicleId) {
  const vehicle = await ChkVehicle.findByPk(vehicleId, {
    attributes: ["vehicle_id", "plate_no", "plate_province", "asset_no", "brand", "model", "orgid", "unit_id"],
    include: [vehicleOrgInclude, vehicleUnitInclude],
  });
  if (!vehicle) return null;

  const plans = await ChkCheckupplan.findAll({
    where: { vehicle_id: vehicle.vehicle_id, statusid: STATUS_DONE },
    attributes: ["id", "year"],
    include: [
      {
        model: ChkInspection,
        as: "inspections",
        required: true,
        attributes: ["inspection_id", "inspection_date", "mile", "summary_score", "is_unfit", ...OWNER_SNAPSHOT_FIELDS],
      },
    ],
    order: [["year", "DESC"]],
  });

  const rows = plans.map((plan) => {
    const inspection = plan.inspections[0];
    return {
      year: Number(plan.year),
      inspection_id: inspection.inspection_id,
      inspection_date: dateOnly(inspection.inspection_date),
      mile: inspection.mile !== null ? Number(inspection.mile) : null,
      score: inspection.summary_score !== null ? Number(inspection.summary_score) : null,
      is_unfit: inspection.is_unfit !== null ? Boolean(inspection.is_unfit) : null,
      owner: ownerOf(vehicle, inspection),
    };
  });

  return {
    vehicle: {
      vehicle_id: vehicle.vehicle_id,
      plate_no: vehicle.plate_no,
      plate_province: vehicle.plate_province,
      asset_no: vehicle.asset_no,
      brand: vehicle.brand,
      model: vehicle.model,
    },
    rows,
  };
}

module.exports = { vehicleHistory, historyCount };
