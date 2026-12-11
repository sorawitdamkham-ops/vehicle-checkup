// แบ่งหน้าตาราง: ทุกหน้าที่เป็นรายการใช้ตัวเดียวกัน (components/TablePager.vue + utils/tablePaging.js)
// เลือก 20 / 50 / 100 / ทั้งหมด ค่าที่เลือกใช้ร่วมกันทุกตาราง ลำดับนับต่อเนื่อง เปลี่ยนแท็บหรือค้นหาแล้วกลับหน้า 1
//
// เพิ่มข้อมูลให้เกิน 1 หน้าด้วย SQL ในฐาน _e2e: แผนปีนี้ของ อสน. 50 คัน (ปิดงานแล้ว 25 / รอตรวจ 25)
// และรถของ อสก. ที่ยังไม่มีแผนอีก 25 คัน
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");
const db = require("./db");

const YEAR = new Date().getFullYear() + 543;
const OTHER_ORG = "O0003";

const sizeSelect = (page) => page.getByLabel("แถวต่อหน้า");
const nav = (page) => page.getByRole("navigation", { name: "เปลี่ยนหน้า" });
const range = (page) => page.getByText(/^แสดง \d+-\d+ จาก \d+ รายการ$/);
const bodyRows = (page) => page.locator("tbody tr").filter({ visible: true });

async function addVehicles(prefix, count, orgid) {
  const values = Array.from({ length: count }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return [`PAGER-${prefix}-${n}`, `หน้า${prefix} ${n}`, "กรุงเทพมหานคร", `PAGERCH-${prefix}-${n}`, 1, orgid, "2020-01-15", 1, "Toyota", "PAGER"];
  });
  await db.execute(
    `INSERT INTO chk_vehicles (asset_no, plate_no, plate_province, chassis_no, form_id, orgid, first_use_date, status, brand, model) VALUES ?`,
    [values],
  );
}

// แต่ละหน้า: ไปหน้านั้น แล้วทำให้รายการยาวเกิน 20 แถว / numbered = มีคอลัมน์ลำดับ (ช่องที่เท่าไร)
const PAGES = [
  { name: "create-form-edit", numbered: 1, open: (p) => p.goto(`create-form-edit?year=${YEAR}&org=${E.OWNER_ORG}&orgabbr=อสน.`) },
  {
    name: "create-form-select",
    open: (p) => p.goto(`create-form-select?year=${YEAR}&org=${encodeURIComponent(JSON.stringify({ costctr: OTHER_ORG, unit_id: null, abbr: "อสก." }))}`),
  },
  {
    name: "save-data",
    numbered: 0,
    open: async (p) => {
      await p.goto("save-data");
      await p.getByRole("button", { name: "ทั้งหมด", exact: true }).click();
    },
  },
  {
    name: "sign",
    numbered: 0,
    open: async (p) => {
      await p.goto("sign");
      await p.getByRole("button", { name: /^ลงนาม\/อนุมัติแล้ว/ }).click();
    },
  },
  { name: "report", numbered: 0, open: (p) => p.goto("report") },
  { name: "manage/user", open: (p) => p.goto("manage/user") },
  { name: "manage/vehicle", open: (p) => p.goto("manage/vehicle") },
  { name: "dashboard/org", numbered: 0, open: (p) => p.goto(`dashboard/org/${E.OWNER_ORG}`) },
];

