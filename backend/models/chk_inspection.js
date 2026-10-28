const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const { decimalColumn } = require("./_decimal");

const ChkInspection = sequelize.define(
  "ChkInspection",
  {
    inspection_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    plan_id: { type: DataTypes.INTEGER, allowNull: false },
    inspection_date: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    summary_score: decimalColumn("summary_score", 5, 2, { allowNull: true, defaultValue: 0 }),
    currentresult: { type: DataTypes.STRING(255), allowNull: true, defaultValue: "" },
    mile: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true }, // เดิมเป็นข้อความ ตอนนี้เป็นตัวเลข (กม.)
    general: { type: DataTypes.STRING(512), allowNull: true, defaultValue: "" },
    summary_result: { type: DataTypes.TEXT, allowNull: true },
    attach_doc: { type: DataTypes.TEXT, allowNull: true },
    update_by: { type: DataTypes.STRING(255), allowNull: true },
    plate_snapshot: { type: DataTypes.STRING(20), allowNull: true },
    age_years: { type: DataTypes.TINYINT.UNSIGNED, allowNull: true },
    age_months: { type: DataTypes.TINYINT.UNSIGNED, allowNull: true },
    age_source: { type: DataTypes.ENUM("calculated", "manual"), allowNull: true },
    age_score: decimalColumn("age_score", 5, 2, { allowNull: true }),
    mile_score: decimalColumn("mile_score", 5, 2, { allowNull: true }),
    tor_required: { type: DataTypes.TINYINT, allowNull: true },
    tor_result: { type: DataTypes.TINYINT, allowNull: true },
    is_unfit: { type: DataTypes.TINYINT, allowNull: true },
    return_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    locked_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "chk_inspections", timestamps: false }
);

module.exports = ChkInspection;