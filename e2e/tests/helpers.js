// ขั้นตอนที่ใช้ซ้ำหลายเทสต์ เขียนเป็นฟังก์ชันไว้ที่เดียว
// ถ้าหน้าเว็บเปลี่ยนชื่อปุ่ม แก้ที่ไฟล์นี้ไฟล์เดียว
const path = require("path");
const { expect } = require("@playwright/test");
const E = require("../e2e.config");

const PHOTO = path.join(__dirname, "..", ".tmp", "photo.jpg");

// ── เปิดเบราว์เซอร์แยกของแต่ละบทบาท (session จาก auth.setup.js) ──
// ใช้ค่าจอ/ภาษาเดียวกับโปรเจกต์ที่กำลังรัน (desktop หรือ mobile)
// role = null คือเปิดแบบยังไม่ได้เข้าสู่ระบบ
async function openAs(browser, role, testInfo) {
  const u = testInfo.project.use;
  const context = await browser.newContext({
    baseURL: E.WEB_URL,
    storageState: role ? E.authFile(role) : undefined,
    viewport: u.viewport,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
    locale: "th-TH",
    timezoneId: "Asia/Bangkok",
  });
  const page = await context.newPage();
  return { context, page };
}

// ── เข้าสู่ระบบผ่านหน้าเว็บ ──
async function login(page, usercode, password = E.PASSWORD) {
  await page.goto("login");
  await page.locator("#usercode").fill(usercode);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ", exact: true }).click();
}

// ── หน้าต่าง sweetalert2 ──
const swal = (page) => page.locator(".swal2-popup");

async function swalClick(page, buttonText) {
  await swal(page).getByRole("button", { name: buttonText, exact: true }).click();
}

// ปุ่มยืนยันของหน้าต่าง (บางหน้าต่างใช้คำว่า OK ค่าเริ่มต้นของ sweetalert2)
async function swalConfirm(page) {
  await swal(page).locator(".swal2-confirm").click();
}

// ── 1. สร้างแผน (เมนู สร้างแบบฟอร์ม) ──
async function createPlan(page, plateNo) {
  await page.goto("create-form");
  await page.getByRole("button", { name: "สร้างแบบฟอร์มใบตรวจสภาพยานพาหนะ" }).click();

  const org = page.getByRole("combobox", { name: /เลือกหน่วยงาน/ });
  await org.click();
  await org.fill(E.OWNER_ORG);
  await page.getByRole("option", { name: new RegExp(`\\(${E.OWNER_ORG}\\)`) }).click();
  await page.getByRole("button", { name: "ยืนยัน", exact: true }).click();

  await expect(page).toHaveURL(/create-form-select/);
  await page.locator("#SearchVehicle").fill(plateNo);
  const row = page.locator("tbody tr", { hasText: plateNo });
  await row.locator('input[type="checkbox"]').check();
  await page.getByRole("button", { name: "สร้างแผนการตรวจ", exact: true }).click();

  // หน้าต่างยืนยันก่อนสร้าง บอกจำนวนและทะเบียนให้ทวน
  await expect(swal(page)).toContainText("สร้างแผนการตรวจ 1 คัน?");
  // จัดเป็นกล่องสรุป (swalSummary) ทะเบียนอยู่ในกล่อง
  await expect(swal(page).locator(".swal-sum-box")).toContainText(plateNo);
  await swalClick(page, "สร้างแผน");

  await expect(swal(page)).toContainText("สร้างแผนเรียบร้อย");
  await swalClick(page, "ตกลง");
}

// ── 2. เริ่มตรวจ (เมนู บันทึกข้อมูล แท็บรอตรวจ) คืนเลขรอบตรวจ ──
async function startInspection(page, plateNo) {
  await page.goto("save-data");
  await page.getByPlaceholder("ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)").fill(plateNo);
  const row = page.locator("tbody tr", { hasText: plateNo });
  await row.getByRole("button", { name: "เริ่มตรวจ" }).click();

  await expect(swal(page)).toContainText("ต้องการสร้างแบบฟอร์ม");
  await swalClick(page, "ตกลง");
  await expect(swal(page)).toContainText("ดำเนินการสร้างแบบฟอร์ม");
  await swalConfirm(page);

  await expect(page).toHaveURL(/vehicle-scoring.*inspectionid=\d+/);
  return Number(new URL(page.url()).searchParams.get("inspectionid"));
}

