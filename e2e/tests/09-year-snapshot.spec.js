// แดชบอร์ดปีที่ผ่านไปแล้ว: ปีใครปีมัน ตัวเลขไม่ขยับตามข้อมูลรถวันนี้ (migration 028)
//
// ปีที่ผ่านไปแล้วสร้างผ่านหน้าเว็บไม่ได้ จึงเตรียมด้วย SQL ตรงในฐาน _e2e
//   PAST  = ปีที่แล้ว มีรายชื่อรถที่จดไว้ (เหมือนตอน backend ทำงานในปีนั้น)
//   PAST2 = 2 ปีก่อน ไม่มีรายชื่อที่จดไว้ (ปีก่อนมีระบบจด) มีแค่แผน 1 คัน
// แล้วเปลี่ยนข้อมูลรถแบบที่เกิดขึ้นจริงในปีถัดไป: ย้ายหน่วยงาน จำหน่าย ซื้อรถใหม่ ปิดงานค้าง
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");
const db = require("./db");

const CUR = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric" }).format(new Date())) + 543;
const PAST = CUR - 1;
const PAST2 = CUR - 2;
const OTHER_ORG = "O0003";
const FIRST_USE = `${PAST - 543 - 5}-06-15`; // ณ 31 ธ.ค. ของปี PAST = 5 ปี 6 เดือน

const P = { MOVE: "ทดสอบ 3001", SELL: "ทดสอบ 3002", NOPLAN: "ทดสอบ 3003", LATE: "ทดสอบ 3004", NEW: "ทดสอบ 3005" };

async function api(page, path) {
  const res = await page.request.get(`${E.API_URL}${path}`);
  expect(res.ok(), `${path} ต้องตอบสำเร็จ`).toBeTruthy();
  return res.json();
}

const idOf = async (plate) => (await db.query("SELECT vehicle_id FROM chk_vehicles WHERE plate_no = ?", [plate]))[0].vehicle_id;

async function addVehicle(plate, n) {
  await db.execute(
    `INSERT INTO chk_vehicles (asset_no, plate_no, plate_province, chassis_no, form_id, orgid, first_use_date, status, brand, model)
     VALUES (?, ?, 'กรุงเทพมหานคร', ?, 1, ?, ?, 1, 'Toyota', 'SNAP')`,
    [`SNAP-${n}`, plate, `SNAPCHASSIS${n}`, E.OWNER_ORG, FIRST_USE],
  );
}

const plates = (org) => org.vehicles.map((v) => v.plate_no).filter((p) => p.startsWith("ทดสอบ 300")).sort();

