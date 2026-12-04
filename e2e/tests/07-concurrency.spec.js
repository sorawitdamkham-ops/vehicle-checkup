// หลายคนใช้งานพร้อมกัน (วันทดลองใช้มีผู้ทดสอบ 5-6 คนพร้อมกัน)
//
// เทสต์กลุ่มนี้ตรวจ 2 ชั้น
//   1. ข้อมูลในฐานต้องถูกต้อง (ห้ามมีรอบตรวจซ้ำ อนุมัติซ้ำ รูปสลับงาน) ← ถ้าผิดคือไม่ผ่าน
//   2. แต่ละคนเห็นอะไรบนจอ ← บันทึกไว้ในรายงาน (annotation) ให้อ่านประกอบ ไม่ตัดสินผ่าน/ไม่ผ่าน
//      เพราะคนที่กดช้ากว่าเสี้ยววินาทีอาจได้ข้อความแจ้งเตือน ซึ่งยอมรับได้ถ้าข้อมูลไม่เสีย
//
// การกด "พร้อมกัน" ทำโดยเปิดหน้าต่างยืนยันค้างไว้ทุกคนก่อน แล้วสั่งกดยืนยันด้วย Promise.all
const { test, expect } = require("@playwright/test");
const E = require("../e2e.config");
const h = require("./helpers");
const db = require("./db");

const note = (testInfo, description) => testInfo.annotations.push({ type: "ผลบนจอ", description });

