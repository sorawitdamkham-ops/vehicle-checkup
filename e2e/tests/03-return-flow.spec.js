// ตีกลับให้ผู้ตรวจแก้ไข แล้วส่งใหม่จนปิดงาน (ตรงกับ E2E-02, SIGN-05)
// รถ "ทดสอบ 1002" อายุ 10 ปี ถึงเกณฑ์ ตรอ. ผู้ตรวจเลือกผล ตรอ. เอง ผู้อนุมัติจึงไม่ต้องกรอกคะแนน
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");

const PLATE = E.VEHICLES.RETURN.plate_no;
let inspectionId;

test.describe.serial("ตีกลับแล้วส่งใหม่", () => {
  test("เตรียมงาน: สร้างแผน ตรวจ ส่งผล ระบุผู้ลงนาม และลงนาม", async ({ browser }, testInfo) => {
    const a1 = await h.openAs(browser, "A1", testInfo);
    await h.createPlan(a1.page, PLATE);
    inspectionId = await h.startInspection(a1.page, PLATE);
    await h.fillInspection(a1.page, { torPass: true });
    await h.certifyAndSubmit(a1.page);
    await h.assignSigner(a1.page, E.USERS.A2.usercode);
    await expect(a1.page.getByText("ระบุผู้ลงนามเรียบร้อย")).toBeVisible();
    await a1.context.close();

    const a2 = await h.openAs(browser, "A2", testInfo);
    await h.openSignDetail(a2.page, inspectionId);
    await h.sign(a2.page);
    await a2.context.close();
  });

  test("S1 ตีกลับ: ไม่กรอกเหตุผลไม่ได้ กรอกแล้วตีกลับได้", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await h.openSignDetail(page, inspectionId);

    await page.getByRole("button", { name: "ตีกลับให้ผู้ตรวจแก้ไข" }).click();
    await page.getByRole("button", { name: "ยืนยันการตีกลับ" }).click();
    await expect(page.getByText("กรุณาระบุเหตุผลที่ตีกลับ")).toBeVisible();

    await page.getByPlaceholder("เหตุผลที่ตีกลับ (จำเป็น)").fill("E2E: เลขไมล์ไม่ตรงกับรูป กรุณาตรวจสอบ");
    await page.getByRole("button", { name: "ยืนยันการตีกลับ" }).click();
    await expect(page.getByText("ตีกลับให้ผู้ตรวจแก้ไขเรียบร้อย")).toBeVisible();
    await expect(page.getByTestId("job-status")).toContainText("ส่งกลับแก้ไข");
    await expect(page.getByText("ถูกตีกลับ รอผู้ตรวจแก้ไขและส่งผลใหม่")).toBeVisible();
    // ประวัติการตีกลับแสดงเหตุผล
    await expect(page.getByText("E2E: เลขไมล์ไม่ตรงกับรูป กรุณาตรวจสอบ")).toBeVisible();
    await context.close();
  });

  test("A1 เห็นงานในแท็บส่งกลับแก้ไข แก้แล้วส่งใหม่ (ต้องติ๊กรับรองใหม่)", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto("save-data");
    await page.getByRole("button", { name: "ส่งกลับแก้ไข", exact: true }).click();
    await page.getByPlaceholder("ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)").fill(PLATE);
    const row = page.locator("tbody tr", { hasText: PLATE });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "แก้ไขการให้คะแนน" }).click();
    await expect(page).toHaveURL(/vehicle-scoring/);

    await page.getByPlaceholder("เช่น 96500").fill("51234");
    await expect(page.getByLabel(/ข้าพเจ้าขอรับรอง/)).not.toBeChecked();
    await page.getByLabel(/ข้าพเจ้าขอรับรอง/).check();
    await page.getByRole("button", { name: "ส่งผลการตรวจ", exact: true }).click();
    await expect(page.getByText(/รับรองครั้งล่าสุดโดย/)).toBeVisible();
    await context.close();
  });

  test("A2 ลงนามใหม่ แล้ว S1 S2 อนุมัติจนปิดงาน", async ({ browser }, testInfo) => {
    const a2 = await h.openAs(browser, "A2", testInfo);
    await h.openSignDetail(a2.page, inspectionId);
    await h.sign(a2.page);
    await a2.context.close();

    const s1 = await h.openAs(browser, "S1", testInfo);
    await h.openSignDetail(s1.page, inspectionId);
    await h.approve(s1.page);
    await s1.context.close();

    const s2 = await h.openAs(browser, "S2", testInfo);
    await h.openSignDetail(s2.page, inspectionId);
    await h.approve(s2.page, { final: true });
    await expect(s2.page.getByText("อนุมัติครบ ปิดงานแล้ว")).toBeVisible();
    await s2.context.close();
  });
});
