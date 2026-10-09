const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const InspectionItem = require("./chk_inspectionitem");

const inspectiondetails = sequelize.define(
  "chk_inspectiondetails",
  {
    detail_id: {
      type: DataTypes.INTEGER(11),
      autoIncrement: true,
      allowNull: false,
      primaryKey: true,
    },
    inspection_id: {
      type: DataTypes.INTEGER(11),
      allowNull: true,
    },
    item_id: {
      type: DataTypes.INTEGER(11),
      allowNull: true,
    },
    score_received: {
      type: DataTypes.INTEGER(11),
      allowNull: true,
      defaultValue: 0,
    },
    remark: {
      type: DataTypes.STRING,
      allowNull: true,
    },
  },
  {
    tableName: "chk_inspectiondetails",
    timestamps: false,
  },
);

inspectiondetails.belongsTo(InspectionItem, {
  foreignKey: "item_id",
  as: "items",
});

module.exports = inspectiondetails;
