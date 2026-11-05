const test = require("node:test");
const assert = require("node:assert/strict");
const { scoreInspection, sanitizeAnswers, monthsBetween, parseYmd, divRoundHalfUp } = require("../services/scoring");
const { BANDS, CATEGORIES, CHECKLISTS } = require("../database/seed/templates");

// สร้าง template ในหน่วยความจำจากข้อมูล seed (id เรียงเหมือนที่ seed ลงฐาน: ข้อย่อยหมวด 3 = 1-4, หมวด 4 = 5-9, ...)
function buildTemplate(kind, torMonths) {
    const bands = [];
    for (const type of ["AGE", "MILEAGE"])
        for (const [over, upTo, score] of BANDS[kind][type])
            bands.push({ band_type: type, over_value: over, up_to_value: upTo, score });
    let subId = 1;
    const items = CATEGORIES.map((c, idx) => {
        const names = CHECKLISTS[kind][c.sort];
        const subitems = names
            ? [
                ...names.map((n, i) => ({ subitem_id: subId++, subitem_name: n, is_other: 0, sort_order: i + 1 })),
                { subitem_id: subId++, subitem_name: "อื่นๆ", is_other: 1, sort_order: names.length + 1 },
            ]
            : [];
        return { item_id: idx + 1, item_name: c.name, item_type: c.type, total_score: c.total, sort_order: c.sort, subitems };
    });
    return { form: { id: 1, tor_min_age_months: torMonths, unfit_threshold: 45 }, bands, items };
}
const car = buildTemplate("car", 84);
const moto = buildTemplate("moto", 60);

const input = (over = {}) => ({
    inspectionDate: "2026-10-01", firstUseDate: null, ageManual: null, mileage: null,
    torResult: null, torManualScore: null, answers: {}, ...over,
});
const sec = (r, type) => r.sections.find((s) => s.item_type === type);
const byItem = (r, id) => r.sections.find((s) => s.item_id === id);
const ans = (pairs) => Object.fromEntries(pairs.map(([id, r, remark]) => [id, { result: r, remark: remark || "" }]));
function allFixed(template, value) {
    const a = {};
    for (const it of template.items)
        for (const s of it.subitems) if (!s.is_other) a[s.subitem_id] = { result: value, remark: value === 0 ? "ชำรุด" : "" };
    return a;
}

test("นับเดือนเต็มและปัดเศษแบบจำนวนเต็ม", () => {
    assert.equal(monthsBetween(parseYmd("2019-03-15"), parseYmd("2026-08-12")), 88);
    assert.equal(monthsBetween(parseYmd("2019-03-15"), parseYmd("2026-03-15")), 84);
    assert.equal(monthsBetween(parseYmd("2019-03-15"), parseYmd("2026-03-14")), 83);
    assert.equal(divRoundHalfUp(2000, 3), 667); // 6.666.. -> 6.67
    assert.equal(divRoundHalfUp(1000, 3), 333); // 3.333.. -> 3.33
    assert.equal(divRoundHalfUp(1, 2), 1);      // ครึ่งพอดีปัดขึ้น
});

test("ช่วงอายุตรงขอบ (รถยนต์และจักรยานยนต์)", () => {
    const age = (t, y, m) => sec(scoreInspection(t, input({ ageManual: { years: y, months: m } })), "AGE_MILE").score;
    assert.deepEqual([age(car, 4, 0), age(car, 4, 1), age(car, 6, 0), age(car, 6, 1), age(car, 12, 0), age(car, 12, 1)],
        [40, 30, 30, 20, 10, 4]);
    assert.deepEqual([age(moto, 8, 0), age(moto, 8, 1), age(moto, 14, 0), age(moto, 14, 1)], [30, 20, 10, 4]);
});

