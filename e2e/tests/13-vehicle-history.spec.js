// ประวัติการตรวจทุกปีของยานพาหนะ 1 คัน (components/VehicleHistoryModal.vue + backend/services/vehicleHistory.js)
// เปิดได้จากหน้าต่างรายละเอียดรถในแดชบอร์ด (ทุกคน รวมคนที่ไม่ได้เข้าสู่ระบบ)
// และจากหน้าจัดการยานพาหนะ (superadmin) ดูอย่างเดียว เห็นทุกฝ่าย
// แสดงเฉพาะงานที่อนุมัติครบและปิดงานแล้ว (สถานะ 6)
//
// รันหลัง 02-main-flow (ทดสอบ 1001 ปิดงานปีนี้แล้ว มีรูปและผู้ลงนามครบ)
// เพิ่มแผนของปีที่แล้วที่ยังรอตรวจด้วย SQL ในฐาน _e2e ปีนั้นต้องไม่อยู่ในประวัติ
const fs = require("fs");
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");
const db = require("./db");

const YEAR = new Date().getFullYear() + 543;
const PLATE = E.VEHICLES.MAIN.plate_no;

const historyDialog = (page) => page.getByRole("dialog", { name: /^ประวัติการตรวจ/ });
const ONLY_DONE_NOTE = "แสดงเฉพาะผลการตรวจที่อนุมัติครบและปิดงานแล้ว";

async function vehicleIdOf(plate) {
  const [row] = await db.query("SELECT vehicle_id FROM chk_vehicles WHERE plate_no = ?", [plate]);
  return row.vehicle_id;
}

// ปีที่ปิดงานแล้วของรถคันนี้ ปีล่าสุดก่อน (ลำดับเดียวกับที่หน้าต่างต้องแสดง)
async function doneYears(plate) {
  const rows = await db.query(
    `SELECT p.year FROM chk_checkupplan p JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
      WHERE v.plate_no = ? AND p.statusid = 6 ORDER BY p.year DESC`,
    [plate],
  );
  return rows.map((r) => String(r.year));
}

