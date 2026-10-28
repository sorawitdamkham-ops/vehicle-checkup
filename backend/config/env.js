// หยิบค่าต่างๆที่เรากำหนดไว้ใน .env มาแปลงให้สามารถใช้งานได้จริงๆ
require("dotenv").config();

const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";
const ENV_PREFIX = isProduction ? "PROD" : "DEV";

function envValue(key, defaultValue = "") {
  return process.env[`${ENV_PREFIX}_${key}`] ?? defaultValue;
}

function envBool(key, defaultValue = false) {
  const value = envValue(key, String(defaultValue));
  return value === "true";
}

function envNumber(key, defaultValue = 0) {
  const value = Number(envValue(key, defaultValue));
  return Number.isFinite(value) ? value : defaultValue;
}

const BASE = "/api/v1/checkup";
const PORT = process.env.PORT || 3000;

const frontendBaseUrl = envValue("FRONTEND_BASE_URL", "http://localhost:8080");

module.exports = {
  BASE,
  PORT,
  NODE_ENV,
  isProduction,
  frontendBaseUrl,
  // helper ที่ export ไว้เผื่อไฟล์อื่นเรียกใช้
  envValue,
  envBool,
  envNumber,
};
