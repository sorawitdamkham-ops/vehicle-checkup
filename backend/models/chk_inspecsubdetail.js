const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

// คำตอบรายข้อย่อย
const inspecsubdetails = sequelize.define(
  "chk_inspecsubdetails",
  {
    subdetail_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    detail_id: { type: DataTypes.INTEGER, allowNull: false },
    subitem_id: { type: DataTypes.INTEGER, allowNull: false },
    // 1 = ปกติ, 0 = ไม่ปกติ, null = ยังไม่ตอบ (เดิม default 0 ซึ่งตอนนี้จะแปลว่าไม่ปกติ จึงต้องเปลี่ยน)
    level_score: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    remark: { type: DataTypes.STRING(255), allowNull: true },
  },
  { tableName: "chk_inspecsubdetails", timestamps: false }
);

module.exports = inspecsubdetails;