test("ช่วงระยะทางตรงขอบ: ต่ำกว่า 50,000 ได้ 40 และ 50,000 พอดีได้ 30", () => {
    const mile = (t, m) => sec(scoreInspection(t, input({ mileage: m })), "AGE_MILE").score;
    assert.deepEqual([49999, 50000, 100000, 100001, 200000, 200001].map((m) => mile(car, m)), [40, 30, 30, 20, 10, 4]);
    assert.deepEqual([19999, 20000, 25000, 25001, 35000, 35001].map((m) => mile(moto, m)), [40, 30, 30, 20, 10, 4]);
});

test("ใช้ค่าที่น้อยกว่าระหว่างอายุกับระยะทาง", () => {
    const r = scoreInspection(car, input({ ageManual: { years: 5, months: 0 }, mileage: 120000 }));
    assert.equal(r.age.score, 30);
    assert.equal(r.mileage.score, 20);
    assert.equal(sec(r, "AGE_MILE").score, 20);
});

// ด่านบังคับเลขไมล์อยู่ที่ save() ส่วนตัวคำนวณต้องคิดคะแนนต่อได้
// เพราะการลงนามและรายงานคำนวณงานเดิมที่ส่งไปแล้วโดยไม่มีเลขไมล์ด้วยตัวนี้
test("เลขไมล์ว่างยังคิดคะแนนจากอายุได้ เพื่อให้งานเดิมปิดงานได้", () => {
    const r = scoreInspection(car, input({ ageManual: { years: 5, months: 0 } }));
    assert.equal(r.mileage.value, null);
    assert.equal(sec(r, "AGE_MILE").score, 30);
});

test("เกณฑ์ ตรอ.: รถยนต์เกิน 7 ปี จักรยานยนต์เกิน 5 ปี", () => {
    const req = (t, y, m) => scoreInspection(t, input({ ageManual: { years: y, months: m } })).tor.required;
    assert.deepEqual([req(car, 7, 0), req(car, 7, 1), req(moto, 5, 0), req(moto, 5, 1)], [false, true, false, true]);
    assert.equal(scoreInspection(car, input()).tor.required, null); // ไม่ทราบอายุ
    assert.equal(sec(scoreInspection(car, input()), "TOR").pending_reason, "AGE_UNKNOWN");
});

test("คะแนนหมวดตรวจหน้างาน: เต็ม 10 / 0 / ตามสัดส่วนปัดปกติ", () => {
    assert.equal(byItem(scoreInspection(car, input({ answers: allFixed(car, 1) })), 3).score, 10);
    assert.equal(byItem(scoreInspection(car, input({ answers: allFixed(car, 0) })), 3).score, 0);
    const a = allFixed(car, 1);
    a[3] = { result: 0, remark: "สีลอก" }; // 2 ใน 3 ข้อ
    assert.equal(byItem(scoreInspection(car, input({ answers: a })), 3).score, 6.67);
});

test("ข้อ 'อื่นๆ' นับเฉพาะเมื่อตอบ", () => {
    const a = allFixed(car, 1);
    assert.equal(byItem(scoreInspection(car, input({ answers: a })), 3).score, 10); // ไม่ตอบ ไม่นับ
    a[4] = { result: 0, remark: "พบรอย" }; // ข้ออื่นๆ ของหมวด 3 (subitem_id = 4)
    assert.equal(byItem(scoreInspection(car, input({ answers: a })), 3).score, 7.5); // 3/4
});

test("ตอบไม่ครบ = ยังไม่มีคะแนน, ไม่ปกติต้องมีหมายเหตุ", () => {
    const r = scoreInspection(car, input({ answers: ans([[1, 1], [2, 1]]) }));
    assert.equal(byItem(r, 3).score, null);
    assert.equal(r.complete, false);
    const a = allFixed(car, 1);
    a[1] = { result: 0, remark: "" };
    const r2 = scoreInspection(car, input({ answers: a }));
    assert.ok(r2.issues.some((i) => i.code === "REMARK_REQUIRED"));
    assert.equal(r2.complete, false);
});