test.describe.serial("ประวัติการตรวจของยานพาหนะ", () => {
  test.beforeAll(async () => {
    const vehicleId = await vehicleIdOf(PLATE);
    await db.execute(
      "INSERT IGNORE INTO chk_checkupplan (year, orgid, vehicle_id, statusid) VALUES (?, ?, ?, 1)",
      [YEAR - 1, E.OWNER_ORG, vehicleId],
    );
  });

  test("ไม่เข้าสู่ระบบ: เปิดจากหน้าต่างรายละเอียดรถ เห็นเฉพาะปีที่ปิดงานแล้ว ปีล่าสุดก่อน และออก PDF ได้", async ({ browser }, testInfo) => {
    const years = await doneYears(PLATE);
    expect(years).toContain(String(YEAR));

    const { context, page } = await h.openAs(browser, null, testInfo);
    await page.goto(`dashboard/org/${E.OWNER_ORG}?year=${YEAR}`);
    await page.locator("tbody tr", { hasText: PLATE }).getByRole("button", { name: "รายละเอียด" }).click();
    const detail = page.getByRole("dialog", { name: new RegExp(PLATE) }).first();
    await detail.getByRole("button", { name: "ประวัติการตรวจทุกปี" }).click();

    const history = historyDialog(page);
    await expect(history).toBeVisible();
    const rows = history.locator("tbody tr");
    await expect(rows).toHaveCount(years.length);
    await expect(rows.locator("td:first-child")).toHaveText(years);

    // ปีนี้ปิดงานแล้ว: มีคะแนน ผล และปุ่ม PDF / ปีที่แล้วยังรอตรวจ: ไม่อยู่ในประวัติ / ไม่มีคอลัมน์สถานะ
    const thisYear = rows.filter({ hasText: String(YEAR) });
    await expect(thisYear).toContainText(/\d+\.\d{2} % (ผ่าน|ไม่ผ่าน)/);
    await expect(rows.filter({ hasText: String(YEAR - 1) })).toHaveCount(0);
    await expect(history.getByRole("columnheader", { name: "สถานะ" })).toHaveCount(0);
    await expect(history).toContainText(ONLY_DONE_NOTE);

    // PDF: ทำให้เหมือนบล็อกป๊อปอัป ระบบจะโหลดไฟล์ลงเครื่องแทน และต้องมีรูปจริง (เกิน 100 KB)
    await page.evaluate(() => {
      window.open = () => null;
    });
    const downloading = page.waitForEvent("download");
    await thisYear.getByRole("button", { name: "PDF" }).click();
    const download = await downloading;
    expect(fs.readFileSync(await download.path()).subarray(0, 5).toString()).toBe("%PDF-");
    expect(fs.statSync(await download.path()).size).toBeGreaterThan(100_000);

    // Esc ปิดแค่หน้าต่างประวัติ หน้าต่างรายละเอียดรถยังอยู่
    await page.keyboard.press("Escape");
    await expect(history).toHaveCount(0);
    await expect(detail).toBeVisible();
    await context.close();
  });

  test("หลังบ้าน: ไม่เข้าสู่ระบบอ่านประวัติได้ / รถที่ไม่มีได้ 404 / รหัสที่ไม่ใช่ตัวเลขยังต้องเข้าสู่ระบบ", async ({ playwright }) => {
    const api = await playwright.request.newContext();
    const vehicleId = await vehicleIdOf(PLATE);

    const res = await api.get(`${E.API_URL}/dashboard/vehicle/${vehicleId}/history`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.vehicle.plate_no).toBe(PLATE);
    expect(body.rows.map((r) => String(r.year))).toEqual(await doneYears(PLATE));
    // ทุกแถวเป็นงานที่ปิดแล้ว จึงมีรอบตรวจและคะแนนครบ
    body.rows.forEach((r) => {
      expect(r.inspection_id).toBeTruthy();
      expect(r.score).not.toBeNull();
    });

    expect((await api.get(`${E.API_URL}/dashboard/vehicle/999999/history`)).status()).toBe(404);
    expect((await api.get(`${E.API_URL}/dashboard/vehicle/abc/history`)).status()).toBe(401);
    await api.dispose();
  });

  test("superadmin: ปุ่มประวัติการตรวจนับเฉพาะปีที่ปิดงาน / รถที่ไม่มีผลที่ปิดงานยังกดได้ และบอกว่ายังไม่มี", async ({ browser }, testInfo) => {
    const years = await doneYears(PLATE);
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await page.goto("manage/vehicle");

    const search = page.getByPlaceholder("ทะเบียน เลข กฟผ. ยี่ห้อ ประเภทยานพาหนะ");
    await search.fill(PLATE);
    await search.press("Enter");
    await page.locator("tbody tr", { hasText: PLATE }).getByRole("button", { name: "ดู", exact: true }).click();

    await page.getByRole("button", { name: `ประวัติการตรวจ (${years.length} ปี)` }).filter({ visible: true }).click();
    const history = historyDialog(page);
    await expect(history).toBeVisible();
    await expect(history.locator("tbody tr td:first-child")).toHaveText(years);
    await history.getByRole("button", { name: "ปิด" }).click();
    await expect(history).toHaveCount(0);

    // รถที่ยังไม่มีผลที่ปิดงาน (มีแผนแต่ยังไม่เสร็จ) ปุ่มไม่มีตัวเลข กดแล้วบอกว่ายังไม่มี
    const [notDone] = await db.query(
      `SELECT v.plate_no FROM chk_vehicles v
        WHERE EXISTS (SELECT 1 FROM chk_checkupplan p WHERE p.vehicle_id = v.vehicle_id)
          AND NOT EXISTS (SELECT 1 FROM chk_checkupplan p WHERE p.vehicle_id = v.vehicle_id AND p.statusid = 6)
        ORDER BY v.vehicle_id LIMIT 1`,
    );
    await search.fill(notDone.plate_no);
    await search.press("Enter");
    await page.locator("tbody tr", { hasText: notDone.plate_no }).first().getByRole("button", { name: "ดู", exact: true }).click();
    await page.getByRole("button", { name: "ประวัติการตรวจ", exact: true }).filter({ visible: true }).click();
    await expect(history).toContainText("ยังไม่มีผลการตรวจที่อนุมัติครบและปิดงาน");
    await expect(history).toContainText(ONLY_DONE_NOTE);
    await expect(history.locator("tbody tr")).toHaveCount(0);
    await context.close();
  });
});
