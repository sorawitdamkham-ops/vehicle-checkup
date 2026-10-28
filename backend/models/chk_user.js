const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const ChkUser = sequelize.define(
  "ChkUser",
  {
    user_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    usercode: { type: DataTypes.STRING(20), allowNull: false, unique: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    name: { type: DataTypes.STRING(255), allowNull: false },
    position: { type: DataTypes.STRING(255), allowNull: true },
    tel: { type: DataTypes.STRING(20), allowNull: true },
    email: { type: DataTypes.STRING(255), allowNull: true },
    orgid: { type: DataTypes.STRING(8), allowNull: false }, // ฝ่าย
    unit_id: { type: DataTypes.INTEGER, allowNull: true },  // แผนกที่สังกัด (chk_orgunit)
    // ผู้ใช้งานจริงยกเลิก role "user" แล้ว เหลือ superadmin กับ admin
    role: { type: DataTypes.ENUM("superadmin", "admin"), allowNull: false, defaultValue: "admin" },
    is_active: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
    must_change_password: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 },
    failed_login_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    locked_until: { type: DataTypes.DATE, allowNull: true },
    last_login_at: { type: DataTypes.DATE, allowNull: true },
    password_changed_at: { type: DataTypes.DATE, allowNull: true },
  },
  {
    tableName: "chk_users",
    timestamps: true,            // ให้ Sequelize ดูแล created_at / updated_at
    createdAt: "created_at",
    updatedAt: "updated_at",
    // ปกติซ่อน password_hash ทุกครั้ง กันหลุดไปกับ API
    defaultScope: { attributes: { exclude: ["password_hash"] } },
    // ตอนล็อกอินเรียก ChkUser.scope("withPassword") เพื่อให้ได้ hash มาตรวจ
    scopes: { withPassword: {} },
  }
);

module.exports = ChkUser;