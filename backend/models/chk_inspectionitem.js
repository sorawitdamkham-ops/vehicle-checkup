const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// หมวดการตรวจ (6 หมวดต่อ 1 แบบตรวจ)
const InspectionItem = sequelize.define(
  "chk_inspectionitems",
  {
    item_id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    item_name: { type: DataTypes.STRING(100), allowNull: false },
    total_score: { type: DataTypes.INTEGER, allowNull: false },
    form_id: { type: DataTypes.INTEGER, allowNull: false },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
    item_type: { type: DataTypes.ENUM("AGE_MILE", "TOR", "CHECKLIST"), allowNull: false, defaultValue: "CHECKLIST" },
    sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  },
  { tableName: "chk_inspectionitems", timestamps: false }
);

module.exports = InspectionItem;