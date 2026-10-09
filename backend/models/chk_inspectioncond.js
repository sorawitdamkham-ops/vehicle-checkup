const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const InspectionCond = sequelize.define(
  "chk_inspectioncond",
  {
    cond_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    cond_code: {
      type: DataTypes.INTEGER,
    },
    cond_level: {
      type: DataTypes.INTEGER,
    },
    cond_detail: {
      type: DataTypes.STRING,
    },
  },
  {
    timestamps: false,
  },
);

module.exports = InspectionCond;