// ── 3. กรอกผลตรวจให้ครบ (ยังไม่ติ๊กรับรอง ยังไม่ส่ง) ──
async function fillInspection(page, { mileage = "50000", torPass = false } = {}) {
  await page.getByPlaceholder("เช่น 96500").fill(mileage);

  if (torPass) await page.getByRole("button", { name: "ผ่าน (20)" }).click();

  // ตอบ "ปกติ" ทุกข้อ (ข้อ "อื่นๆ" ไม่มีปุ่มปกติ จึงไม่ถูกกด)
  const normal = page.getByRole("button", { name: "ปกติ", exact: true });
  await expect(normal.first()).toBeVisible();
  const count = await normal.count();
  for (let i = 0; i < count; i++) await normal.nth(i).click();

  await page.getByLabel("ไม่มีการดัดแปลง").check();

  await uploadPhotos(page);
}

// รูปประกอบทุกช่องของรอบตรวจ (รถยนต์ 8 / จักรยานยนต์ 6) ช่องเลือกไฟล์ซ่อนอยู่ แนบไฟล์ตรงได้เลย
// expectedCount: ตรวจจำนวนช่องด้วย (ไม่ส่งมา = ใช้ตามที่หน้าเว็บแสดง)
function photoSection(page) {
  return page.locator("section").filter({
    has: page.getByRole("heading", { name: /ภาพถ่ายประกอบการตรวจ/ }),
  });
}

async function uploadPhotos(page, { expectedCount } = {}) {
  const photos = photoSection(page);
  const inputs = photos.locator('input[type="file"]');
  await expect(inputs.first()).toBeAttached();
  if (expectedCount) await expect(inputs).toHaveCount(expectedCount);
  const count = await inputs.count();
  for (let i = 0; i < count; i++) {
    await inputs.nth(i).setInputFiles(PHOTO);
    await expect(photos.getByRole("button", { name: "เปลี่ยนรูป" })).toHaveCount(i + 1);
  }
  await expect(photos).toContainText(`แนบแล้ว ${count}/${count} รูป`);
  return count;
}

// ── 4. ติ๊กรับรองแล้วส่งผล ──
async function certifyAndSubmit(page) {
  await page.getByLabel(/ข้าพเจ้าขอรับรอง/).check();
  await page.getByRole("button", { name: "ส่งผลการตรวจ", exact: true }).click();
  // ส่งแล้วหน้าโหลดใหม่ และแผงผู้ลงนามขึ้นช่องกรอกรหัสพนักงาน
  await expect(page.getByPlaceholder("รหัสพนักงาน")).toBeVisible();
}

// ── 5. ระบุผู้ลงนาม ──
async function assignSigner(page, usercode) {
  await page.getByPlaceholder("รหัสพนักงาน").fill(usercode);
  await page.getByRole("button", { name: "บันทึกผู้ลงนาม" }).click();
}

// ── 6. หน้าลงนาม/อนุมัติ ──
async function openSignDetail(page, inspectionId) {
  await page.goto(`sign-detail?inspectionid=${inspectionId}`);
  await expect(page.getByRole("heading", { name: "ผู้ลงนามและผู้อนุมัติ" })).toBeVisible();
}

async function sign(page) {
  await page.getByRole("button", { name: "ลงนาม", exact: true }).click();
  await swalClick(page, "ยืนยันลงนาม");
  await expect(swal(page)).toContainText("ลงนามเรียบร้อย");
  await swalClick(page, "ตกลง");
}

async function approve(page, { final = false, torScore = null } = {}) {
  if (torScore !== null) await page.getByPlaceholder("0 - 20").fill(String(torScore));
  await page.getByRole("button", { name: final ? "อนุมัติปิดงาน" : "อนุมัติ", exact: true }).click();
  await swalClick(page, "ยืนยันอนุมัติ");
  await expect(swal(page)).toContainText(final ? "อนุมัติครบ ปิดงานเรียบร้อย" : "อนุมัติเรียบร้อย");
  await swalClick(page, "ตกลง");
}

module.exports = {
  PHOTO,
  openAs,
  login,
  swal,
  swalClick,
  swalConfirm,
  createPlan,
  startInspection,
  fillInspection,
  uploadPhotos,
  photoSection,
  certifyAndSubmit,
  assignSigner,
  openSignDetail,
  sign,
  approve,
};