test("TOR: คะแนนที่ กพน.-ท. ให้ ต้องอยู่ใน 0-20", () => {
    const base = { ageManual: { years: 3, months: 0 } };
    assert.equal(sec(scoreInspection(car, input({ ...base, torManualScore: 12 })), "TOR").score, 12);
    const bad = scoreInspection(car, input({ ...base, torManualScore: 21 }));
    assert.ok(bad.issues.some((i) => i.code === "TOR_MANUAL_INVALID"));
});

test("กรณีตัวอย่าง 1: มีวันเริ่มใช้งาน ผ่าน ตรอ. = 75.50", () => {
    const r = scoreInspection(car, input({
        inspectionDate: "2026-08-12", firstUseDate: "2019-03-15", mileage: 96500, torResult: 1,
        answers: ans([[1, 1], [2, 1], [3, 1], [5, 1], [6, 1], [7, 1], [8, 0, "ยางสึก"], [10, 1], [11, 1], [12, 1], [13, 1],
        [14, 1], [15, 0, "แอร์ไม่เย็น"], [16, 1], [17, 1], [18, 1]]),
    }));
    assert.equal(r.age.total_months, 88);
    assert.equal(r.total, 75.5);
    assert.equal(r.complete, true);
    assert.equal(r.is_unfit, false);
});

test("กรณีตัวอย่าง 3: ไม่ทราบวันเริ่มใช้งาน กรอกอายุเอง + กพน.-ท. ให้ 12 = 65.50", () => {
    const r = scoreInspection(car, input({
        ageManual: { years: 5, months: 6 }, mileage: 120000, torManualScore: 12,
        answers: ans([[1, 1], [2, 1], [3, 1], [4, 0, "รอยครูด"], [5, 1], [6, 1], [7, 1], [8, 1], [10, 1], [11, 1], [12, 1],
        [14, 1], [15, 1], [16, 0, "ใบปัดฉีก"], [17, 1], [18, 0, "ป้ายซีด"]]),
    }));
    assert.equal(r.age.source, "manual");
    assert.equal(r.total, 65.5);
    assert.equal(r.complete, true);
});

test("กรณีตัวอย่าง 4: ไม่ผ่าน ตรอ. คะแนนต่ำ = 13.50 ไม่ควรใช้ต่อ", () => {
    const r = scoreInspection(car, input({
        inspectionDate: "2026-09-10", firstUseDate: "2012-05-20", mileage: 215000, torResult: 0,
        answers: ans([[1, 0, "a"], [2, 0, "a"], [3, 0, "a"], [5, 0, "a"], [6, 1], [7, 0, "a"], [8, 1],
        [10, 0, "a"], [11, 1], [12, 0, "a"], [13, 0, "a"], [14, 1], [15, 0, "a"], [16, 0, "a"], [17, 0, "a"], [18, 0, "a"]]),
    }));
    assert.equal(r.total, 13.5);
    assert.equal(r.is_unfit, true);
    assert.equal(r.verdict, "unfit");
});
// ───────── ข้อย่อย "อื่นๆ" ติ๊กได้แค่ "ไม่ปกติ" ─────────
// รายการ id ข้อ "อื่นๆ" ของทุกหมวดในแบบตรวจรถยนต์
const otherIds = car.items.flatMap((i) => i.subitems.filter((s) => s.is_other).map((s) => s.subitem_id));

test("sanitizeAnswers: ติ๊ก อื่นๆ = ปกติ ถูกล้างเป็นไม่ตอบ", () => {
    const given = ans(otherIds.map((id) => [id, 1]));
    const clean = sanitizeAnswers(car, given);
    for (const id of otherIds) assert.deepEqual(clean[id], { result: null, remark: "" });
});

test("sanitizeAnswers: ติ๊ก อื่นๆ = ไม่ปกติ ยังอยู่ครบ", () => {
    const given = ans(otherIds.map((id) => [id, 0, "พบรอยรั่ว"]));
    const clean = sanitizeAnswers(car, given);
    for (const id of otherIds) assert.deepEqual(clean[id], { result: 0, remark: "พบรอยรั่ว" });
});

