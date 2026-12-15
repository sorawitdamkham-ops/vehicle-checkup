// ปุ่ม "แจ้งปัญหา" ในแถบเมนู (components/Header.vue) ลิงก์มาจาก VUE_APP_FEEDBACK_URL
// เทสต์ตั้งลิงก์ตายตัวไว้ที่ playwright.config.js (E.FEEDBACK_URL) ไม่ได้เปิดไปที่ฟอร์มจริง
// เปิดแท็บใหม่ เห็นเฉพาะคนที่เข้าสู่ระบบ / คอม: อยู่หน้าเมนู "หน้าหลัก" / มือถือ: แถวแรกของเมนูสามขีด
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");

const LINK_NAME = "แจ้งปัญหาการใช้งาน (เปิดแท็บใหม่)";

async function expectOpensNewTab(link) {
  await expect(link).toHaveAttribute("href", E.FEEDBACK_URL);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
}

test.describe("ปุ่มแจ้งปัญหา", () => {
  test("คอม: อยู่หน้าเมนูหน้าหลัก และเปิดฟอร์มในแท็บใหม่", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto("save-data");
    const nav = page.locator("nav");
    const link = nav.getByRole("link", { name: LINK_NAME });
    await expect(link).toBeVisible();
    await expectOpensNewTab(link);

    // ลำดับในแถบเมนู: แจ้งปัญหา แล้วตามด้วยหน้าหลัก
    const names = await nav.getByRole("link").filter({ visible: true }).allInnerTexts();
    const at = (text) => names.findIndex((n) => n.trim().startsWith(text));
    expect(at("แจ้งปัญหา")).toBeGreaterThanOrEqual(0);
    expect(at("แจ้งปัญหา")).toBe(at("หน้าหลัก") - 1);
    await context.close();
  });

  test("มือถือ: แถวแรกของเมนูสามขีด", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("save-data");
    await expect(page.getByRole("link", { name: LINK_NAME }).filter({ visible: true })).toHaveCount(0);

    await page.getByRole("button", { name: "เปิดเมนู" }).click();
    const menu = page.locator("#mobile-menu");
    const first = menu.getByRole("link").first();
    await expect(first).toHaveAccessibleName(LINK_NAME);
    await expect(first).toBeVisible();
    await expectOpensNewTab(first);
    await context.close();
  });

  test("ไม่เข้าสู่ระบบ (แดชบอร์ดสาธารณะ): ไม่มีปุ่มแจ้งปัญหา", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, null, testInfo);
    await page.goto("dashboard");
    await expect(page.getByRole("link", { name: "เข้าสู่ระบบ" })).toBeVisible();
    await expect(page.getByRole("link", { name: LINK_NAME })).toHaveCount(0);
    await context.close();
  });
});
