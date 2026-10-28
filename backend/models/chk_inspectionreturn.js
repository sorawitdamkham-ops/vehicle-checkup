const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const ChkInspectionReturn = sequelize.define(
  "ChkInspectionReturn",
  {
    return_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    inspection_id: { type: DataTypes.INTEGER, allowNull: false },
    round_no: { type: DataTypes.INTEGER, allowNull: false },
    returned_by: { type: DataTypes.INTEGER, allowNull: false },
    returned_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    reason: { type: DataTypes.STRING(500), allowNull: false },
    snapshot: { type: DataTypes.TEXT, allowNull: true }, // JSON ในรูปข้อความ
  },
  { tableName: "chk_inspectionreturns", timestamps: false }
);

module.exports = ChkInspectionReturn;