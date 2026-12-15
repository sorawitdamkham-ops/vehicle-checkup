// ตั้งค่า Playwright
// คำสั่ง npm test จะล้างฐานทดสอบก่อน แล้ว Playwright เปิด backend (3101) และ frontend (8181) ให้เอง
// ปิดเองเมื่อรันเสร็จ ไม่ชนกับ backend/frontend ที่เปิดใช้งานอยู่ (3000/8080)
const { defineConfig, devices } = require("@playwright/test");
const E = require("./e2e.config");

module.exports = defineConfig({
  testDir: "./tests",
  // เทสต์ต่อกันเป็นเรื่องเดียว (สร้างแผน → ตรวจ → ลงนาม → อนุมัติ) จึงรันทีละไฟล์ตามลำดับเลข
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],

  use: {
    baseURL: E.WEB_URL,
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
    // เก็บหลักฐานเฉพาะเทสต์ที่ไม่ผ่าน: ภาพหน้าจอ วิดีโอ และ trace (ย้อนดูทีละขั้นได้)
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    trace: "retain-on-failure",
  },

  projects: [
    // เข้าสู่ระบบทุกบทบาทครั้งเดียว เก็บ session ไว้ให้ไฟล์อื่นใช้
    { name: "setup", testMatch: /auth\.setup\.js/ },
    {
      name: "desktop",
      testMatch: /\d+-.*\.spec\.js/,
      testIgnore: /mobile/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 850 } },
    },
    {
      // จอมือถือ (Pixel 7 ใช้ Chromium จึงไม่ต้องติดตั้ง WebKit เพิ่ม)
      name: "mobile",
      testMatch: /mobile\.spec\.js/,
      dependencies: ["desktop"],
      use: { ...devices["Pixel 7"] },
    },
  ],

  webServer: [
    {
      command: "node index.js",
      cwd: E.BACKEND_DIR,
      port: E.API_PORT,
      reuseExistingServer: false,
      timeout: 60_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        NODE_ENV: "development",
        PORT: String(E.API_PORT),
        DEV_DB_NAME: E.DB_NAME,
        DEV_FRONTEND_BASE_URL: E.WEB_URL,
        // ปิดอีเมลจริง (ค่าใน .env ถูกค่านี้ทับ เพราะ dotenv ไม่ทับตัวแปรที่ตั้งไว้แล้ว)
        DEV_MAIL_ENABLED: "false",
      },
    },
    {
      command: `npx vue-cli-service serve --port ${E.WEB_PORT}`,
      cwd: E.FRONTEND_DIR,
      url: E.WEB_URL,
      reuseExistingServer: false,
      // คอมไพล์ครั้งแรกใช้เวลาราว 1-2 นาที
      timeout: 240_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        VUE_APP_API_BASE_URL: E.API_URL,
        // ลิงก์ฟอร์มแจ้งปัญหาตายตัวสำหรับเทสต์ (ค่าใน frontend/.env ถูกค่านี้ทับ)
        VUE_APP_FEEDBACK_URL: E.FEEDBACK_URL,
      },
    },
  ],
});
