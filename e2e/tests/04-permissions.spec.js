// สิทธิ์ข้ามฝ่าย: ดูได้ทุกฝ่าย แต่ทำได้เฉพาะรถของฝ่ายตัวเอง (ตรงกับ PLAN-03, ORG-01)
// A3 อยู่ฝ่าย อสก. ส่วนรถทดสอบเป็นของฝ่าย อสน.
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");
const db = require("./db");

const PLATE = E.VEHICLES.OTHER.plate_no;
const DELETE_DENIED = "บัญชีผู้ใช้งานไม่สามารถลบแผนการตรวจสภาพได้ กรุณาติดต่อ หวพ-ห. 60521";
const thisYear = new Date().getFullYear() + 543;
const editPage = `create-form-edit?year=${thisYear}&org=${E.OWNER_ORG}&orgabbr=${encodeURIComponent("อสน.")}`;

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

  test("กดดูรายละเอียดแผนจากหน้าแผนการตรวจ: หัวข้อหน้าแก้ไขแสดงตัวย่อหน่วยงาน", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto("create-form");
    const row = page.locator("tbody tr").filter({ has: page.getByRole("cell", { name: "อสน.", exact: true }) });
    await row.getByRole("button", { name: "ดูรายละเอียด" }).click();
    await expect(page).toHaveURL(/create-form-edit\?.*orgabbr=/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(`แก้ไขรายการยานพาหนะหน่วยงาน อสน. ปี ${thisYear}`);
    await context.close();
  });

  // ── ลบแผนได้เฉพาะ superadmin ──
  test("A1 (admin) เปิดหน้าแก้ไขแผน: เห็นแถบแดงบอกให้ติดต่อ ไม่มีช่องติ๊กและปุ่มลบ", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto(editPage);
    await expect(page.getByTestId("plan-delete-denied")).toHaveText(DELETE_DENIED);
    await expect(page.locator("tbody tr", { hasText: PLATE })).toBeVisible();
    await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: /ลบยานพาหนะ/ })).toHaveCount(0);
    await context.close();
  });

  test("A1 (admin) ยิงคำสั่งลบตรงไปที่หลังบ้าน: ถูกปฏิเสธพร้อมข้อความเดียวกัน แผนยังอยู่", async ({ browser }, testInfo) => {
    const plan = await db.planOf(PLATE);
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    const res = await page.request.delete(`${E.API_URL}/plan/delete-selected?id=${plan.plan_id}`);
    expect(res.status()).toBe(403);
    expect((await res.json()).message).toBe(DELETE_DENIED);
    expect(await db.planOf(PLATE), "แผนต้องยังอยู่").not.toBeNull();
    await context.close();
  });

  test("S1 (superadmin) ลบแผนได้ตามปกติ ไม่มีแถบแดง", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await page.goto(editPage);
    await expect(page.getByTestId("plan-delete-denied")).toHaveCount(0);
    await page.locator("tbody tr", { hasText: PLATE }).locator('input[type="checkbox"]').check();
    await page.getByRole("button", { name: /ลบยานพาหนะ/ }).click();
    await expect(h.swal(page)).toContainText("ลบออกจากแผน 1 คัน?");
    await h.swalClick(page, "ลบ");
    await expect(h.swal(page)).toContainText("ลบแผนเรียบร้อย");
    await h.swalClick(page, "ตกลง");
    await expect(page.locator("tbody tr", { hasText: PLATE })).toHaveCount(0);
    expect(await db.planOf(PLATE), "แผนต้องถูกลบ").toBeNull();
    await context.close();
  });
});
