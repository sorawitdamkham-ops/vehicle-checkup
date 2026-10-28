const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ChkOrganize = sequelize.define('ChkOrganize', {
  costctr: {
    type: DataTypes.STRING(8),
    allowNull: false,
    primaryKey: true, 
  },
  name: {
    type: DataTypes.STRING(128),
    allowNull: false,
  },
  // ตัวย่อ เช่น อปภ. ใช้จับคู่ตอนนำเข้าข้อมูลรถ
  abbr: {
    type: DataTypes.STRING(20),
    allowNull: true,
  },
  status: {
    type: DataTypes.TINYINT(1),
    allowNull: false,
    defaultValue: 1,
  },
}, {
  tableName: 'chk_organize',
  timestamps: false,
});

module.exports = ChkOrganize;
