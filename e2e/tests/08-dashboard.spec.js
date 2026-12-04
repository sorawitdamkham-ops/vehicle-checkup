// แดชบอร์ด: เลือกจำนวนแถวต่อหน้าของตาราง 20 / 50 / 100 / ทั้งหมด
// ข้อมูลอยู่ในหน้าเว็บครบแล้ว เปลี่ยนจำนวนแถวต้องไม่ยิงหลังบ้านใหม่
// ค่าที่เลือกจำไว้ในเครื่อง (localStorage) ใช้ร่วมกันทั้งแดชบอร์ดรวมและรายหน่วยงาน
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");

const sizeSelect = (page) => page.getByLabel("แถวต่อหน้า");
const rangeText = (page) => page.getByText(/^แสดง \d+-\d+ จาก \d+ รายการ$/);

test("เลือกจำนวนแถวต่อหน้า: ไม่โหลดข้อมูลใหม่ จำค่าไว้ และใช้ร่วมกันทั้งสองหน้า", async ({ browser }, testInfo) => {
  const { context, page } = await h.openAs(browser, "S1", testInfo);

  // ── แดชบอร์ดรายหน่วยงาน ──
  await page.goto(`dashboard/org/${E.OWNER_ORG}`);
  await expect(sizeSelect(page)).toHaveValue("20"); // ค่าเริ่มต้น
  const total = Number((await rangeText(page).innerText()).match(/จาก (\d+)/)[1]);
  expect(total).toBeGreaterThan(0);

  // เปลี่ยนจำนวนแถวต้องไม่ยิงหลังบ้าน
  let apiCalls = 0;
  page.on("request", (req) => {
    if (req.url().startsWith(E.API_URL)) apiCalls++;
  });
  await sizeSelect(page).selectOption({ label: "ทั้งหมด" });
  await expect(rangeText(page)).toHaveText(`แสดง 1-${total} จาก ${total} รายการ`);
  await expect(page.getByRole("navigation", { name: "เปลี่ยนหน้า" })).toHaveCount(0);
  await expect(page.locator("tbody tr").filter({ visible: true })).toHaveCount(total);
  expect(apiCalls, "เปลี่ยนจำนวนแถวต้องไม่โหลดข้อมูลใหม่").toBe(0);

  // เปิดใหม่ยังจำ "ทั้งหมด"
  await page.reload();
  await expect(sizeSelect(page)).toHaveValue("0");

  // ── แดชบอร์ดรวม ใช้ค่าเดียวกัน ──
  await page.goto("admin");
  await expect(sizeSelect(page)).toHaveValue("0");
  const orgTotal = Number((await rangeText(page).innerText()).match(/จาก (\d+)/)[1]);
  await expect(rangeText(page)).toHaveText(`แสดง 1-${orgTotal} จาก ${orgTotal} รายการ`);

  // กลับเป็น 20
  await sizeSelect(page).selectOption("20");
  await expect(sizeSelect(page)).toHaveValue("20");
  await page.reload();
  await expect(sizeSelect(page)).toHaveValue("20");
  await context.close();
});
