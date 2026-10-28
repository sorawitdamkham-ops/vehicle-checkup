const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// ข้อย่อยในหมวด (ตัดคอลัมน์ cond ออก เพิ่ม is_other สำหรับแถว "อื่นๆ")
const InspectionSubItem = sequelize.define(
  "chk_inspectionsubitem",
  {
    subitem_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    subitem_name: { type: DataTypes.STRING(255), allowNull: false },
    item_id: { type: DataTypes.INTEGER, allowNull: false },
    is_other: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
    sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
  },
  { tableName: "chk_inspectionsubitems", timestamps: false }
);

module.exports = InspectionSubItem;