const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const inspecsubdetails = sequelize.define(
  "chk_inspecsubdetails",
  {
    subdetail_id: {
      type: DataTypes.INTEGER(11),
      autoIncrement: true,
      allowNull: false,
      primaryKey: true,
    },
    detail_id: {
      type: DataTypes.INTEGER(11),
      allowNull: false,
      defaultValue: 0,
    },
    subitem_id: {
      type: DataTypes.INTEGER(11),
      allowNull: false,
      defaultValue: 0,
    },
    level_score: {
      type: DataTypes.INTEGER(11),
      allowNull: true,
      defaultValue: 0,
    },
  },
  {
    tableName: "chk_inspecsubdetails",
    timestamps: false,
  },
);

module.exports = inspecsubdetails;
