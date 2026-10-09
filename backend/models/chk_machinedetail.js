const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const ChkMachineDetail = sequelize.define(
  "ChkMachineDetail",
  {
    egatid: {
      type: DataTypes.STRING(11),
      allowNull: true,
      primaryKey: true,
    },
    budgetdesc: {
      type: DataTypes.STRING(31),
      allowNull: true,
    },
    newdept: {
      type: DataTypes.STRING(6),
      allowNull: true,
    },
    costctr: {
      type: DataTypes.STRING(7),
      allowNull: true,
    },
    speccode: {
      type: DataTypes.STRING(1),
      allowNull: true,
    },
    equip: {
      type: DataTypes.STRING(1),
      allowNull: true,
    },
    eqip_desc: {
      type: DataTypes.STRING(95),
      allowNull: true,
    },
    eqip_cond_58: {
      type: DataTypes.STRING(3),
      allowNull: true,
    },
    eqip_cond_60: {
      type: DataTypes.STRING(6),
      allowNull: true,
    },
    eqip_cond_62: {
      type: DataTypes.STRING(13),
      allowNull: true,
    },
    eqip_cond_64: {
      type: DataTypes.STRING(3),
      allowNull: true,
    },
    eqip_cond_65: {
      type: DataTypes.STRING(3),
      allowNull: true,
    },
    eqip_cond_66: {
      type: DataTypes.STRING(3),
      allowNull: true,
    },
    eqip_cond_67: {
      type: DataTypes.STRING(4),
      allowNull: true,
    },
    carr_body_mk_ml: {
      type: DataTypes.STRING(33),
      allowNull: true,
    },
    carr_body_chassis_nbr: {
      type: DataTypes.STRING(29),
      allowNull: true,
    },
    eqip_lic: {
      type: DataTypes.STRING(11),
      allowNull: true,
    },
    recvdd: {
      type: DataTypes.STRING(17),
      allowNull: true,
    },
    carr_srl_pos: {
      type: DataTypes.STRING(39),
      allowNull: true,
    },
    carr_eng_mk_ml: {
      type: DataTypes.STRING(28),
      allowNull: true,
    },
    carr_eng_serial_nbr: {
      type: DataTypes.STRING(29),
      allowNull: true,
    },
    carr_eng_srl_pos: {
      type: DataTypes.STRING(45),
      allowNull: true,
    },
    status: {
      type: DataTypes.STRING(1),
      allowNull: true,
    },
    file: {
      type: DataTypes.STRING(76),
      allowNull: true,
    },
  },
  {
    tableName: "chk_machinedetail",
    timestamps: false,
  }
);
module.exports = ChkMachineDetail;
