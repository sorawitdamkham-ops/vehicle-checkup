const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const Forms = sequelize.define(
  "chk_forms",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
    },
    form_type: {
      type: DataTypes.STRING,
    },
    form_title: {
      type: DataTypes.STRING,
    },
    version: {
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

module.exports = Forms;