test.describe.serial("หลายคนใช้งานพร้อมกัน", () => {
  test("5 คนเข้าสู่ระบบพร้อมกัน: ทุกคนเข้าได้ และได้ session ของตัวเอง ไม่สลับคน", async ({ browser }, testInfo) => {
    const roles = ["S1", "S2", "A1", "A2", "A3"];
    const people = await Promise.all(roles.map(() => h.openAs(browser, null, testInfo)));

    await Promise.all(people.map(({ page }, i) => h.login(page, E.USERS[roles[i]].usercode)));

    for (const [i, { page }] of people.entries()) {
      await expect(page, `${roles[i]} ต้องเข้าหน้าหลักได้`).toHaveURL(/\/admin/);
      // ถามหลังบ้านว่า session นี้เป็นของใคร ต้องตรงกับคนที่เข้าสู่ระบบ
      const res = await page.request.get(`${E.API_URL}/auth/check`);
      expect(res.ok()).toBeTruthy();
      const me = await res.json();
      expect(me.usercode, `session ของ ${roles[i]}`).toBe(E.USERS[roles[i]].usercode);
      await expect(page.getByRole("button", { name: `โปรไฟล์ ${me.name}` })).toBeVisible();
    }
    await Promise.all(people.map(({ context }) => context.close()));
  });

  test("A1 กับ A2 กดเริ่มตรวจรถคันเดียวกันพร้อมกัน: ได้รอบตรวจเดียว รายการตรวจไม่ซ้ำ", async ({ browser }, testInfo) => {
    const PLATE = E.VEHICLES.C_START.plate_no;
    const a1 = await h.openAs(browser, "A1", testInfo);
    await h.createPlan(a1.page, PLATE);
    const a2 = await h.openAs(browser, "A2", testInfo);
    const people = [
      { who: "A1", ...a1 },
      { who: "A2", ...a2 },
    ];

    // ทั้งสองคนเปิดหน้าต่าง "ต้องการสร้างแบบฟอร์ม...?" ค้างไว้
    for (const { page } of people) {
      await page.goto("save-data");
      await page.getByPlaceholder("ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)").fill(PLATE);
      await page.locator("tbody tr", { hasText: PLATE }).getByRole("button", { name: "เริ่มตรวจ" }).click();
      await expect(h.swal(page)).toContainText("ต้องการสร้างแบบฟอร์ม");
    }

    // กดตกลงพร้อมกัน
    await Promise.all(people.map(({ page }) => h.swalClick(page, "ตกลง")));

    for (const { who, page } of people) {
      await expect(h.swal(page)).toContainText(/ดำเนินการสร้างแบบฟอร์ม|เกิดข้อผิดพลาด/, { timeout: 30_000 });
      const text = (await h.swal(page).innerText()).replace(/\s+/g, " ").trim();
      note(testInfo, `${who}: ${text}`);
    }

    // ── ข้อมูลในฐาน ──
    const plan = await db.planOf(PLATE);
    const inspections = await db.query("SELECT inspection_id FROM chk_inspections WHERE plan_id = ?", [plan.plan_id]);
    expect(inspections, "แผนเดียวต้องมีรอบตรวจเดียว").toHaveLength(1);
    const inspectionId = inspections[0].inspection_id;

    const [[items], [details], [subitems], [subdetails]] = await Promise.all([
      db.query("SELECT COUNT(*) n FROM chk_inspectionitems WHERE form_id = ? AND status = 1", [plan.form_id]),
      db.query("SELECT COUNT(*) n FROM chk_inspectiondetails WHERE inspection_id = ?", [inspectionId]),
      db.query(
        `SELECT COUNT(*) n FROM chk_inspectionsubitems s JOIN chk_inspectionitems i ON i.item_id = s.item_id
          WHERE i.form_id = ? AND i.status = 1`,
        [plan.form_id],
      ),
      db.query(
        `SELECT COUNT(*) n FROM chk_inspecsubdetails sd JOIN chk_inspectiondetails d ON d.detail_id = sd.detail_id
          WHERE d.inspection_id = ?`,
        [inspectionId],
      ),
    ]);
    expect(Number(details.n), "หมวดตรวจต้องครบและไม่ซ้ำ").toBe(Number(items.n));
    expect(Number(subdetails.n), "ข้อตรวจย่อยต้องครบและไม่ซ้ำ").toBe(Number(subitems.n));
    expect(plan.statusid, "สถานะแผนต้องเป็นกำลังตรวจ").toBe(2);

    // ทั้งสองคน (ฝ่ายเดียวกับรถ) ต้องเข้าไปทำต่อได้จากแท็บกำลังตรวจ ไม่ว่าใครกดทัน
    for (const { who, page, context } of people) {
      await page.goto("save-data");
      await page.getByRole("button", { name: "กำลังตรวจ", exact: true }).click();
      await page.getByPlaceholder("ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)").fill(PLATE);
      const row = page.locator("tbody tr", { hasText: PLATE });
      await expect(row.getByRole("button", { name: "บันทึกผลการตรวจสภาพ" }), `${who} ต้องทำต่อได้`).toBeEnabled();
      await context.close();
    }
  });

  test("S1 กับ S2 กดอนุมัติงานเดียวกันพร้อมกัน: บันทึกการอนุมัติแค่ 1 คน แล้วปิดงานต่อได้ปกติ", async ({ browser }, testInfo) => {
    const PLATE = E.VEHICLES.C_APPROVE.plate_no;

    // เตรียมงานให้ถึงขั้นรออนุมัติ
    const a1 = await h.openAs(browser, "A1", testInfo);
    await h.createPlan(a1.page, PLATE);
    const inspectionId = await h.startInspection(a1.page, PLATE);
    await h.fillInspection(a1.page);
    await h.certifyAndSubmit(a1.page);
    await h.assignSigner(a1.page, E.USERS.A2.usercode);
    await expect(a1.page.getByText("ระบุผู้ลงนามเรียบร้อย")).toBeVisible();
    await a1.context.close();
    const a2 = await h.openAs(browser, "A2", testInfo);
    await h.openSignDetail(a2.page, inspectionId);
    await h.sign(a2.page);
    await a2.context.close();

    // S1 และ S2 เปิดหน้าต่าง "ยืนยันการอนุมัติ?" ค้างไว้ แล้วกดยืนยันพร้อมกัน
    const people = [];
    for (const who of ["S1", "S2"]) {
      const p = await h.openAs(browser, who, testInfo);
      await h.openSignDetail(p.page, inspectionId);
      await p.page.getByRole("button", { name: "อนุมัติ", exact: true }).click();
      await expect(h.swal(p.page)).toContainText("ยืนยันการอนุมัติ");
      people.push({ who, ...p });
    }
    await Promise.all(people.map(({ page }) => h.swalClick(page, "ยืนยันอนุมัติ")));

    for (const { who, page } of people) {
      await expect(h.swal(page)).toContainText(/อนุมัติเรียบร้อย|อนุมัติไม่สำเร็จ/, { timeout: 30_000 });
      const text = (await h.swal(page).innerText()).replace(/\s+/g, " ").trim();
      note(testInfo, `${who}: ${text}`);
      await h.swalClick(page, "ตกลง");
    }

    // ── ข้อมูลในฐาน: อนุมัติได้คนเดียว สถานะ "อนุมัติแล้ว 1 คน" ──
    const approvals = await db.query(
      "SELECT inspector_id, order_approve FROM chk_inspectors WHERE inspection_id = ? AND signer_role = 'approve'",
      [inspectionId],
    );
    expect(approvals, "ต้องมีการอนุมัติ 1 รายการ").toHaveLength(1);
    const plan = await db.planOf(PLATE);
    expect(plan.statusid, "สถานะต้องเป็นอนุมัติแล้ว 1 คน").toBe(5);

    // คนที่ยังไม่ได้อนุมัติ กดอนุมัติปิดงานต่อได้ตามปกติ (ต้องกรอกคะแนน ตรอ. เพราะรถยังไม่ถึงเกณฑ์)
    const users = await db.query("SELECT user_id, usercode FROM chk_users WHERE usercode IN (?, ?)", [
      E.USERS.S1.usercode,
      E.USERS.S2.usercode,
    ]);
    const approvedCode = users.find((u) => u.user_id === approvals[0].inspector_id).usercode;
    const other = people.find(({ who }) => E.USERS[who].usercode !== approvedCode);
    await other.page.reload();
    await h.approve(other.page, { final: true, torScore: 18 });
    await expect(other.page.getByText("อนุมัติครบ ปิดงานแล้ว")).toBeVisible();

    const after = await db.query(
      "SELECT COUNT(*) n FROM chk_inspectors WHERE inspection_id = ? AND signer_role = 'approve'",
      [inspectionId],
    );
    expect(Number(after[0].n)).toBe(2);
    expect((await db.planOf(PLATE)).statusid, "ปิดงานแล้ว").toBe(6);
    await Promise.all(people.map(({ context }) => context.close()));
  });

  test("A1 กับ A2 แนบรูปคนละงานพร้อมกัน: รูปเข้าถูกงาน ไม่สลับกัน", async ({ browser }, testInfo) => {
    const jobs = [
      { who: "A1", plate: E.VEHICLES.C_PHOTO_A.plate_no },
      { who: "A2", plate: E.VEHICLES.C_PHOTO_B.plate_no },
    ];

    // สร้างแผนทั้ง 2 คันก่อน แล้วแต่ละคนเริ่มตรวจรถของตัวเอง
    const planner = await h.openAs(browser, "A1", testInfo);
    for (const { plate } of jobs) await h.createPlan(planner.page, plate);
    await planner.context.close();

    for (const job of jobs) {
      Object.assign(job, await h.openAs(browser, job.who, testInfo));
      job.inspectionId = await h.startInspection(job.page, job.plate);
    }

    // แนบรูปพร้อมกัน (แต่ละคนแนบ 6 ช่องของงานตัวเอง)
    await Promise.all(jobs.map(({ page }) => h.uploadPhotos(page)));

    for (const { who, inspectionId, context } of jobs) {
      const files = await db.query(
        "SELECT file_index, file_path FROM chk_inspectionfiles WHERE inspection_id = ? AND file_kind = 'condition' ORDER BY file_index",
        [inspectionId],
      );
      // รถทดสอบทั้งสองคันเป็นรถยนต์ (แบบ 1 และ 2) จึงมี 8 ช่อง
      expect(files.map((f) => f.file_index), `${who}: ต้องมีรูปครบช่อง 1-8`).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      for (const f of files) {
        // ชื่อไฟล์ขึ้นต้นด้วยเลขรอบตรวจที่อัปโหลด ต้องตรงกับงานของตัวเอง
        expect(f.file_path, `${who}: รูปต้องเป็นของงานตัวเอง`).toContain(`insp${inspectionId}-`);
      }
      await context.close();
    }
  });
});
