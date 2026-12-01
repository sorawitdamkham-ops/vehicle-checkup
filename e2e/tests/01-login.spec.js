// เข้าสู่ระบบ / ออกจากระบบ / ล็อกบัญชี / admin เข้าหน้าจัดการข้อมูลไม่ได้
// (ตรงกับ LOG-02, LOG-04, LOG-06, ORG-02) ส่วน OTP ทางอีเมลยังต้องทดสอบด้วยมือ เพราะเทสต์ปิดอีเมลไว้
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");

test("รหัสผ่านผิด: แจ้งเตือนและบอกจำนวนครั้งที่เหลือ", async ({ page }) => {
  await h.login(page, E.USERS.LOGIN.usercode, "wrong-password");
  await expect(page.locator(".error-msg")).toContainText("รหัสผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (เหลืออีก 4 ครั้ง)");
  await expect(page).toHaveURL(/\/login/);
});

test("เข้าสู่ระบบได้ ออกจากระบบแล้วกดย้อนกลับก็ไม่เห็นหน้าเดิม", async ({ page }) => {
  await h.login(page, E.USERS.LOGIN.usercode);
  await expect(page).toHaveURL(/\/admin/);

  await page.getByRole("button", { name: /^โปรไฟล์/ }).click();
  await page.getByRole("button", { name: "ออกจากระบบ", exact: true }).click();
  await h.swalClick(page, "ออกจากระบบ");
  await expect(page).toHaveURL(/\/login/);

  // กดย้อนกลับ: ต้องยังเห็นหน้าเข้าสู่ระบบ ไม่เห็นข้อมูลของหน้าหลัก
  // (ตรวจสิ่งที่เห็นบนจอ ไม่ตรวจ URL เพราะช่อง URL อาจยังค้างเป็น /admin ทั้งที่จอแสดงหน้าเข้าสู่ระบบ)
  await page.goBack();
  await expect(page.locator("#usercode")).toBeVisible();
  await expect(page.getByRole("button", { name: /^โปรไฟล์/ })).toHaveCount(0);
});

test("ใส่รหัสผ่านผิด 5 ครั้ง บัญชีถูกล็อก แม้รหัสถูกก็เข้าไม่ได้", async ({ page }) => {
  const code = E.USERS.LOCK.usercode;
  for (let i = 1; i <= 5; i++) {
    await h.login(page, code, `wrong-${i}`);
    await expect(page.locator(".error-msg")).toBeVisible();
  }
  await expect(page.locator(".error-msg")).toContainText("บัญชีถูกล็อก");

  await h.login(page, code);
  await expect(page.locator(".error-msg")).toContainText("บัญชีถูกล็อกชั่วคราว");
  await expect(page).toHaveURL(/\/login/);
});

test("admin พิมพ์ที่อยู่หน้าจัดการข้อมูลเอง ระบบพากลับหน้าหลัก", async ({ browser }, testInfo) => {
  const { context, page } = await h.openAs(browser, "A1", testInfo);
  await page.goto("manage");
  await expect(page).toHaveURL(/\/admin/);
  await page.goto("manage/criteria");
  await expect(page).not.toHaveURL(/\/manage/);
  await context.close();
});
