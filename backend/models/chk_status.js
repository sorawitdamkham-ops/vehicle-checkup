const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ChkStatus = sequelize.define('ChkStatus', {
  id: {
    type: DataTypes.INTEGER(11),
    allowNull: false,
    primaryKey: true, 
  },
  status: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
}, {
  tableName: 'chk_status',
  timestamps: false,
});

module.exports = ChkStatus;
