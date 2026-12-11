// "ฝ่าย" กับ "หน่วยงาน" ของรถ (migration 029, backend/services/unitLabel.js)
//
//   ฝ่าย     = ฝ่ายที่รถสังกัด
//   หน่วยงาน = สังกัดจริงชั้นที่ลึกที่สุด: แผนก ถ้าไม่มีใช้กอง ถ้าไม่มีอีกใช้ฝ่าย
//   งานที่ส่งผลแล้วต้องแสดงค่าที่จดไว้ตอนส่งผล ไม่เปลี่ยนตามรถหรือผังองค์กรภายหลัง
//
// รถทดสอบจาก seed ขึ้นตรงกับฝ่ายทุกคัน จึงเพิ่มกอง แผนก และรถของเทสต์นี้ด้วย SQL ในฐาน _e2e
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");
const db = require("./db");
// ใช้ตัวอ่าน Excel ของ backend ตัวเดียวกับที่สร้างไฟล์
const ExcelJS = require(path.join(E.BACKEND_DIR, "node_modules", "exceljs"));

const YEAR = new Date().getFullYear() + 543;
const ORG = "อสน.";
const SECTION = "กทส-น.";
const DEPARTMENT = "หทส-น.";
const CAR = { DEPARTMENT: "ทดสอบ 4001", SECTION: "ทดสอบ 4002", DIRECT: "ทดสอบ 4003" };

const rowOf = (page, plate) => page.locator("tbody tr", { hasText: plate });

// ช่องหน่วยงานในตาราง: บรรทัดบนหน่วยงาน บรรทัดล่างฝ่าย
async function expectCell(row, ...lines) {
  await expect(row).toBeVisible();
  await expect(row.page().getByRole("columnheader", { name: "หน่วยงานเจ้าของ", exact: true })).toBeVisible();
  const cell = row.locator("td", { hasText: lines[0] });
  await expect(cell).toHaveText(new RegExp(`^\\s*${lines.map((x) => x.replace(/\./g, "\\.")).join("\\s*")}\\s*$`));
}

async function downloadPdf(page, row, testInfo, name) {
  // Chrome แบบไม่มีหน้าจอแสดง PDF ไม่ได้ ให้ระบบถอยไปโหลดไฟล์ลงเครื่องแทน (เหมือน 02-main-flow)
  await page.evaluate(() => { window.open = () => null; });
  const downloading = page.waitForEvent("download");
  await row.getByRole("button", { name: "ออกใบรายงานผล (PDF)" }).click();
  const file = testInfo.outputPath(`${name}.pdf`);
  await (await downloading).saveAs(file);
  expect(fs.readFileSync(file).subarray(0, 5).toString()).toBe("%PDF-");
  await expect(h.swal(page)).toContainText("ดาวน์โหลดไฟล์แล้ว");
  await h.swalClick(page, "ตกลง");
}

