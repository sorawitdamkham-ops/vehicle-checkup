const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const inspectionSubdetail = require("../models/chk_inspecsubdetail");

const InspectionSubItem = sequelize.define(
  "chk_inspectionsubitem",
  {
    subitem_id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    subitem_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    item_id: {
      type: DataTypes.INTEGER,
    },
    cond: {
      type: DataTypes.STRING,
    },
  },
  {
    timestamps: false,
  }
);

InspectionSubItem.belongsTo(inspectionSubdetail, {
  foreignKey: "subitem_id",
  targetKey: "subitem_id",
  as: "subitems", 
});

module.exports = InspectionSubItem;