test("sanitizeAnswers: ไม่แตะคำตอบข้อปกติ และรับค่าว่างได้", () => {
    const given = allFixed(car, 1);
    assert.deepEqual(sanitizeAnswers(car, given), given);
    assert.deepEqual(sanitizeAnswers(car, undefined), {});
    assert.deepEqual(sanitizeAnswers(car, null), {});
});

// หมวด CHECKLIST หมวดแรก ใช้เป็นตัวอย่างในการตรวจคะแนน (ดึง id จาก template ไม่ฮาร์ดโค้ด)
const demo = car.items.find((i) => i.item_type === "CHECKLIST");
const demoFixed = demo.subitems.filter((s) => !s.is_other).map((s) => s.subitem_id);
const demoOther = demo.subitems.find((s) => s.is_other).subitem_id;
const demoPayload = { ageManual: { years: 5, months: 6 }, mileage: 120000, torManualScore: 12 };
// คะแนนหมวด = คะแนนเต็ม x (ข้อปกติ / ข้อที่นับ)
const expect = (normal, counted) => divRoundHalfUp(demo.total_score * 100 * normal, counted) / 100;

test("ติ๊ก อื่นๆ = ปกติ ปั่นคะแนนไม่ได้แล้ว", () => {
    const n = demoFixed.length;
    // ข้อหน้างานปกติหมด ยกเว้นข้อแรกของหมวดตัวอย่างที่ตอบไม่ปกติ
    const base = { ...allFixed(car, 1), [demoFixed[0]]: { result: 0, remark: "รอยครูด" } };

    const honest = scoreInspection(car, input({ ...demoPayload, answers: base }));
    assert.equal(byItem(honest, demo.item_id).score, expect(n - 1, n));

    // ถ้าไม่กรอง การติ๊ก อื่นๆ = ปกติ จะทำให้ตัวหารโตพร้อมตัวตั้ง สัดส่วนดีขึ้นฟรีๆ
    const cheat = { ...base, ...ans(otherIds.map((id) => [id, 1])) };
    const unguarded = scoreInspection(car, input({ ...demoPayload, answers: cheat }));
    assert.equal(byItem(unguarded, demo.item_id).score, expect(n, n + 1));
    assert.ok(unguarded.total > honest.total);

    // กรองแล้วต้องได้คะแนนเท่ากับตอนไม่ตอบ อื่นๆ เลย
    const guarded = scoreInspection(car, input({ ...demoPayload, answers: sanitizeAnswers(car, cheat) }));
    assert.equal(guarded.total, honest.total);
    assert.equal(byItem(guarded, demo.item_id).score, expect(n - 1, n));
});

test("ติ๊ก อื่นๆ = ไม่ปกติ ยังดึงคะแนนลงได้ตามเดิม", () => {
    const n = demoFixed.length;
    const base = allFixed(car, 1);

    const clean = scoreInspection(car, input({ ...demoPayload, answers: base }));
    assert.equal(byItem(clean, demo.item_id).score, demo.total_score);

    // ข้อหน้างานปกติหมด + อื่นๆ ไม่ปกติ -> คะแนนต้องลด
    const withIssue = sanitizeAnswers(car, { ...base, ...ans(otherIds.map((id) => [id, 0, "พบรอยรั่ว"])) });
    const r = scoreInspection(car, input({ ...demoPayload, answers: withIssue }));
    assert.equal(byItem(r, demo.item_id).score, expect(n, n + 1));
    assert.ok(r.total < clean.total);
    assert.equal(r.complete, true); // มีหมายเหตุครบ จึงส่งผลได้
});

test("อื่นๆ = ไม่ปกติ แต่ไม่กรอกหมายเหตุ ต้องส่งผลไม่ได้", () => {
    const answers = sanitizeAnswers(car, { ...allFixed(car, 1), ...ans([[demoOther, 0]]) });
    const r = scoreInspection(car, input({
        ageManual: { years: 5, months: 6 }, mileage: 120000, torManualScore: 12, answers,
    }));
    assert.equal(r.complete, false);
    assert.ok(r.issues.some((i) => i.code === "REMARK_REQUIRED"));
});
