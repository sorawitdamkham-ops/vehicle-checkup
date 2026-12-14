// เส้นทางหลักครบวงจร (ตรงกับ E2E-01 ในไฟล์ test case)
// สร้างแผน → เริ่มตรวจ → กรอกผล → ส่งผล → ระบุผู้ลงนาม → ลงนาม → อนุมัติ 2 คน → ปิดงาน → PDF
// รถ "ทดสอบ 1001" อายุ 3 ปี ยังไม่ถึงเกณฑ์ ตรอ. ผู้อนุมัติคนสุดท้ายจึงต้องกรอกคะแนน ตรอ.
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");

const PLATE = E.VEHICLES.MAIN.plate_no;
let inspectionId;

test.describe.serial("เส้นทางหลัก: ตรวจ ลงนาม อนุมัติ ปิดงาน", () => {
  test("A1 สร้างแผนการตรวจ", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await h.createPlan(page, PLATE);

    // รถที่เข้าแผนแล้วขึ้นในแท็บรอตรวจ
    await page.goto("save-data");
    await page.getByPlaceholder("ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)").fill(PLATE);
    await expect(page.locator("tbody tr", { hasText: PLATE })).toBeVisible();
    await context.close();
  });

  test("A1 เริ่มตรวจ กรอกผล และส่งผล (ส่งไม่ได้ถ้ายังไม่ติ๊กรับรอง)", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    inspectionId = await h.startInspection(page, PLATE);
    expect(inspectionId).toBeGreaterThan(0);

    // รถยังไม่ถึงเกณฑ์ ตรอ. หน้าบันทึกผลต้องบอกว่ารอ กพน-ห. ให้คะแนน
    await expect(page.getByText("รอ กพน-ห. ให้คะแนน", { exact: true })).toBeVisible();

    await h.fillInspection(page);

    // รถยนต์ 8 ช่อง: 6 = หน้าปัดเลขไมล์ (บังคับ) / 7-8 = กระบะ / ห้องโดยสาร (ไม่บังคับ)
    const photos = h.photoSection(page);
    await expect(photos).toContainText("แนบแล้ว 8/8 รูป");
    await expect(photos).toContainText("6. ภาพหน้าปัดเลขไมล์");
    await expect(photos).toContainText("7. กระบะ / ห้องโดยสาร");
    await expect(photos).toContainText("8. กระบะ / ห้องโดยสาร");

    // ลบรูปเลขไมล์ออก แล้วลองส่ง (ยังไม่ติ๊กรับรองด้วย) → ส่งไม่ได้ บอกทั้งสองเหตุผล
    const mileageSlot = photos.locator("div.border.rounded", { hasText: "6. ภาพหน้าปัดเลขไมล์" });
    await mileageSlot.getByRole("button", { name: "ลบ", exact: true }).click();
    await h.swalClick(page, "ลบรูป");
    await expect(photos).toContainText("แนบแล้ว 7/8 รูป");
    await page.getByRole("button", { name: "ส่งผลการตรวจ", exact: true }).click();
    await expect(page.getByText('กรุณาแนบรูป "ภาพหน้าปัดเลขไมล์"')).toBeVisible();
    await expect(page.getByText("กรุณาติ๊กรับรองว่าข้อมูลถูกต้องและเป็นความจริง")).toBeVisible();

    // แนบรูปเลขไมล์กลับ
    await mileageSlot.locator('input[type="file"]').setInputFiles(h.PHOTO);
    await expect(photos).toContainText("แนบแล้ว 8/8 รูป");

    await h.certifyAndSubmit(page);
    await context.close();
  });

  test("ระบุผู้ลงนาม: คนละฝ่ายไม่ได้ ฝ่ายเดียวกับรถได้", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto(`vehicle-scoring?inspectionid=${inspectionId}`);

    // ระบุคนที่ใช้งานไม่ได้: บอกเหตุผลพร้อมช่องทางติดต่อ (ไม่มีสิทธิ์ปีนี้ คงปีไว้)
    const LABEL = "(ผู้ตรวจ/ผู้แทนหน่วยงานเจ้าของยานพาหนะ) กรุณาติดต่อ กพน-ห. 60521";
    const cannotSign = [
      [E.UNKNOWN_USERCODE, `ไม่พบรหัสพนักงาน ${E.UNKNOWN_USERCODE} ${LABEL}`],
      [E.USERS.INACTIVE.usercode, `บัญชี ${E.USERS.INACTIVE.usercode} ถูกระงับการใช้งาน ${LABEL}`],
      [E.USERS.NO_ACCESS.usercode, new RegExp(`${E.USERS.NO_ACCESS.usercode} ไม่มีสิทธิ์ใช้งานระบบในปี \\d{4} ${LABEL.replace(/[().]/g, "\\$&")}`)],
    ];
    for (const [code, message] of cannotSign) {
      await h.assignSigner(page, code);
      await expect(page.locator(".bg-red-100")).toContainText(message);
    }

    await h.assignSigner(page, E.USERS.A3.usercode);
    await expect(page.locator(".bg-red-100")).toContainText("ต้องอยู่ฝ่ายเดียวกับยานพาหนะ คือ อสน.");
    await expect(page.getByPlaceholder("รหัสพนักงาน")).toBeVisible(); // ยังระบุใหม่ได้

    await h.assignSigner(page, E.USERS.A2.usercode);
    await expect(page.getByText("ระบุผู้ลงนามเรียบร้อย")).toBeVisible();
    await expect(page.getByPlaceholder("รหัสพนักงาน")).toHaveCount(0); // ระบุแล้วเปลี่ยนไม่ได้
    await context.close();
  });

  test("S1 ยังอนุมัติไม่ได้ ระหว่างรอผู้ลงนาม", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await h.openSignDetail(page, inspectionId);
    await expect(page.getByText("รอผู้ลงนามลงนาม")).toBeVisible();
    await expect(page.getByRole("button", { name: "อนุมัติ", exact: true })).toHaveCount(0);
    await context.close();
  });

  test("A2 เห็นงานในแท็บถึงคิวฉัน และลงนาม", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A2", testInfo);
    await page.goto("sign");
    const row = page.locator("tbody tr", { hasText: PLATE });
    await expect(row).toBeVisible();
    await row.getByRole("button").click();

    await expect(page).toHaveURL(/sign-detail/);
    await expect(page.getByTestId("job-status")).toContainText("บันทึกผล");
    await h.sign(page);
    // สถานะของงานเปลี่ยนตามทันที ไม่ต้องรีเฟรช
    await expect(page.getByTestId("job-status")).toContainText("ลงนามแล้ว รออนุมัติ");
    // ลงนามแล้ว ปุ่มลงนามหายไป และผู้ลงนามอนุมัติงานเดียวกันเองไม่ได้
    await expect(page.getByRole("button", { name: "ลงนาม", exact: true })).toHaveCount(0);
    await expect(page.getByText("คุณเป็นผู้ลงนามของงานนี้ จึงอนุมัติงานเดียวกันไม่ได้")).toBeVisible();
    await context.close();
  });

  test("S1 อนุมัติคนแรก และอนุมัติซ้ำไม่ได้", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await h.openSignDetail(page, inspectionId);
    await h.approve(page);
    await expect(page.getByTestId("job-status")).toContainText("อนุมัติแล้ว 1 คน");
    await expect(page.getByText("คุณอนุมัติแล้ว รอผู้ดูแลระบบอีกคนอนุมัติ")).toBeVisible();
    await expect(page.getByRole("button", { name: /^อนุมัติ/ })).toHaveCount(0);
    await context.close();
  });

  test("S2 อนุมัติปิดงาน ต้องกรอกคะแนน ตรอ. ก่อน", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S2", testInfo);
    await h.openSignDetail(page, inspectionId);

    // ไม่กรอกคะแนน ตรอ. → ระบบเตือน
    await page.getByRole("button", { name: "อนุมัติปิดงาน", exact: true }).click();
    await expect(h.swal(page)).toContainText("ยังไม่ได้กรอกคะแนน ตรอ.");
    await h.swalClick(page, "ตกลง");

    await h.approve(page, { final: true, torScore: 15 });
    await expect(page.getByTestId("job-status")).toContainText("เสร็จสิ้น");
    await expect(page.getByText("อนุมัติครบ ปิดงานแล้ว")).toBeVisible();
    await context.close();
  });

  test("A1 เห็นงานในแท็บเสร็จสิ้น แก้ไม่ได้ และเปิด PDF ได้", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto("save-data");
    await page.getByRole("button", { name: "เสร็จสิ้น", exact: true }).click();
    await page.getByPlaceholder("ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)").fill(PLATE);
    const row = page.locator("tbody tr", { hasText: PLATE });
    await expect(row).toBeVisible();

    // PDF สร้างในเบราว์เซอร์ ปกติเปิดในแท็บใหม่ แต่ Chrome แบบไม่มีหน้าจอแสดง PDF ไม่ได้
    // จึงทำให้เหมือนเบราว์เซอร์บล็อกป๊อปอัป ระบบจะถอยไปโหลดไฟล์ลงเครื่องแทน แล้วตรวจไฟล์ที่ได้
    await page.evaluate(() => {
      window.open = () => null;
    });
    const downloading = page.waitForEvent("download");
    await row.getByRole("button", { name: "ออกใบรายงานผล (PDF)" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^vcr_.*\.pdf$/);
    const fs = require("fs");
    const head = fs.readFileSync(await download.path()).subarray(0, 5).toString();
    expect(head).toBe("%PDF-");

    // ผู้ตรวจ (admin) เปิดงานที่ปิดแล้วได้แบบอ่านอย่างเดียว
    await page.goto(`vehicle-scoring?inspectionid=${inspectionId}`);
    await expect(page.getByRole("button", { name: "ส่งผลการตรวจ", exact: true })).toHaveCount(0);
    // แถบบนหน้าบอกช่องทางติดต่อ (หลังบ้านส่งมาจาก config/support.js)
    await expect(page.getByText("ผลการตรวจนี้อนุมัติครบและปิดงานแล้ว ดูได้แต่แก้ไขไม่ได้ หากต้องการแก้ไข กรุณาติดต่อ กพน-ห. 60521")).toBeVisible();

    // หน้าเว็บซ่อนปุ่มแก้ไขไว้แล้ว แต่ถ้าส่งคำสั่งแก้ไขตรงไปที่หลังบ้าน (เช่นเปิดหน้าค้างไว้ตอนงานถูกปิด)
    // ต้องถูกปฏิเสธพร้อมช่องทางติดต่อ ทั้งบันทึกผลและแก้รูป
    const save = await page.request.put(`${E.API_URL}/vehicle-inspection/${inspectionId}`, { data: { submit: false } });
    expect(save.status()).toBe(403);
    expect((await save.json()).message).toBe("ผลการตรวจนี้อนุมัติครบและปิดงานแล้ว แก้ไขไม่ได้ กรุณาติดต่อ กพน-ห. 60521");
    const removePhoto = await page.request.delete(`${E.API_URL}/vehicle-inspection/${inspectionId}/files/1?kind=condition`);
    expect(removePhoto.status()).toBe(403);
    expect((await removePhoto.json()).message).toBe("ผลการตรวจนี้ปิดงานแล้ว แก้ไขรูปสภาพยานพาหนะไม่ได้ กรุณาติดต่อ กพน-ห. 60521");
    await context.close();
  });
});
