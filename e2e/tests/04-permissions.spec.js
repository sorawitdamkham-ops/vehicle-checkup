// สิทธิ์ข้ามฝ่าย: ดูได้ทุกฝ่าย แต่ทำได้เฉพาะรถของฝ่ายตัวเอง (ตรงกับ PLAN-03, ORG-01)
// A3 อยู่ฝ่าย อสก. ส่วนรถทดสอบเป็นของฝ่าย อสน.
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");

const PLATE = E.VEHICLES.OTHER.plate_no;

test.describe.serial("สิทธิ์ข้ามฝ่าย", () => {
  test("A3 สร้างแผนให้รถของฝ่ายอื่นไม่ได้", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A3", testInfo);
    await page.goto("create-form");
    await page.getByRole("button", { name: "สร้างแบบฟอร์มใบตรวจสภาพยานพาหนะ" }).click();
    const org = page.getByRole("combobox", { name: /เลือกหน่วยงาน/ });
    await org.click();
    await org.fill(E.OWNER_ORG);
    await page.getByRole("option", { name: new RegExp(`\\(${E.OWNER_ORG}\\)`) }).click();
    await page.getByRole("button", { name: "ยืนยัน", exact: true }).click();

    await page.locator("#SearchVehicle").fill(PLATE);
    await page.locator("tbody tr", { hasText: PLATE }).locator('input[type="checkbox"]').check();
    await page.getByRole("button", { name: "สร้างแผนการตรวจ", exact: true }).click();
    await expect(h.swal(page)).toContainText("สร้างแผนไม่ได้");
    await h.swalClick(page, "ตกลง");
    await context.close();
  });

  test("A3 เห็นรถของฝ่ายอื่นในแผน แต่ปุ่มเริ่มตรวจกดไม่ได้", async ({ browser }, testInfo) => {
    const a1 = await h.openAs(browser, "A1", testInfo);
    await h.createPlan(a1.page, PLATE);
    await a1.context.close();

    const { context, page } = await h.openAs(browser, "A3", testInfo);
    await page.goto("save-data");
    await page.getByPlaceholder("ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)").fill(PLATE);
    const row = page.locator("tbody tr", { hasText: PLATE });
    await expect(row).toBeVisible();
    await expect(row.getByRole("button", { name: "เริ่มตรวจ" })).toHaveCount(0);
    await expect(row.getByRole("button").first()).toBeDisabled();
    await context.close();
  });
});
