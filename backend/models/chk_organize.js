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
  longtext: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  validfrom: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  validto: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  status: {
    type: DataTypes.TINYINT(1),
    allowNull: false,
  },
}, {
  tableName: 'chk_organize',
  timestamps: false,
});

module.exports = ChkOrganize;
