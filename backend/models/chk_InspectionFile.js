const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const InspectionFile = sequelize.define(
  "InspectionFile",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    inspection_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    file_index: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    file_title: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    file_path: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    uploaded_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "chk_inspectionfiles",
    timestamps: false,
  }
);

module.exports = InspectionFile;
