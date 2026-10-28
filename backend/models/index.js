// โหลด model ทั้งหมด แล้วประกาศความสัมพันธ์ไว้ที่เดียว
// ชื่อ alias (as: "...") คงเดิมตามที่ controller เรียกใช้ จึงไม่ต้องแก้ include

const sequelize = require("../config/database");

const ChkStatus = require("./chk_status");
const ChkOrganize = require("./chk_organize");
const ChkForm = require("./chk_forms");
const ChkUser = require("./chk_user");
const ChkVehicle = require("./chk_vehicle");
const ChkCheckupplan = require("./chk_checkupplan");
const ChkInspection = require("./chk_inspection");
const InspectionItem = require("./chk_inspectionitem");
const InspectionSubItem = require("./chk_inspectionsubitem");
const inspectiondetails = require("./chk_inspectiondetail");
const inspecsubdetails = require("./chk_inspecsubdetail");
const Inspector = require("./chk_inspector");
const InspectionFile = require("./chk_InspectionFile");
const ChkScoreBand = require("./chk_scoreband");
const ChkInspectionReturn = require("./chk_inspectionreturn");
const ChkOrgUnit = require("./chk_orgunit");
const ChkUserYear = require("./chk_user_year");
const ChkOtp = require("./chk_otp");

// ---------- แผนการตรวจ ----------
ChkCheckupplan.belongsTo(ChkVehicle, { foreignKey: "vehicle_id", targetKey: "vehicle_id", as: "detail" });
ChkCheckupplan.belongsTo(ChkOrganize, { foreignKey: "orgid", targetKey: "costctr", as: "organization" });
ChkCheckupplan.belongsTo(ChkStatus, { foreignKey: "statusid", as: "status" });
ChkCheckupplan.hasMany(ChkInspection, { foreignKey: "plan_id", as: "inspections" });
ChkInspection.belongsTo(ChkCheckupplan, { foreignKey: "plan_id", as: "plan" });

// ---------- รถ ----------
ChkVehicle.belongsTo(ChkForm, { foreignKey: "form_id", targetKey: "id", as: "form" });
ChkVehicle.belongsTo(ChkOrganize, { foreignKey: "orgid", targetKey: "costctr", as: "organization" });
ChkVehicle.belongsTo(ChkOrgUnit, { foreignKey: "unit_id", as: "unit" });

// ---------- หน่วยงานย่อย (กอง/แผนก) ----------
ChkOrgUnit.belongsTo(ChkOrganize, { foreignKey: "orgid", targetKey: "costctr", as: "organization" });
ChkOrgUnit.belongsTo(ChkOrgUnit, { foreignKey: "parent_unit_id", as: "parent" });
ChkOrgUnit.hasMany(ChkOrgUnit, { foreignKey: "parent_unit_id", as: "children" });

// ---------- ผู้ใช้ ----------
ChkUser.belongsTo(ChkOrganize, { foreignKey: "orgid", targetKey: "costctr", as: "organization" });
ChkUser.belongsTo(ChkOrgUnit, { foreignKey: "unit_id", as: "unit" });

// ---------- สิทธิ์ใช้งานรายปี ----------
ChkUser.hasMany(ChkUserYear, { foreignKey: "user_id", as: "accessYears" });
ChkUserYear.belongsTo(ChkUser, { foreignKey: "user_id", as: "user" });

// ---------- OTP ----------
ChkUser.hasMany(ChkOtp, { foreignKey: "user_id", as: "otps" });
ChkOtp.belongsTo(ChkUser, { foreignKey: "user_id", as: "user" });

// ---------- ผลตรวจ ----------
ChkInspection.hasMany(inspectiondetails, { foreignKey: "inspection_id", as: "result" });
ChkInspection.hasMany(Inspector, { foreignKey: "inspection_id", as: "inspector" });
ChkInspection.hasMany(ChkInspectionReturn, { foreignKey: "inspection_id", as: "returns" });
ChkInspection.hasMany(InspectionFile, { foreignKey: "inspection_id", as: "files" });

inspectiondetails.belongsTo(InspectionItem, { foreignKey: "item_id", as: "items" });
// เดิม controller (findscore) เรียก alias นี้ แต่ไม่เคยประกาศไว้ จึงพัง ตอนนี้ประกาศแล้ว
inspectiondetails.belongsTo(ChkInspection, { foreignKey: "inspection_id", as: "SummaryScore" });
inspectiondetails.hasMany(inspecsubdetails, { foreignKey: "detail_id", as: "answers" });
inspecsubdetails.belongsTo(inspectiondetails, { foreignKey: "detail_id", as: "detail" });

// คงของเดิมไว้ตามที่ findsubitem ใช้ (join ด้วย subitem_id ทั้งสองฝั่ง แล้วกรอง detail_id ใน controller)
InspectionSubItem.belongsTo(inspecsubdetails, { foreignKey: "subitem_id", targetKey: "subitem_id", as: "subitems" });
InspectionItem.hasMany(InspectionSubItem, { foreignKey: "item_id", as: "subitemList" });

// ---------- ผู้ลงนาม / ตีกลับ ----------
Inspector.belongsTo(ChkUser, { foreignKey: "inspector_id", targetKey: "user_id", as: "user" });
ChkInspectionReturn.belongsTo(ChkUser, { foreignKey: "returned_by", targetKey: "user_id", as: "returnedBy" });

// ---------- ช่วงคะแนน ----------
ChkForm.hasMany(ChkScoreBand, { foreignKey: "form_id", as: "bands" });

module.exports = {
  sequelize,
  ChkStatus, ChkOrganize, ChkForm, ChkUser, ChkVehicle, ChkCheckupplan, ChkInspection,
  InspectionItem, InspectionSubItem, inspectiondetails, inspecsubdetails,
  Inspector, InspectionFile, ChkScoreBand, ChkInspectionReturn,
  ChkOrgUnit, ChkUserYear, ChkOtp,
};