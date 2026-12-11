// "ฝ่าย" และ "หน่วยงาน" ของรถ 1 คัน ที่ใช้แสดงในหน้าเว็บและใบรายงาน PDF
//
// ความหมายที่ใช้ทั้งระบบ (2026-12-11)
//   ฝ่าย     = ฝ่าย (หรือ ผช.) ที่รถสังกัด คือ orgid
//   หน่วยงาน = สังกัดจริงในชั้นที่ลึกที่สุด: แผนก ถ้าไม่มีใช้กอง ถ้าไม่มีอีกใช้ฝ่าย
//   รถที่ขึ้นตรงกับฝ่าย สองค่านี้จึงเท่ากัน
//
// กฎเลือกค่า
//   งานที่ส่งผลแล้ว    -> สำเนาที่จดไว้ตอนส่งผล (ไม่เปลี่ยนตามรถที่ย้ายสังกัดภายหลัง)
//   งานที่ยังไม่ส่งผล  -> สังกัดปัจจุบันของรถ
//
// ใช้เพื่อ "แสดงผล" เท่านั้น สิทธิ์ลงมือทำยังเทียบ orgid ปัจจุบันของรถ (services/orgAccess.js)

const { ChkOrganize, ChkOrgUnit } = require("../models");

// ตัวย่อ ถ้าไม่มีใช้ชื่อเต็ม
const labelOf = (x) => (x ? x.abbr || x.name || null : null);

// ── include ของ ChkVehicle ที่ ownerOf ต้องใช้ ──
const vehicleOrgInclude = { model: ChkOrganize, as: "organization", attributes: ["costctr", "name", "abbr"] };
const vehicleUnitInclude = {
  model: ChkOrgUnit,
  as: "unit",
  attributes: ["unit_id", "unit_type", "name", "abbr"],
};

// คอลัมน์ของ ChkInspection ที่ ownerOf ต้องใช้
const OWNER_SNAPSHOT_FIELDS = [
  "org_abbr_snapshot", "org_name_snapshot",
  "unit_abbr_snapshot", "division_snapshot", "section_snapshot",
];

// ตัวย่อหน่วยงานที่จะจดลงรอบตรวจตอนส่งผล (chk_inspections.unit_abbr_snapshot)
const unitLabelOf = (vehicle) => labelOf(vehicle.unit) || labelOf(vehicle.organization);

// คืน { unit, unit_name, org, org_name } ชื่อเต็มมีไว้ให้ช่องค้นหาในหน้าเว็บ
function ownerOf(vehicle, inspection) {
  const snapOrg = inspection && (inspection.org_abbr_snapshot || inspection.org_name_snapshot);
  if (snapOrg) {
    const unitName = inspection.section_snapshot || inspection.division_snapshot || inspection.org_name_snapshot || snapOrg;
    return {
      unit: inspection.unit_abbr_snapshot || inspection.section_snapshot || inspection.division_snapshot || snapOrg,
      unit_name: unitName,
      org: snapOrg,
      org_name: inspection.org_name_snapshot || snapOrg,
    };
  }

  const org = vehicle ? labelOf(vehicle.organization) || vehicle.orgid || null : null;
  const orgName = vehicle?.organization?.name || org;
  return {
    unit: vehicle ? unitLabelOf(vehicle) || org : null,
    unit_name: vehicle?.unit?.name || orgName,
    org,
    org_name: orgName,
  };
}

module.exports = { ownerOf, unitLabelOf, labelOf, vehicleOrgInclude, vehicleUnitInclude, OWNER_SNAPSHOT_FIELDS };
