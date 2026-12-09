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

test("ปุ่มลูกตา: กดแล้วเห็นรหัสผ่าน กดอีกครั้งซ่อน ค่าที่พิมพ์ไม่หาย และเคอร์เซอร์ยังอยู่ในช่อง", async ({ page }) => {
  await page.goto("login");
  const pw = page.locator("#password");
  await pw.fill("Secret#123");
  await expect(pw).toHaveAttribute("type", "password");

  await page.getByRole("button", { name: "แสดงรหัสผ่าน" }).click();
  await expect(pw).toHaveAttribute("type", "text");
  await expect(pw).toHaveValue("Secret#123");
  await expect(pw).toBeFocused();

  await page.getByRole("button", { name: "ซ่อนรหัสผ่าน" }).click();
  await expect(pw).toHaveAttribute("type", "password");
  await expect(pw).toHaveValue("Secret#123");
});

test("เข้าสู่ระบบได้ ออกจากระบบแล้วกดย้อนกลับก็ไม่เห็นหน้าเดิม", async ({ page }) => {
  await h.login(page, E.USERS.LOGIN.usercode);
  await expect(page).toHaveURL(/\/admin/);

  await page.getByRole("button", { name: /^โปรไฟล์/ }).click();
  await page.getByRole("button", { name: "ออกจากระบบ", exact: true }).click();
  await h.swalClick(page, "ออกจากระบบ");
  await expect(page).toHaveURL(/\/login/);

  // กดย้อนกลับ: ต้องไม่อยู่ในสถานะเข้าสู่ระบบแล้ว (ไม่มีโปรไฟล์ ไม่มีเมนูหน้าอื่น)
  // หน้าหลัก /admin เป็นแดชบอร์ดซึ่งเปิดสาธารณะแล้ว (2026-12-04) ย้อนกลับจึงอาจเห็นแดชบอร์ดแบบผู้ชม
  // ที่มีแค่ปุ่ม "เข้าสู่ระบบ" หรือเห็นหน้าเข้าสู่ระบบ ก็ถูกทั้งคู่
  await page.goBack();
  await expect(page.getByRole("button", { name: /^โปรไฟล์/ })).toHaveCount(0);
  await expect(page.locator("nav").first().getByRole("link", { name: "บันทึกข้อมูล", exact: true })).toHaveCount(0);
  await expect(page.locator("#usercode").or(page.getByRole("link", { name: "เข้าสู่ระบบ" }))).toBeVisible();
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

// ── ขอ OTP (ปุ่ม "สร้างรหัสผ่านใหม่"): บอกผู้ใช้ตรง ๆ ว่าขอได้หรือไม่ได้เพราะอะไร ──
// เทสต์ปิดการส่งอีเมล กรณีสำเร็จจึงไม่มีอีเมลออกไปจริง แต่หน้าจอยังไปขั้นกรอก OTP ตามปกติ
async function requestOtp(page, usercode) {
  await page.goto("login");
  await page.getByRole("button", { name: "สร้างรหัสผ่านใหม่" }).click();
  await page.locator("#fpUsercode").fill(usercode);
  await page.getByRole("button", { name: "ส่งรหัส OTP" }).click();
}

const CANNOT_OTP = [
  ["รหัสที่ไม่มีในระบบ", () => E.UNKNOWN_USERCODE, "ไม่พบรหัสพนักงานในระบบ กรุณาติดต่อ กพน-ห. 60521"],
  ["บัญชีที่ไม่มีอีเมล", () => E.USERS.NO_EMAIL.usercode, "บัญชีนี้ยังไม่มีอีเมลในระบบ กรุณาติดต่อ กพน-ห. 60521"],
  ["บัญชีที่ถูกระงับ", () => E.USERS.INACTIVE.usercode, "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อ กพน-ห. 60521"],
  ["บัญชีที่ไม่มีสิทธิ์ปีนี้", () => E.USERS.NO_ACCESS.usercode, "บัญชีนี้ไม่มีสิทธิ์การใช้งาน กรุณาติดต่อ กพน-ห. 60521"],
];

test("เข้าสู่ระบบด้วยบัญชีที่ไม่มีสิทธิ์ปีนี้: ข้อความเดียวกับตอนขอ OTP ไม่บอกปี", async ({ page }) => {
  await h.login(page, E.USERS.NO_ACCESS.usercode);
  await expect(page.locator(".error-msg")).toHaveText("บัญชีนี้ไม่มีสิทธิ์การใช้งาน กรุณาติดต่อ กพน-ห. 60521");
  await expect(page).toHaveURL(/\/login/);
});

test("เข้าสู่ระบบด้วยบัญชีที่ถูกระงับ: บอกช่องทางติดต่อ ข้อความเดียวกับตอนขอ OTP", async ({ page }) => {
  await h.login(page, E.USERS.INACTIVE.usercode);
  await expect(page.locator(".error-msg")).toHaveText("บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อ กพน-ห. 60521");
  await expect(page).toHaveURL(/\/login/);
});

for (const [label, code, message] of CANNOT_OTP) {
  test(`ขอ OTP ด้วย${label}: บอกเหตุผลและช่องทางติดต่อ อยู่หน้าเดิม`, async ({ page }) => {
    await requestOtp(page, code());
    await expect(page.locator(".error-msg")).toHaveText(message);
    await expect(page.locator("#fpUsercode")).toBeVisible(); // ยังอยู่ขั้นกรอกรหัสพนักงาน
    await expect(page.locator("#fpOtp")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "ส่งรหัส OTP" })).toBeEnabled(); // ไม่ติดนับถอยหลัง
  });
}

test("ขอ OTP ด้วยบัญชีที่ใช้ได้: ไปขั้นกรอก OTP และบอกอีเมลที่ส่งไป", async ({ page }) => {
  await requestOtp(page, E.USERS.LOGIN.usercode);
  await expect(page.locator(".info-msg")).toContainText("ส่งรหัส OTP ไปที่อีเมลที่ลงทะเบียนไว้แล้ว");
  await expect(page.locator(".hint-msg")).toContainText("ส่งไปที่");
  await expect(page.locator("#fpOtp")).toBeVisible();
});

test("admin พิมพ์ที่อยู่หน้าจัดการข้อมูลเอง ระบบพากลับหน้าหลัก", async ({ browser }, testInfo) => {
  const { context, page } = await h.openAs(browser, "A1", testInfo);
  await page.goto("manage");
  await expect(page).toHaveURL(/\/admin/);
  await page.goto("manage/criteria");
  await expect(page).not.toHaveURL(/\/manage/);
  await context.close();
});
