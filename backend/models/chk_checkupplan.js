const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const ChkStatus = require("./chk_status");
const ChkInspection = require("./chk_inspection");
const ChkOrganize = require("./chk_organize");
const ChkMachine = require("./chk_machine");
const ChkForm = require("./chk_forms");

const ChkCheckupplan = sequelize.define(
  "ChkCheckupplan",
  {
    id: {
      type: DataTypes.INTEGER(11),
      autoIncrement: true,
      allowNull: false,
      primaryKey: true,
    },
    year: {
      type: DataTypes.INTEGER(11),
      allowNull: false,
    },
    orgid: {
      type: DataTypes.STRING(11),
      allowNull: false,
      references: {
        model: ChkOrganize,
        key: "costctr",
      },
    },
    machineid: {
      type: DataTypes.STRING(11),
      allowNull: false,
      references: {
        model: ChkMachine,
        key: "egatid",
      },
    },
    statusid: {
      type: DataTypes.INTEGER(11),
      allowNull: false,
    },
    create: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    update: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    tableName: "chk_checkupplan",
    timestamps: false,
  },
);
ChkCheckupplan.belongsTo(ChkMachine, {
  foreignKey: "machineid",
  targetKey: "egatid",
  as: "detail",
});
ChkCheckupplan.belongsTo(ChkOrganize, {
  foreignKey: "orgid",
  targetKey: "costctr",
  as: "organization",
});
ChkCheckupplan.belongsTo(ChkStatus, {
  foreignKey: "statusid",
  as: "status",
});

ChkCheckupplan.hasMany(ChkInspection, {
  foreignKey: "plan_id",
  as: "inspections",
});

ChkMachine.belongsTo(ChkForm, {
  foreignKey: "form_id",
  targetKey: "id",
  as: "form",
});

module.exports = ChkCheckupplan;
