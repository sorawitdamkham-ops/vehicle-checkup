// หยิบค่าต่างๆที่เรากำหนดไว้ใน .env มาแปลงให้สามารถใช้งานได้จริงๆ
require("dotenv").config();

const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";
const ENV_PREFIX = isProduction ? "PROD" : "DEV";

function envValue(key, defaultValue = "") {
  return process.env[`${ENV_PREFIX}_${key}`] ?? defaultValue;
} 

//ถ้าเราตั้งค่าทื่อๆไว้ว่าเป็น true(string) มันจะโดนเปลี่ยนเป็น boolean จริงตรงนี้
function envBool(key, defaultValue = false) {
  const value = envValue(key, String(defaultValue));
  return value === "true";
}

//ถ้าเราตั้งค่าทื่อๆไว้ว่าเป็น 3000(string) มันจะโดนเปลี่ยนเป็น number จริงตรงนี้
function envNumber(key, defaultValue = 0) {
  const value = Number(envValue(key, defaultValue));
  return Number.isFinite(value) ? value : defaultValue;
}

const BASE = "/api/v1/checkup";
const PORT = process.env.PORT || 3000;

// สร้างตัวแปรที่เอาไว้เก็บค่า boolean จริงๆเพื่อเป็นตัวเลือกในการสลับโหมดการทำงาน
const useOneLogin = envBool("USE_ONELOGIN", false);
const useHrApi = envBool("USE_HR_API", false);
// สร้างตัวแปรที่เก็บตัวเลขจริงๆ
const hrTimeout = envNumber("HR_API_TIMEOUT", 3000);

const frontendBaseUrl = envValue("FRONTEND_BASE_URL", "http://localhost:8080");

const oidcRedirectUri = envValue(
  "OIDC_REDIRECT_URI",
  "http://localhost:3000/api/v1/checkup/oauth/callback",
);

module.exports = {
  BASE,
  PORT,
  NODE_ENV,
  isProduction,
  useOneLogin,
  useHrApi,
  hrTimeout,
  frontendBaseUrl,
  oidcRedirectUri,
};
