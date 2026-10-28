const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// ความสัมพันธ์ย้ายไปรวมที่ models/index.js แล้ว
const ChkCheckupplan = sequelize.define(
  "ChkCheckupplan",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    year: { type: DataTypes.INTEGER, allowNull: false },
    orgid: { type: DataTypes.STRING(11), allowNull: false },
    vehicle_id: { type: DataTypes.INTEGER, allowNull: false }, // เดิมชื่อ machineid
    statusid: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    create: { type: DataTypes.DATE, allowNull: false },
    update: { type: DataTypes.DATE, allowNull: false },
  },
  { tableName: "chk_checkupplan", timestamps: false }
);

module.exports = ChkCheckupplan;