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
    // ชนิดไฟล์ ต้องระบุใน where ของทุกคิวรีที่หาแถวในตารางนี้
    // ถ้าลืม การอัปโหลดรูปดัดแปลงจะไปทับรูปสภาพรถช่องเดียวกันแล้วลบไฟล์เก่าทิ้ง
    file_kind: {
      // ต้องตรงกับ ENUM ในฐานข้อมูล (migration 020) และ KINDS ใน vehicleInspectionFileController.js
      type: DataTypes.ENUM("condition", "modify_photo", "modify_doc", "defect_photo"),
      allowNull: false,
      defaultValue: "condition",
    },
    // รูปสภาพรถใช้เลขช่อง 1-6 ส่วนชนิดที่เป็นโหมดรายการปล่อยเป็น null
    // เพราะอ้างแถวด้วย id ที่ฐานข้อมูลรันให้อยู่แล้ว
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
