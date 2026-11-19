const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const ChkVehicle = sequelize.define(
  "ChkVehicle",
  {
    vehicle_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    asset_no: { type: DataTypes.STRING(30), allowNull: true },
    plate_no: { type: DataTypes.STRING(20), allowNull: false },
    plate_province: { type: DataTypes.STRING(50), allowNull: false, defaultValue: "" },
    chassis_no: { type: DataTypes.STRING(50), allowNull: true },
    engine_no: { type: DataTypes.STRING(50), allowNull: true },
    brand: { type: DataTypes.STRING(100), allowNull: true },
    model: { type: DataTypes.STRING(100), allowNull: true },
    // ลักษณะ/ประเภท เช่น รถตรวจการณ์ กระบะบรรทุก (ข้อความอิสระ)
    vehicle_type: { type: DataTypes.STRING(150), allowNull: true },
    color: { type: DataTypes.STRING(50), allowNull: true }, // สีปัจจุบันของรถ (migration 023)
    fuel_type: { type: DataTypes.STRING(30), allowNull: true },
    first_use_date: { type: DataTypes.DATEONLY, allowNull: true }, // วันที่ล้วน ไม่มีเวลา ไม่มีปัญหา timezone
    form_id: { type: DataTypes.INTEGER, allowNull: false },
    orgid: { type: DataTypes.STRING(8), allowNull: false }, // ฝ่าย
    unit_id: { type: DataTypes.INTEGER, allowNull: true },  // กอง/แผนกที่ดูแล
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1 }, // 1=ใช้งาน 2=จำหน่าย
    note: { type: DataTypes.STRING(255), allowNull: true },
  },
  {
    tableName: "chk_vehicles",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  }
);

module.exports = ChkVehicle;