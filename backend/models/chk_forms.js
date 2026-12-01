const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const { decimalColumn } = require("./_decimal");

// แบบตรวจ: id 1-3 = รถยนต์ (01, 02, 03)  id 4 = รถจักรยานยนต์
const Forms = sequelize.define(
  "chk_forms",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    form_title: { type: DataTypes.STRING(100), allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
    tor_min_age_months: { type: DataTypes.INTEGER, allowNull: false },
    unfit_threshold: decimalColumn("unfit_threshold", 5, 2, { allowNull: false, defaultValue: 45 }),
    // ชื่อ คำแนะนำ และช่องบังคับของรูปประกอบ 6 ช่อง (migration 026, อ่านผ่าน services/photoSlots.js)
    photo_slots: { type: DataTypes.JSON, allowNull: true },
  },
  { tableName: "chk_forms", timestamps: false }
);

module.exports = Forms;