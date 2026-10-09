const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const inspectiondetails = require("./chk_inspectiondetail");
const inspector= require("./chk_inspector");

const ChkInspection = sequelize.define(
  "ChkInspection",
  {
    inspection_id: {
      type: DataTypes.INTEGER(11),
      autoIncrement: true,
      allowNull: false,
      primaryKey: true,
    },
    plan_id: {
      type: DataTypes.INTEGER(11),
      allowNull: false,
    },
    inspection_date: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    summary_score: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
    },
    currentresult: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: "",
    },
    mile: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: "",
    },
    general: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: "",
    },
    summary_result: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: "",
    },
    attach_doc: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    update_by: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  },
  {
    tableName: "chk_inspections",
    timestamps: false,
  }
);

ChkInspection.hasMany(inspectiondetails, {
  foreignKey: "inspection_id",
  as: "result",
});

ChkInspection.hasMany(inspector, {
  foreignKey: "inspection_id",
  as: "inspector",
});

module.exports = ChkInspection;
