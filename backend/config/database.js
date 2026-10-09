const { Sequelize } = require("sequelize");

const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";
const ENV_PREFIX = isProduction ? "PROD" : "DEV";

function envValue(key, defaultValue = "") {
  return process.env[`${ENV_PREFIX}_${key}`] ?? defaultValue;
}

/*new Sequelize(
  process.env.DEV_DB_NAME,
  process.env.DEV_DB_USER,
  process.env.DEV_DB_PASSWORD,
  ...
)*/

// เป็นการสร้าง instance ของ sequalize ในการติดต่อกับฐานข้อมูล
// เอาไว้ใน models ในการสร้าง model ทุกตัว(ใช้ instance)
// และกรณีที่ต้องเขียน raw query เอง(ใช้ instance)

const sequelize = new Sequelize(
  envValue("DB_NAME"),
  envValue("DB_USER"),
  envValue("DB_PASSWORD"),
  {
    host: envValue("DB_HOST", "localhost"),
    port: Number(envValue("DB_PORT", 3306)),
    dialect: envValue("DB_DIALECT", "mysql"),
    logging: false,
  },
);

module.exports = sequelize;

// กรณีการสร้าง prisma instance จะไม่มีการแนบพารามิเตอร์เลยดังนี้

/*lib/prisma.js
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
module.exports = prisma;
*/