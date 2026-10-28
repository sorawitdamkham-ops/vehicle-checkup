const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// สิทธิ์ใช้งานรายปี: 1 แถว = คน 1 คน ใช้งานได้ 1 ปี
// ไม่มีแถวของปีไหน = ล็อกอินปีนั้นไม่ได้
// superadmin ไม่ต้องมีแถวในตารางนี้ (ใช้งานได้ทุกปี)
const ChkUserYear = sequelize.define(
  "ChkUserYear",
  {
    user_id: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true },
    year: { type: DataTypes.INTEGER, allowNull: false, primaryKey: true },
    created_by: { type: DataTypes.INTEGER, allowNull: true },
  },
  {
    tableName: "chk_user_year",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: false,
  }
);

module.exports = ChkUserYear;
