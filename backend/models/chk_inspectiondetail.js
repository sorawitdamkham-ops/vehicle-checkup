const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const { decimalColumn } = require("./_decimal");

// คะแนนรายหมวดของผลตรวจ (1 แถวต่อ 1 หมวด)
const inspectiondetails = sequelize.define(
  "chk_inspectiondetails",
  {
    detail_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    inspection_id: { type: DataTypes.INTEGER, allowNull: false },
    item_id: { type: DataTypes.INTEGER, allowNull: false },
    // เดิม default 0 ตอนนี้ null = "ยังไม่มีคะแนน" (ต่างจาก 0 คะแนน)
    score_received: decimalColumn("score_received", 5, 2, { allowNull: true, defaultValue: null }),
    remark: { type: DataTypes.STRING(100), allowNull: true },
    score_source: { type: DataTypes.ENUM("auto", "manual"), allowNull: false, defaultValue: "auto" },
    scored_by: { type: DataTypes.INTEGER, allowNull: true },
  },
  { tableName: "chk_inspectiondetails", timestamps: false }
);

module.exports = inspectiondetails;