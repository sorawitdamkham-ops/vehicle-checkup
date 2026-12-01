const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const { decimalColumn } = require("./_decimal");

// ผู้ลงนามและผู้อนุมัติของผลตรวจ (migration 021)
//   แบบใหม่: signer_role = sign (order 1) 1 คน + approve (order 2, 3) 2 คน
//   แบบเดิม: signer_role = legacy ลงนาม 3 คนตามลำดับ (งานที่ปิดก่อนเปลี่ยนขั้นตอน)
const Inspector = sequelize.define(
  "Inspector",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    inspection_id: { type: DataTypes.INTEGER, allowNull: false },
    order_approve: { type: DataTypes.INTEGER, allowNull: false },
    signer_role: {
      type: DataTypes.ENUM("legacy", "sign", "approve"),
      allowNull: false,
      defaultValue: "sign",
    },
    inspector_id: { type: DataTypes.INTEGER, allowNull: false }, // ตอนนี้ = chk_users.user_id (เดิมว่างได้)
    inspector_name: { type: DataTypes.STRING, allowNull: true },
    inspector_pos: { type: DataTypes.STRING, allowNull: true },
    inspector_tel: { type: DataTypes.STRING, allowNull: true },
    // ฝ่ายที่สังกัดตอนลงนาม (migration 025) ไม่ผูก FK เพื่อให้สำเนาอยู่รอดแม้ฝ่ายเปลี่ยนไป
    inspector_orgid: { type: DataTypes.STRING(8), allowNull: true },
    inspector_org_name: { type: DataTypes.STRING(128), allowNull: true },
    inspector_org_abbr: { type: DataTypes.STRING(20), allowNull: true },
    // ใครเป็นคนกรอกรายชื่อผู้ลงนามชุดนี้ ใช้บอกในอีเมลแจ้งเตือน
    // เผื่อกรอกรหัสพนักงานผิด คนที่ถูกใส่ชื่อมาจะรู้ว่าต้องทักใคร
    assigned_by: { type: DataTypes.INTEGER, allowNull: true },
    // คะแนนรวม ณ ตอนลงนาม ใช้เทียบว่าผลถูกแก้หลังลายเซ็นนี้หรือไม่
    score_at_sign: decimalColumn("score_at_sign", 5, 2, { allowNull: true }),
    status: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    approve_date: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "chk_inspectors", timestamps: false }
);

module.exports = Inspector;