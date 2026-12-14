// แดชบอร์ดสาธารณะ (ลิงก์บนเว็บ อหท. ใน intranet): ไม่ต้องเข้าสู่ระบบ ดูได้อย่างเดียว
// ทั้งแดชบอร์ดรวม รายหน่วยงาน หน้าต่างรายละเอียดรถ และรายงาน PDF
// หน้าอื่นและการเขียนข้อมูลทุกชนิดยังต้องเข้าสู่ระบบเหมือนเดิม
// รันหลัง 02-main-flow (ทดสอบ 1001 ปิดงานแล้ว มีรูปและผู้ลงนามครบ)
const fs = require("fs");
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");
const db = require("./db");

const PLATE = E.VEHICLES.MAIN.plate_no;

async function closedInspectionId() {
  const rows = await db.query(
    `SELECT i.inspection_id FROM chk_inspections i
       JOIN chk_checkupplan p ON p.id = i.plan_id JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
      WHERE v.plate_no = ? AND p.statusid = 6 ORDER BY i.inspection_id DESC LIMIT 1`,
    [PLATE],
  );
  return rows[0] ? rows[0].inspection_id : null;
}

test.describe.serial("แดชบอร์ดสาธารณะ (ไม่เข้าสู่ระบบ)", () => {
  test("เปิด /dashboard ได้เลย แถบด้านบนมีแค่ปุ่มเข้าสู่ระบบ", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, null, testInfo);
    await page.goto("dashboard");
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole("heading", { name: "ทั้ง กฟผ." })).toBeVisible();
    await expect(page.getByText("ฝ่ายที่มียานพาหนะ")).toBeVisible();

    const nav = page.locator("nav").first();
    await expect(nav.getByRole("link", { name: "เข้าสู่ระบบ" })).toBeVisible();
    for (const menu of ["หน้าหลัก", "สร้างแบบฟอร์ม", "บันทึกข้อมูล", "ลงนาม", "รายงาน", "จัดการข้อมูล"]) {
      await expect(nav.getByRole("link", { name: menu, exact: true })).toHaveCount(0);
    }
    await expect(page.getByRole("button", { name: /^โปรไฟล์/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "เปิดเมนู" })).toHaveCount(0);

    // ปุ่มเข้าสู่ระบบพาไปหน้า login
    await nav.getByRole("link", { name: "เข้าสู่ระบบ" }).click();
    await expect(page).toHaveURL(/\/login/);
    await context.close();
  });

  test("ไปแดชบอร์ดรายหน่วยงาน เปิดรายละเอียดรถ และพิมพ์ PDF ได้ / ลิงก์ ทั้ง กฟผ. กลับ /dashboard", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, null, testInfo);
    await page.goto(`dashboard/org/${E.OWNER_ORG}`);
    const row = page.locator("tbody tr", { hasText: PLATE });
    await expect(row).toBeVisible();

    await row.getByRole("button", { name: "รายละเอียด" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).not.toContainText("โหลดข้อมูลผู้ลงนามไม่สำเร็จ");

    // PDF: ทำให้เหมือนบล็อกป๊อปอัป ระบบจะโหลดไฟล์ลงเครื่องแทน (Chrome แบบไม่มีหน้าจอแสดง PDF ไม่ได้)
    await page.evaluate(() => {
      window.open = () => null;
    });
    const downloading = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "ดูรายงาน PDF" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^vcr_.*\.pdf$/);
    expect(fs.readFileSync(await download.path()).subarray(0, 5).toString()).toBe("%PDF-");
    // รูปใน PDF ต้องโหลดได้ (ไฟล์ใหญ่เกิน 100 KB แปลว่ามีรูปจริง ไม่ใช่ช่องว่าง)
    expect(fs.statSync(await download.path()).size).toBeGreaterThan(100_000);

    await dialog.getByRole("button", { name: "ปิด" }).click();
    await page.getByRole("link", { name: "ทั้ง กฟผ." }).click();
    await expect(page).toHaveURL(/\/dashboard\?year=/);
    await context.close();
  });

  test("หน้าอื่นยังต้องเข้าสู่ระบบ: พิมพ์ที่อยู่เองแล้วเด้งไปหน้า login", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, null, testInfo);
    for (const p of ["save-data", "create-form", "sign", "report", "manage", "vehicle-scoring?inspectionid=1"]) {
      await page.goto(p);
      await expect(page, `${p} ต้องเด้งไป login`).toHaveURL(/\/login/);
    }
    await context.close();
  });

  test("หลังบ้าน: ผู้ชมอ่านได้เฉพาะที่แดชบอร์ดใช้ เขียนข้อมูลไม่ได้ทุกชนิด", async ({ browser }, testInfo) => {
    const id = await closedInspectionId();
    expect(id).not.toBeNull();
    const { context, page } = await h.openAs(browser, null, testInfo);
    const api = (path) => `${E.API_URL}${path}`;
    const year = new Date().getFullYear() + 543;

    // อ่านได้ (ที่แดชบอร์ด รายละเอียด และ PDF ใช้)
    for (const path of [`/dashboard/overview?year=${year}`, `/dashboard/orgs?year=${year}`,
      `/dashboard/org/${E.OWNER_ORG}?year=${year}`, "/plan/year",
      `/vehicle-inspection/${id}`, `/vehicle-inspection/${id}/signers`, `/vehicle-inspection/${id}/files`,
      `/vehicle-inspection/${id}/files/kind/defect_photo`]) {
      const res = await page.request.get(api(path));
      expect(res.status(), `GET ${path}`).toBe(200);
    }
    // ผลตรวจที่ผู้ชมได้ แก้ไม่ได้
    const one = await (await page.request.get(api(`/vehicle-inspection/${id}`))).json();
    expect(JSON.stringify(one)).toContain('"editable":false');

    // GET อื่นนอกรายการ ยังต้องเข้าสู่ระบบ
    for (const path of ["/plan/data", "/vehicle-inspection/pending-signatures", "/users", "/criteria"]) {
      const res = await page.request.get(api(path));
      expect(res.status(), `GET ${path}`).toBe(401);
    }

    // เขียนข้อมูลไม่ได้ทุกชนิด
    const writes = [
      ["put", `/vehicle-inspection/${id}`, { data: { submit: false } }],
      ["post", `/vehicle-inspection/${id}/sign`, { data: {} }],
      ["post", `/vehicle-inspection/${id}/approve`, { data: {} }],
      ["post", `/vehicle-inspection/${id}/return`, { data: { reason: "x" } }],
      ["delete", `/vehicle-inspection/${id}/files/1`, {}],
      ["delete", `/plan/delete-selected?id=1`, {}],
      ["post", "/plan/addplan", { data: { vehicleIds: [1], year: 2569, org: E.OWNER_ORG } }],
    ];
    for (const [method, path, opts] of writes) {
      const res = await page.request[method](api(path), opts);
      expect(res.status(), `${method.toUpperCase()} ${path}`).toBe(401);
    }
    await context.close();
  });

  test("คนที่เข้าสู่ระบบแล้วเปิด /dashboard ยังเห็นเมนูครบเหมือนเดิม", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto("dashboard");
    const nav = page.locator("nav").first();
    await expect(nav.getByRole("link", { name: "บันทึกข้อมูล", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^โปรไฟล์/ })).toBeVisible();
    await expect(nav.getByRole("link", { name: "เข้าสู่ระบบ" })).toHaveCount(0);
    await context.close();
  });
});
