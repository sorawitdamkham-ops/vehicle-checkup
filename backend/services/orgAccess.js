// สิทธิ์ "ลงมือทำ" กับแผนการตรวจ: ทุกคนดูได้ทุกฝ่าย แต่ทำได้เฉพาะรถในฝ่ายตัวเอง
//
// กฎ: ผู้ใช้ทำได้เมื่อ orgid ของผู้ใช้ = orgid ปัจจุบันของรถ หรือเป็น superadmin
//
// เทียบตรง ๆ ได้เลยโดยไม่ต้องไล่ผังองค์กร เพราะ
//   - orgid ของผู้ใช้เก็บระดับฝ่าย (หรือ ผช.) เสมอ แผนกเก็บแยกไว้ที่ unit_id
//   - orgid ของรถก็เป็นระดับฝ่าย (หรือ ผช.) กอง/แผนกเก็บแยกไว้ที่ unit_id
// คนในแผนก หบบ-ห. จึงมี orgid เป็นของ อหท. และทำได้กับรถทุกคันใน อหท. ทันที
//
// ใช้ orgid "ปัจจุบัน" ของรถ ไม่ใช่ orgid_snapshot เพราะ snapshot มีเฉพาะหลังส่งผล
// (ตอนรอตรวจ/กำลังตรวจยังว่าง) และถ้ารถย้ายฝ่าย งานควรไปอยู่กับเจ้าของใหม่
// เป็นกฎเดียวกับ "ผู้ลงนามต้องอยู่ฝ่ายเดียวกับรถ" ใน vehicleSignController
//
// ที่ใช้: สร้าง/ลบแผน เริ่มตรวจ บันทึก/ส่งผล ไฟล์แนบ ระบุผู้ลงนาม เปลี่ยนแบบฟอร์มของรถ
// ที่ไม่ใช้: การดูรายการ PDF Excel แดชบอร์ด (ทุกคนดูได้) และการลงนาม/อนุมัติ
// (ผู้ลงนามอยู่ฝ่ายเดียวกับรถอยู่แล้ว ผู้อนุมัติเป็น superadmin)
//
// orgid ของผู้ใช้มาจาก session ตอนล็อกอิน ถ้าย้ายฝ่ายผู้ใช้ ต้องล็อกอินใหม่จึงมีผล

const { ChkCheckupplan, ChkVehicle, ChkInspection, ChkOrganize } = require("../models");

const CODE = "ORG_FORBIDDEN";

function canActOn(user, vehicleOrgid) {
  if (!user) return false;
  if (user.role === "superadmin") return true;
  return !!user.orgid && String(user.orgid) === String(vehicleOrgid || "");
}

// ข้อความบอกว่ารถเป็นของฝ่ายไหน ใช้ตัวย่อถ้ามี
async function ownerLabel(orgid) {
  if (!orgid) return "ฝ่ายอื่น";
  const org = await ChkOrganize.findByPk(orgid, { attributes: ["abbr", "name"] });
  return org ? org.abbr || org.name : orgid;
}

async function forbidden(orgid) {
  const owner = await ownerLabel(orgid);
  return {
    status: 403,
    code: CODE,
    owner,
    message: `ยานพาหนะนี้อยู่ในฝ่าย ${owner} ทำรายการได้เฉพาะผู้ใช้ในฝ่ายนั้น`,
  };
}

// คืน null = ทำได้ / คืน { status, code, message } = ทำไม่ได้
// ใช้เช็กรถทุกคัน ถ้ามีคันเดียวที่ไม่ใช่ฝ่ายเรา ปฏิเสธทั้งชุด (ไม่ทำบางส่วน)
async function checkVehicleIds(user, vehicleIds) {
  if (user && user.role === "superadmin") return null;
  const ids = [].concat(vehicleIds || []).map(Number).filter(Number.isInteger);
  if (!ids.length) return null;

  const vehicles = await ChkVehicle.findAll({
    where: { vehicle_id: ids },
    attributes: ["vehicle_id", "orgid"],
    raw: true,
  });
  const other = vehicles.find((v) => !canActOn(user, v.orgid));
  return other ? forbidden(other.orgid) : null;
}

async function checkPlanIds(user, planIds) {
  if (user && user.role === "superadmin") return null;
  const ids = [].concat(planIds || []).map(Number).filter(Number.isInteger);
  if (!ids.length) return null;

  const plans = await ChkCheckupplan.findAll({
    where: { id: ids },
    attributes: ["vehicle_id"],
    raw: true,
  });
  return checkVehicleIds(user, plans.map((p) => p.vehicle_id));
}

async function checkInspectionId(user, inspectionId) {
  if (user && user.role === "superadmin") return null;
  const inspection = await ChkInspection.findByPk(Number(inspectionId), { attributes: ["plan_id"] });
  if (!inspection) return null; // ไม่พบ ให้ endpoint ตอบ 404 ตามปกติของมันเอง
  return checkPlanIds(user, [inspection.plan_id]);
}

// ตอบกลับ 403 รูปแบบเดียวกันทุก endpoint
function sendForbidden(res, denied) {
  return res.status(denied.status).json({ message: denied.message, code: denied.code, owner: denied.owner });
}

module.exports = {
  canActOn,
  ownerLabel,
  forbidden,
  checkVehicleIds,
  checkPlanIds,
  checkInspectionId,
  sendForbidden,
};
