const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// กอง/แผนก ที่อยู่ใต้ฝ่าย (chk_organize ยังเป็นตารางของฝ่ายเท่านั้น)
// กอง  : parent_unit_id = null
// แผนก : parent_unit_id = unit_id ของกอง
const ChkOrgUnit = sequelize.define(
  "ChkOrgUnit",
  {
    unit_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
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
