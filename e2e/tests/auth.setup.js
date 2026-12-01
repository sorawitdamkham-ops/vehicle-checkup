// เตรียมก่อนเทสต์อื่น: เข้าสู่ระบบทุกบทบาทแล้วเก็บ session ไว้ใน .auth/
// และสร้างรูปตัวอย่างสำหรับแนบในช่องรูปประกอบ (สร้างตอนรัน ไม่ต้องเก็บไฟล์รูปไว้ใน git)
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const { login, PHOTO } = require("./helpers");

const ROLES = ["S1", "S2", "A1", "A2", "A3"];

test("สร้างรูปตัวอย่างสำหรับแนบ", async ({ page }) => {
  fs.mkdirSync(path.dirname(PHOTO), { recursive: true });
  await page.setViewportSize({ width: 640, height: 480 });
  await page.setContent(`
    <body style="margin:0">
      <div style="width:640px;height:480px;display:flex;align-items:center;justify-content:center;
                  background:linear-gradient(135deg,#14305a,#3b6aa8);color:#f5b700;font:bold 48px sans-serif">
        E2E TEST PHOTO
      </div>
    </body>`);
  await page.screenshot({ path: PHOTO, type: "jpeg", quality: 80 });
  expect(fs.statSync(PHOTO).size).toBeGreaterThan(1000);
});

for (const role of ROLES) {
  test(`เข้าสู่ระบบ ${role} (${E.USERS[role].usercode})`, async ({ page }) => {
    await login(page, E.USERS[role].usercode);
    await expect(page).toHaveURL(/\/admin/);
    await page.context().storageState({ path: E.authFile(role) });
  });
}
