const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Inspector = sequelize.define('Inspector', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  inspection_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  order_approve: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  inspector_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  inspector_name: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  inspector_pos: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  inspector_tel: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  status: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
  },
  approve_date: {
    type: DataTypes.DATE,
    allowNull: true,
  },
}, {
  tableName: 'chk_inspectors',
  timestamps: false,
});

module.exports = Inspector;
