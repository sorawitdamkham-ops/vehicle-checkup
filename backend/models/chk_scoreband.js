const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const { decimalColumn } = require("./_decimal");

const ChkScoreBand = sequelize.define(
  "ChkScoreBand",
  {
    band_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    form_id: { type: DataTypes.INTEGER, allowNull: false },
    band_type: { type: DataTypes.ENUM("AGE", "MILEAGE"), allowNull: false },
    over_value: { type: DataTypes.INTEGER, allowNull: true },   // มากกว่าค่านี้ (null = ช่วงแรก)
    up_to_value: { type: DataTypes.INTEGER, allowNull: true },  // ไม่เกินค่านี้ (null = ไม่จำกัด)
    score: decimalColumn("score", 5, 2, { allowNull: false }),
  },
  { tableName: "chk_scorebands", timestamps: false }
);

module.exports = ChkScoreBand;