test.describe.serial("แบ่งหน้าตารางแบบเดียวกันทุกหน้า", () => {
  test.beforeAll(async () => {
    await addVehicles("ก", 50, E.OWNER_ORG);
    await addVehicles("ข", 25, OTHER_ORG);
    await db.execute(
      `INSERT INTO chk_checkupplan (year, orgid, vehicle_id, statusid)
         SELECT ?, orgid, vehicle_id, IF(CAST(RIGHT(asset_no, 2) AS UNSIGNED) <= 25, 6, 1) FROM chk_vehicles WHERE asset_no LIKE 'PAGER-ก-%'`,
      [YEAR],
    );
    await db.execute(
      `INSERT INTO chk_inspections (plan_id, inspection_date, summary_score, is_unfit, orgid_snapshot, org_name_snapshot, org_abbr_snapshot, unit_abbr_snapshot)
         SELECT p.id, NOW(), 80, 0, p.orgid, 'ฝ่ายสนับสนุนภาคเหนือ', 'อสน.', 'อสน.'
           FROM chk_checkupplan p JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
          WHERE v.asset_no LIKE 'PAGER-ก-%' AND p.statusid = 6`,
    );
    // S1 เป็นผู้อนุมัติของงานที่ปิดแล้วทั้ง 25 งาน (แท็บลงนาม/อนุมัติแล้ว)
    await db.execute(
      `INSERT INTO chk_inspectors (inspection_id, order_approve, signer_role, inspector_id, status, approve_date)
         SELECT i.inspection_id, 2, 'approve', (SELECT user_id FROM chk_users WHERE usercode = ?), 1, NOW()
           FROM chk_inspections i JOIN chk_checkupplan p ON p.id = i.plan_id JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
          WHERE v.asset_no LIKE 'PAGER-ก-%'`,
      [E.USERS.S1.usercode],
    );
  });

  test("ทุกหน้า: เริ่มที่ 20 แถว ไปหน้า 2 ลำดับนับต่อ / เลือกทั้งหมดแล้วเห็นครบ ไม่โหลดข้อมูลใหม่", async ({ browser }, testInfo) => {
    test.setTimeout(180_000);
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    let apiCalls = 0;
    page.on("request", (req) => { if (req.url().startsWith(E.API_URL)) apiCalls++; });

    for (const p of PAGES) {
      await test.step(p.name, async () => {
        await p.open(page);
        await expect(sizeSelect(page)).toHaveValue("20");
        await expect(sizeSelect(page).locator("option")).toHaveText(["20", "50", "100", "ทั้งหมด"]);
        await expect(range(page)).toHaveText(/^แสดง 1-20 จาก \d+ รายการ$/);
        const total = Number((await range(page).innerText()).match(/จาก (\d+)/)[1]);
        expect(total, `${p.name} ต้องมีข้อมูลเกิน 1 หน้า`).toBeGreaterThan(20);
        await expect(bodyRows(page)).toHaveCount(20);
        await page.waitForLoadState("networkidle");
        apiCalls = 0;

        await nav(page).getByRole("button", { name: "ถัดไป" }).click();
        await expect(range(page)).toHaveText(`แสดง 21-${Math.min(40, total)} จาก ${total} รายการ`);
        await expect(bodyRows(page)).toHaveCount(Math.min(40, total) - 20);
        if (p.numbered !== undefined) await expect(bodyRows(page).first().locator("td").nth(p.numbered)).toHaveText("21");

        // เปลี่ยนจำนวนแถว = กลับไปหน้า 1
        await sizeSelect(page).selectOption({ label: "ทั้งหมด" });
        await expect(range(page)).toHaveText(`แสดง 1-${total} จาก ${total} รายการ`);
        await expect(bodyRows(page)).toHaveCount(total);
        await expect(nav(page)).toHaveCount(0);
        expect(apiCalls, `${p.name}: เปลี่ยนหน้าหรือจำนวนแถวต้องไม่โหลดข้อมูลใหม่`).toBe(0);
        await sizeSelect(page).selectOption("20");
      });
    }
    await context.close();
  });

  test("เลือก 50 ที่หน้าเดียว ทุกหน้าใช้ 50 ตาม (รวม create-form และแดชบอร์ดรวม)", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await page.goto("report");
    await sizeSelect(page).selectOption("50");
    for (const open of [...PAGES.map((p) => p.open), (p) => p.goto("create-form"), (p) => p.goto("admin")]) {
      await open(page);
      await expect(sizeSelect(page)).toHaveValue("50");
    }
    await context.close();
  });

  test("บันทึกข้อมูล: อยู่หน้า 2 แล้วเปลี่ยนแท็บหรือค้นหา กลับไปหน้า 1", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto("save-data");
    const toPage2 = async () => {
      await nav(page).getByRole("button", { name: "2", exact: true }).click();
      await expect(range(page)).toHaveText(/^แสดง 21-/);
    };
    await toPage2(); // แท็บรอตรวจ
    await page.getByRole("button", { name: "เสร็จสิ้น", exact: true }).click();
    await expect(range(page)).toHaveText(/^แสดง 1-20 /);
    await toPage2();
    await page.getByPlaceholder(/^ค้นหายานพาหนะ/).fill("หน้าก 1"); // 10-19
    await expect(range(page)).toHaveText("แสดง 1-10 จาก 10 รายการ");
    await page.getByPlaceholder(/^ค้นหายานพาหนะ/).fill("ไม่มีคันนี้");
    await expect(sizeSelect(page)).toHaveCount(0); // ไม่มีข้อมูล ไม่ต้องมีแถบแบ่งหน้า
    await context.close();
  });

  test("ลบออกจากแผน: ติ๊กไว้หลายหน้า คันที่ติ๊กไม่หาย บอกจำนวนครบ ลบแล้วไม่ค้างหน้าว่าง", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await PAGES[0].open(page);
    await page.getByPlaceholder(/^ค้นหายานพาหนะ/).fill("หน้าก");
    const tick = (plate) => page.locator("tbody tr", { hasText: plate }).getByRole("checkbox");
    const goTo = (n) => nav(page).getByRole("button", { name: String(n), exact: true }).click();

    await goTo(2);
    await tick("หน้าก 30").check();
    await goTo(3);
    for (let n = 41; n <= 50; n++) await tick(`หน้าก ${n}`).check(); // ทั้งหน้า 3
    await goTo(2);
    await expect(tick("หน้าก 30")).toBeChecked();
    await expect(page.getByText("เลือกแล้ว 11 คัน").filter({ visible: true })).toBeVisible();

    await goTo(3);
    await page.getByRole("button", { name: "ลบยานพาหนะ (11 คัน)" }).click();
    await expect(h.swal(page)).toContainText("11 คัน");
    await h.swal(page).locator(".swal2-confirm").click();
    await expect(h.swal(page)).toContainText("เรียบร้อย");
    await h.swalConfirm(page);
    // เหลือ 39 คัน = 2 หน้า อยู่หน้า 3 ต้องถอยมาหน้า 2
    await expect(range(page)).toHaveText("แสดง 21-39 จาก 39 รายการ");
    await context.close();
  });

  test("เลือกรถเข้าแผน: เลือกทั้งหมดนับทุกหน้า และติ๊กข้ามหน้าไม่หาย", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await PAGES[1].open(page);
    await page.locator("#SearchVehicle").fill("หน้าข");
    await page.locator("thead").getByRole("checkbox").check();
    await expect(page.getByText("เลือกแล้ว 25 คัน").filter({ visible: true })).toBeVisible();
    await nav(page).getByRole("button", { name: "ถัดไป" }).click();
    await bodyRows(page).first().getByRole("checkbox").uncheck();
    await nav(page).getByRole("button", { name: "ก่อนหน้า" }).click();
    await expect(page.getByText("เลือกแล้ว 24 คัน").filter({ visible: true })).toBeVisible();
    await expect(bodyRows(page).first().getByRole("checkbox")).toBeChecked();
    await context.close();
  });
});
