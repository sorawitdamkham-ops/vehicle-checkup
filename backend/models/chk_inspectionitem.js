const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const InspectionItem = sequelize.define(
  "chk_inspectionitems",
  {
    item_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
    },
    item_name: {
      type: DataTypes.STRING,
    },
    total_score: {
      type: DataTypes.INTEGER,
    },
    machinetype_id: {
      type: DataTypes.STRING,
    },
    form_id: {
      type: DataTypes.INTEGER,
    },
    status: {
      type: DataTypes.INTEGER,
    },
  },
  {
    timestamps: false,
  }
);

module.exports = InspectionItem;
