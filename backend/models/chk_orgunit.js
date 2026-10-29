const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// กอง/แผนก ที่อยู่ใต้ฝ่าย (chk_organize เก็บฝ่ายและหน่วยที่สูงกว่าฝ่าย)
// กอง  : parent_unit_id = null เสมอ (แม่คือฝ่าย ชี้ด้วย orgid)
// แผนก : parent_unit_id = unit_id ของกอง หรือ null ถ้าขึ้นตรงกับฝ่าย
const ChkOrgUnit = sequelize.define(
  "ChkOrgUnit",
  {
    unit_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    // รหัส cost center ของ กฟผ. ใช้จับคู่ตอนนำเข้าผังองค์กรซ้ำในปีถัดไป
    costctr: { type: DataTypes.STRING(8), allowNull: true },
    orgid: { type: DataTypes.STRING(8), allowNull: false },
    parent_unit_id: { type: DataTypes.INTEGER, allowNull: true },
    unit_type: { type: DataTypes.ENUM("กอง", "แผนก"), allowNull: false },
    name: { type: DataTypes.STRING(128), allowNull: false },
    // ตัวย่อ เช่น หบพ-ห. ใช้จับคู่ตอนนำเข้าข้อมูลรถ
    abbr: { type: DataTypes.STRING(20), allowNull: true },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
  },
  {
    tableName: "chk_orgunit",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  }
);

module.exports = ChkOrgUnit;
