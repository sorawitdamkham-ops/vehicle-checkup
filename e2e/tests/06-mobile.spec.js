// หน้าจอมือถือ (Pixel 7): ทุกหน้าหลักต้องไม่ล้นจอจนต้องเลื่อนซ้ายขวา และเมนูสามขีดใช้ได้ (ตรงกับ MOB-01)
// รันหลังเทสต์ฝั่ง PC จึงมีงานหลายสถานะในฐานทดสอบแล้ว
const { test, expect } = require("@playwright/test");
const h = require("./helpers");

const PAGES = {
  A1: ["admin", "create-form", "save-data", "sign", "report"],
  S1: ["admin", "sign", "manage", "manage/criteria", "manage/vehicle", "manage/user", "manage/org"],
};

async function expectNoSideScroll(page) {
  // รอให้ข้อมูลโหลดเสร็จก่อนวัด
  await page.waitForLoadState("networkidle");
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll, `กว้าง ${scroll}px เกินจอ ${width}px`).toBeLessThanOrEqual(width + 1);
}

for (const [role, paths] of Object.entries(PAGES)) {
  test(`${role}: ทุกหน้าไม่ล้นจอมือถือ`, async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, role, testInfo);
    for (const p of paths) {
      await test.step(p, async () => {
        await page.goto(p);
        await expectNoSideScroll(page);
      });
    }
    await context.close();
  });
}

test("เมนูสามขีดเปิดได้ และพาไปหน้าที่เลือก", async ({ browser }, testInfo) => {
  const { context, page } = await h.openAs(browser, "A1", testInfo);
  await page.goto("admin");
  await page.getByRole("button", { name: "เปิดเมนู" }).click();
  await page.locator("#mobile-menu").getByRole("link", { name: "ลงนาม", exact: true }).click();
  await expect(page).toHaveURL(/\/sign/);
  await context.close();
});