test.describe.serial("ฝ่ายและหน่วยงานของรถ", () => {
  let inspectionId;

  test.beforeAll(async () => {
    const section = await db.execute(
      "INSERT INTO chk_orgunit (costctr, orgid, parent_unit_id, unit_type, name, abbr) VALUES ('U000210', ?, NULL, 'กอง', 'กองทดสอบภาคเหนือ', ?)",
      [E.OWNER_ORG, SECTION],
    );
    const department = await db.execute(
      "INSERT INTO chk_orgunit (costctr, orgid, parent_unit_id, unit_type, name, abbr) VALUES ('U000211', ?, ?, 'แผนก', 'แผนกทดสอบภาคเหนือ', ?)",
      [E.OWNER_ORG, section.insertId, DEPARTMENT],
    );
    const units = { DEPARTMENT: department.insertId, SECTION: section.insertId, DIRECT: null };
    for (const [key, plate] of Object.entries(CAR)) {
      await db.execute(
        `INSERT INTO chk_vehicles (asset_no, plate_no, plate_province, chassis_no, form_id, orgid, unit_id, first_use_date, status, brand, model, color)
         VALUES (?, ?, 'กรุงเทพมหานคร', ?, 1, ?, ?, ?, 1, 'Toyota', 'UNIT', 'ขาว')`,
        [`UNIT-${key}`, plate, `UNITCHASSIS-${key}`, E.OWNER_ORG, units[key], `${YEAR - 543 - 3}-01-15`],
      );
    }
    // รถใต้กองและรถขึ้นตรงกับฝ่าย: เริ่มตรวจแล้วแต่ยังไม่ส่งผล (ใช้สังกัดปัจจุบัน)
    for (const plate of [CAR.SECTION, CAR.DIRECT]) {
      const plan = await db.execute(
        "INSERT INTO chk_checkupplan (year, orgid, vehicle_id, statusid) SELECT ?, orgid, vehicle_id, 2 FROM chk_vehicles WHERE plate_no = ?",
        [YEAR, plate],
      );
      await db.execute("INSERT INTO chk_inspections (plan_id, inspection_date) VALUES (?, NOW())", [plan.insertId]);
    }
  });

  test("เลือกรถเข้าแผน: หัวข้อและตารางแสดงหน่วยงานเดียวกัน พร้อมฝ่าย", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto("create-form");
    await expect(page.getByRole("columnheader", { name: "ฝ่าย", exact: true })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "หน่วยงาน", exact: true })).toHaveCount(0);

    await page.getByRole("button", { name: "สร้างแบบฟอร์มใบตรวจสภาพยานพาหนะ" }).click();
    await expect(page.getByText("แผนที่สร้างจะแสดงรวมในแถวของฝ่ายต้นสังกัด")).toBeVisible();
    const org = page.getByRole("combobox", { name: /เลือกหน่วยงาน/ });
    await org.click();
    await org.fill(DEPARTMENT);
    await page.getByRole("option", { name: new RegExp(DEPARTMENT.replace(".", "\\.")) }).click();
    await page.getByRole("button", { name: "ยืนยัน", exact: true }).click();

    await expect(page).toHaveURL(/create-form-select/);
    await expect(page.getByRole("heading", { level: 1 }).first()).toContainText(`หน่วยงาน ${DEPARTMENT}`);
    const row = rowOf(page, CAR.DEPARTMENT);
    await expectCell(row, DEPARTMENT, ORG);

    await row.locator('input[type="checkbox"]').check();
    await page.getByRole("button", { name: "สร้างแผนการตรวจ", exact: true }).click();
    await h.swalClick(page, "สร้างแผน");
    await expect(h.swal(page)).toContainText("สร้างแผนเรียบร้อย");
    await h.swalClick(page, "ตกลง");
    await context.close();
  });

  test("บันทึกข้อมูลและให้คะแนน: แผนก กอง และขึ้นตรงกับฝ่าย / ส่งผลแล้วจดตัวย่อไว้", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "A1", testInfo);
    await page.goto("save-data");
    await page.getByRole("button", { name: "ทั้งหมด", exact: true }).click();
    const search = page.getByPlaceholder("ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)");

    // ค้นด้วยหน่วยงานจริงได้ และค้นด้วยฝ่ายได้
    await search.fill(DEPARTMENT);
    await expectCell(rowOf(page, CAR.DEPARTMENT), DEPARTMENT, ORG);
    await expect(rowOf(page, CAR.SECTION)).toHaveCount(0);
    await search.fill(ORG);
    await expectCell(rowOf(page, CAR.SECTION), SECTION, ORG);
    await expectCell(rowOf(page, CAR.DIRECT), ORG); // ฝ่ายกับหน่วยงานเป็นค่าเดียวกัน แสดงครั้งเดียว

    await downloadPdf(page, rowOf(page, CAR.SECTION), testInfo, "กอง");
    await downloadPdf(page, rowOf(page, CAR.DIRECT), testInfo, "ฝ่าย");

    inspectionId = await h.startInspection(page, CAR.DEPARTMENT);
    await expect(page.getByText(`หน่วยงานเจ้าของ: ${DEPARTMENT} (${ORG})`)).toBeVisible();
    await h.fillInspection(page);
    await h.certifyAndSubmit(page);
    const [saved] = await db.query(
      "SELECT unit_abbr_snapshot, org_abbr_snapshot FROM chk_inspections WHERE inspection_id = ?", [inspectionId]);
    expect(saved).toEqual({ unit_abbr_snapshot: DEPARTMENT, org_abbr_snapshot: ORG });

    await h.assignSigner(page, E.USERS.A2.usercode);
    await expect(page.getByText("ระบุผู้ลงนามเรียบร้อย")).toBeVisible();
    await context.close();
  });

  test("ลงนาม: รายการและข้อมูลรถแสดงหน่วยงานกับฝ่าย ตารางผู้ลงนามเป็นฝ่ายของคน", async ({ browser }, testInfo) => {
    const a2 = await h.openAs(browser, "A2", testInfo);
    await a2.page.goto("sign");
    await a2.page.getByPlaceholder(/^ค้นหา/).fill(DEPARTMENT);
    await expectCell(rowOf(a2.page, CAR.DEPARTMENT), DEPARTMENT, ORG);

    await h.openSignDetail(a2.page, inspectionId);
    await expect(a2.page.getByText(`หน่วยงานเจ้าของ: ${DEPARTMENT} (${ORG})`)).toBeVisible();
    await expect(a2.page.getByRole("columnheader", { name: "ฝ่าย", exact: true })).toBeVisible();
    await expect(a2.page.getByRole("columnheader", { name: "หน่วยงาน", exact: true })).toHaveCount(0);
    await h.sign(a2.page);
    await a2.context.close();

    for (const [role, options] of [["S1", {}], ["S2", { final: true, torScore: 15 }]]) {
      const s = await h.openAs(browser, role, testInfo);
      await h.openSignDetail(s.page, inspectionId);
      await h.approve(s.page, options);
      await s.context.close();
    }
  });

  test("รถย้ายฝ่ายและแผนกเปลี่ยนตัวย่อหลังส่งผล: งานเดิมยังแสดงค่าตอนส่งผล", async ({ browser }, testInfo) => {
    await db.execute("UPDATE chk_orgunit SET abbr = 'หใหม่-น.' WHERE abbr = ?", [DEPARTMENT]);
    await db.execute("UPDATE chk_vehicles SET orgid = 'O0003', unit_id = NULL WHERE plate_no = ?", [CAR.DEPARTMENT]);

    const { context, page } = await h.openAs(browser, "S1", testInfo);
    await page.goto("report");
    await page.getByPlaceholder(/^ค้นหาทะเบียน/).fill(CAR.DEPARTMENT);
    const row = rowOf(page, CAR.DEPARTMENT);
    await expectCell(row, DEPARTMENT, ORG);
    await downloadPdf(page, row, testInfo, "แผนก");
    await context.close();
  });

  test("Excel: กองและแผนกเป็นตัวย่อตอนส่งผล รถที่ขึ้นตรงกับฝ่ายแล้วย้ายเข้ากองทีหลังต้องว่าง", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    // แถวของรถในชีตสรุปรายคัน -> [ฝ่าย, กอง, แผนก]
    const excelUnits = async () => {
      const res = await page.request.get(`${E.API_URL}/reports/inspections/excel?year=${YEAR}`);
      expect(res.status()).toBe(200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await res.body());
      const sheet = wb.getWorksheet("สรุปรายคัน");
      const heads = sheet.getRow(1).values;
      const at = (name) => heads.indexOf(name);
      const out = {};
      sheet.eachRow((r, n) => {
        if (n > 1) out[r.getCell(at("หมายเลขทะเบียน")).value] = ["ฝ่าย", "กอง", "แผนก"].map((x) => r.getCell(at(x)).value);
      });
      return out;
    };
    const moveTo = (plate, abbr) => db.execute(
      "UPDATE chk_vehicles SET unit_id = (SELECT unit_id FROM chk_orgunit WHERE abbr = ?) WHERE plate_no = ?", [abbr, plate]);

    // MAIN (02-main-flow) และ RETURN (03) ปิดงานตอนขึ้นตรงกับฝ่าย แล้วย้ายเข้ากองในฝ่ายเดิม
    const direct = E.VEHICLES.MAIN.plate_no;
    const old = E.VEHICLES.RETURN.plate_no;
    await moveTo(direct, SECTION);
    await moveTo(old, SECTION);
    // จำลองงานเก่าก่อนมีการจดกอง/แผนก (migration 029 เติมหน่วยงานจากสังกัดปัจจุบันให้)
    await db.execute(
      `UPDATE chk_inspections i JOIN chk_checkupplan p ON p.id = i.plan_id JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
          SET i.unit_abbr_snapshot = ? WHERE v.plate_no = ?`, [SECTION, old]);

    const units = await excelUnits();
    expect(units[direct]).toEqual([ORG, null, null]);
    expect(units[old]).toEqual([ORG, SECTION, null]);
    // ย้ายฝ่ายและแผนกเปลี่ยนตัวย่อไปแล้วในข้อก่อน แต่ยังแสดงตัวย่อกองและแผนกตอนส่งผล
    expect(units[CAR.DEPARTMENT]).toEqual([ORG, SECTION, DEPARTMENT]);

    // กองเปลี่ยนตัวย่อทีหลัง งานเดิมก็ไม่เปลี่ยนตาม
    await db.execute("UPDATE chk_orgunit SET abbr = 'กใหม่-น.' WHERE abbr = ?", [SECTION]);
    expect((await excelUnits())[CAR.DEPARTMENT]).toEqual([ORG, SECTION, DEPARTMENT]);
    await context.close();
  });
});
