// หน้าเกณฑ์คะแนนและรูปประกอบ: แก้แล้วยังไม่บันทึก ออกจากหน้าต้องถามก่อน (ตรงกับ MNG-08)
// ไม่กดบันทึกจริง เกณฑ์ในฐานทดสอบจึงไม่เปลี่ยน
const { test, expect } = require("@playwright/test");
const h = require("./helpers");

test("แก้ชื่อรูปแล้วออกจากหน้า: ต้องถามก่อน และถามแค่ครั้งเดียว", async ({ browser }, testInfo) => {
  const { context, page } = await h.openAs(browser, "S1", testInfo);
  await page.goto("manage/criteria");

  const slot5 = page.getByLabel("ชื่อภาพช่องที่ 5").filter({ visible: true });
  const original = await slot5.inputValue();
  await slot5.fill("ภาพห้องเครื่องยนต์ (E2E)");

  // 1) กดกลับ → ถาม → เลือก "ไปที่ปุ่มบันทึก" = อยู่หน้าเดิม สิ่งที่แก้ยังอยู่ ไม่บันทึกให้เอง
  await page.getByRole("button", { name: "กลับหน้าจัดการข้อมูล" }).click();
  await expect(h.swal(page)).toContainText("ยังไม่ได้บันทึก");
  await h.swalClick(page, "ไปที่ปุ่มบันทึก");
  await expect(h.swal(page)).toHaveCount(0);
  await expect(page).toHaveURL(/manage\/criteria/);
  await expect(slot5).toHaveValue("ภาพห้องเครื่องยนต์ (E2E)");

  // 2) กดเมนู "บันทึกข้อมูล" บนแถบหัว (หน้านี้ถูกเติม ?year= ให้อัตโนมัติ เคยทำให้ถามซ้ำ 2 ครั้ง)
  //    → ถาม → "ออกโดยไม่บันทึก" = ไปหน้าใหม่ได้ และไม่มีหน้าต่างที่สองขึ้นมาอีก
  await page.getByRole("link", { name: "บันทึกข้อมูล", exact: true }).filter({ visible: true }).click();
  await expect(h.swal(page)).toContainText("ยังไม่ได้บันทึก");
  await h.swalClick(page, "ออกโดยไม่บันทึก");
  await expect(page).toHaveURL(/save-data\?year=/);
  await page.waitForTimeout(800);
  await expect(h.swal(page)).toHaveCount(0);

  // 3) กลับมาหน้าเกณฑ์ ค่ายังเป็นค่าเดิม (ไม่ได้ถูกบันทึก)
  await page.goto("manage/criteria");
  await expect(slot5).toHaveValue(original);
  await context.close();
});
