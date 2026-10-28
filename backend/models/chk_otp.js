const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// OTP สำหรับตั้งรหัสผ่านครั้งแรก และลืมรหัสผ่าน (ไม่ใช่ทางเข้าปกติ)
// เก็บเป็น hash ไม่เก็บเลข OTP ตรง ๆ
const ChkOtp = sequelize.define(
  "ChkOtp",
  {
    otp_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    purpose: { type: DataTypes.ENUM("first_setup", "reset"), allowNull: false },
    otp_hash: { type: DataTypes.STRING(255), allowNull: false },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    used_at: { type: DataTypes.DATE, allowNull: true },
    attempt_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    request_ip: { type: DataTypes.STRING(45), allowNull: true },
  },
  {
    tableName: "chk_otp",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: false,
  }
);

module.exports = ChkOtp;