test.describe.serial("แดชบอร์ดปีที่ผ่านไปแล้วคงที่", () => {
  test("backend จดรายชื่อรถของปีปัจจุบันให้เองตอนเปิด", async () => {
    const rows = await db.query(
      `SELECT COUNT(*) AS n FROM chk_vehicle_year s JOIN chk_vehicles v ON v.vehicle_id = s.vehicle_id
        WHERE s.year = ? AND v.plate_no = ?`,
      [CUR, E.VEHICLES.MAIN.plate_no],
    );
    expect(Number(rows[0].n), `ปี ${CUR} ต้องมีรถทดสอบอยู่ในรายชื่อที่จดไว้`).toBe(1);
    const [{ n }] = await db.query("SELECT COUNT(*) AS n FROM chk_vehicle_year WHERE year IN (?, ?)", [PAST, PAST2]);
    expect(Number(n), "ห้ามเขียนรายชื่อของปีอื่นนอกจากปีปัจจุบัน").toBe(0);
  });

  test("ย้ายหน่วยงาน จำหน่าย ซื้อรถใหม่ในปีถัดไป: ตัวเลขปีที่แล้วไม่ขยับ / ปิดงานค้างได้ตามจริง", async ({ browser }, testInfo) => {
    // ── เตรียมปี PAST: รถ 4 คัน + รายชื่อที่จดไว้ + แผนที่ยังค้าง 1 คัน ──
    for (const [i, plate] of [P.MOVE, P.SELL, P.NOPLAN, P.LATE].entries()) await addVehicle(plate, i + 1);
    await db.execute(
      `INSERT INTO chk_vehicle_year (year, vehicle_id, orgid, unit_id, vehicle_status)
       SELECT ?, vehicle_id, orgid, unit_id, status FROM chk_vehicles WHERE status = 1`,
      [PAST],
    );
    await db.execute("INSERT INTO chk_checkupplan (year, orgid, vehicle_id, statusid) VALUES (?, ?, ?, 2)", [
      PAST, E.OWNER_ORG, await idOf(P.LATE),
    ]);

    const { context, page } = await h.openAs(browser, "S1", testInfo);
    const before = {
      overview: await api(page, `/dashboard/overview?year=${PAST}`),
      org: await api(page, `/dashboard/org/${E.OWNER_ORG}?year=${PAST}`),
    };
    expect(before.overview.snapshot).toMatchObject({ frozen: true, has_snapshot: true });
    expect(plates(before.org)).toEqual([P.MOVE, P.SELL, P.NOPLAN, P.LATE].sort());
    const moved = before.org.vehicles.find((v) => v.plate_no === P.MOVE);
    expect(moved.age, "อายุรถคิดถึง 31 ธ.ค. ของปีนั้น").toEqual({ years: 5, months: 6 });
    expect(before.org.vehicles.find((v) => v.plate_no === P.LATE).statusid).toBe(2);

    // ── ปีถัดไป: ข้อมูลรถเปลี่ยน ──
    await db.execute("UPDATE chk_vehicles SET orgid = ? WHERE plate_no = ?", [OTHER_ORG, P.MOVE]);
    await db.execute("UPDATE chk_vehicles SET status = 2 WHERE plate_no = ?", [P.SELL]);
    await addVehicle(P.NEW, 5);
    await db.execute("UPDATE chk_checkupplan SET statusid = 6 WHERE year = ? AND vehicle_id = ?", [PAST, await idOf(P.LATE)]);

    const after = {
      overview: await api(page, `/dashboard/overview?year=${PAST}`),
      org: await api(page, `/dashboard/org/${E.OWNER_ORG}?year=${PAST}`),
      other: await api(page, `/dashboard/org/${OTHER_ORG}?year=${PAST}`),
      otherNow: await api(page, `/dashboard/org/${OTHER_ORG}?year=${CUR}`),
    };

    // จำนวนรถและรายชื่อของปีที่แล้วเท่าเดิม (รถใหม่ไม่โผล่ รถที่ย้าย/จำหน่ายยังอยู่ที่เดิม)
    expect(after.overview.total).toBe(before.overview.total);
    expect(after.org.total).toBe(before.org.total);
    expect(plates(after.org)).toEqual(plates(before.org));
    expect(after.org.vehicles.find((v) => v.plate_no === P.MOVE).age).toEqual({ years: 5, months: 6 });
    expect(after.overview.counts[0], "ยังไม่มีแผน ต้องลดลง 0 เพิ่มขึ้น 0").toBe(before.overview.counts[0]);
    expect(plates(after.other), "รถที่ย้ายไปหน่วยงานอื่นภายหลัง ต้องไม่ไปโผล่ในหน่วยงานใหม่ของปีที่แล้ว").toEqual([]);

    // ทางเลือก ก.: งานของปีที่แล้วที่ปิดช้า เปลี่ยนเป็นเสร็จสิ้นตามจริง
    expect(after.org.counts[2]).toBe(before.org.counts[2] - 1);
    expect(after.org.counts[6]).toBe(before.org.counts[6] + 1);

    // ปีปัจจุบันยังเป็นข้อมูลสด: รถที่ย้ายไปอยู่หน่วยงานใหม่แล้ว
    expect(plates(after.otherNow)).toContain(P.MOVE);
    expect(after.otherNow.snapshot.frozen).toBe(false);
    await context.close();
  });

  test("ปีที่ไม่มีรายชื่อที่จดไว้: นับเฉพาะรถที่มีแผน ไม่มีกลุ่มยังไม่มีแผน", async ({ browser }, testInfo) => {
    await db.execute("INSERT INTO chk_checkupplan (year, orgid, vehicle_id, statusid) VALUES (?, ?, ?, 1)", [
      PAST2, E.OWNER_ORG, await idOf(P.NOPLAN),
    ]);
    const { context, page } = await h.openAs(browser, "S1", testInfo);
    const data = await api(page, `/dashboard/overview?year=${PAST2}`);
    expect(data.snapshot).toMatchObject({ frozen: true, has_snapshot: false });
    expect(data.total).toBe(1);
    expect(data.counts[0]).toBe(0);
    await context.close();
  });

  test("หน้าเว็บ: ปีที่ผ่านไปแล้วมีป้ายบอก ปีปัจจุบันไม่มี (PC และมือถือ)", async ({ browser }, testInfo) => {
    const { context, page } = await h.openAs(browser, "S1", testInfo);

    await page.goto(`dashboard/org/${E.OWNER_ORG}?year=${PAST}`);
    await expect(page.getByTestId("snapshot-note")).toHaveText(`ข้อมูลยานพาหนะ ณ สิ้นปี ${PAST}`);
    await page.goto(`admin?year=${PAST2}`);
    await expect(page.getByTestId("snapshot-note")).toContainText("แสดงเฉพาะยานพาหนะที่มีแผน");
    await page.goto(`admin?year=${CUR}`);
    await expect(page.getByRole("heading", { name: "ทั้ง กฟผ." })).toBeVisible();
    await expect(page.getByTestId("snapshot-note")).toHaveCount(0);
    await context.close();

    // จอมือถือ: ป้ายต้องไม่ทำให้หน้าล้นจอ
    const mobile = await browser.newContext({
      baseURL: E.WEB_URL,
      storageState: E.authFile("S1"),
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: "th-TH",
      timezoneId: "Asia/Bangkok",
    });
    const m = await mobile.newPage();
    for (const path of [`dashboard/org/${E.OWNER_ORG}?year=${PAST}`, `admin?year=${PAST}`]) {
      await m.goto(path);
      await expect(m.getByTestId("snapshot-note")).toBeVisible();
      const { scroll, width } = await m.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        width: window.innerWidth,
      }));
      expect(scroll, `${path}: กว้าง ${scroll}px เกินจอ ${width}px`).toBeLessThanOrEqual(width + 1);
    }
    await mobile.close();
  });
});
