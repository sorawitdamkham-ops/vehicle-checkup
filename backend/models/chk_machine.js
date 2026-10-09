const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ChkMachine = sequelize.define('ChkMachine', {
  egatid: {
    type: DataTypes.STRING(8),
    allowNull: false,
    primaryKey: true,
  },
  budgetdesc: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  costctr: {
    type: DataTypes.STRING(7),
    allowNull: false,
  },
  newdept: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  recvdd: {
    type: DataTypes.STRING(10),
    allowNull: false,
  },
  form_id:{
    type: DataTypes.INTEGER(2),
    allowNull: false,
  },
  status: {
    type: DataTypes.TINYINT(1),
    allowNull: false,
  },
}, {
  tableName: 'chk_machine',
  timestamps: false,
});

module.exports = ChkMachine;
