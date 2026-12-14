"use strict";
// ตัวคำนวณคะแนนการตรวจสภาพยานพาหนะ (ฟังก์ชันล้วน ไม่ติดต่อฐานข้อมูล จึงเทสต์ง่าย)
// รับ: template (แบบตรวจ) + input (สิ่งที่ผู้ตรวจกรอก)  คืน: คะแนนแต่ละหมวด คะแนนรวม และปัญหาที่พบ

// ================= ตัวช่วยเรื่องวันที่ (ใช้ข้อความ YYYY-MM-DD ไม่พึ่ง timezone) =================
function parseYmd(s) {
    if (typeof s !== "string") return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    // ตรวจว่าเป็นวันที่มีจริง เช่น 2026-02-31 จะไม่ผ่าน
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { y, m: mo, d };
}

const pad = (n) => String(n).padStart(2, "0");

function todayYmd() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// จำนวนเดือนเต็มระหว่างสองวัน (ยังไม่ถึงวันเดิมของเดือน = ยังไม่ครบเดือน)
function monthsBetween(from, to) {
    let months = (to.y - from.y) * 12 + (to.m - from.m);
    if (to.d < from.d) months -= 1;
    return months;
}

// ================= ตัวช่วยเรื่องตัวเลข =================
const toH = (n) => Math.round(Number(n) * 100); // 6.67 -> 667
const fromH = (h) => (h === null || h === undefined ? null : h / 100); // 667 -> 6.67

// หารแล้วปัดครึ่งขึ้น ด้วยจำนวนเต็มล้วน (ไม่มีปัญหาทศนิยม)
function divRoundHalfUp(num, den) {
    return Math.floor((2 * num + den) / (2 * den));
}

// "" / null -> null,  เลขจำนวนเต็ม -> ตัวเลข,  อย่างอื่น -> NaN (ไม่ถูกต้อง)
function toIntOrNull(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isInteger(n) ? n : NaN;
}

// หาคะแนนจากตารางช่วง: มากกว่า over_value และไม่เกิน up_to_value (null = ไม่จำกัด)
function bandScoreH(bands, type, value) {
    const b = bands.find(
        (x) =>
            x.band_type === type &&
            (x.over_value === null || value > x.over_value) &&
            (x.up_to_value === null || value <= x.up_to_value)
    );
    return b ? toH(b.score) : null;
}

const flag01 = (v) => (v === 1 || v === "1" ? 1 : v === 0 || v === "0" ? 0 : null);

// ================= ตัวคำนวณหลัก =================
// กรองคำตอบที่ส่งมาจาก client ก่อนนำไปคิดคะแนน
//
// ข้อย่อย "อื่นๆ" มีไว้ให้ผู้ตรวจบันทึกสิ่งผิดปกติที่ไม่มีในรายการ จึงติ๊กได้แค่ "ไม่ปกติ"
// ถ้ายอมให้ติ๊ก "ปกติ" จะเป็นการเพิ่มทั้งตัวตั้งและตัวหารของสูตรคะแนนหมวด
// สัดส่วนจึงดีขึ้นฟรีๆ ทั้งที่ไม่ได้ตรวจอะไรเพิ่ม (ทดสอบแล้วดึงคะแนนรวมขึ้นได้ ~2.5 คะแนน)
// หน้าเว็บซ่อนปุ่ม "ปกติ" ของข้อนี้ไว้แล้ว ฟังก์ชันนี้กันกรณียิง request เข้ามาตรงๆ
//
// หมายเหตุ: ไม่ได้แก้สูตรคิดคะแนน แค่ล้างค่าที่รับเข้ามาให้อยู่ในขอบเขตที่อนุญาต
function sanitizeAnswers(template, answers) {
    const input = answers && typeof answers === "object" ? answers : {};
    const clean = { ...input };

    for (const item of template.items) {
        for (const sub of item.subitems || []) {
            if (!sub.is_other) continue;
            const given = clean[sub.subitem_id];
            // ติ๊กปกติมา ให้ถือว่า "ไม่ตอบ" ซึ่งเป็นค่าตั้งต้นของข้อนี้อยู่แล้ว
            if (given && flag01(given.result) === 1) {
                clean[sub.subitem_id] = { result: null, remark: "" };
            }
        }
    }

    return clean;
}

function scoreInspection(template, input) {
    const form = template.form;
    const bands = template.bands;
    const issues = [];
    const addIssue = (code, message, extra) => issues.push({ code, severity: "error", message, ...extra });

    // ---- 1) วันที่ตรวจ ----
    const inspectionDate = input.inspectionDate || todayYmd();
    const date = parseYmd(inspectionDate);
    if (!date) addIssue("INSPECTION_DATE_INVALID", "วันที่ตรวจไม่ถูกต้อง");

    // ---- 2) อายุรถ (เป็นเดือน) ----
    let ageMonths = null;
    let ageSource = null;
    if (input.firstUseDate) {
        // รถที่ทราบวันเริ่มใช้งาน: คำนวณเอง ไม่รับอายุที่ผู้ใช้กรอก
        ageSource = "calculated";
        const first = parseYmd(String(input.firstUseDate).slice(0, 10));
        if (first && date) {
            const m = monthsBetween(first, date);
            if (m < 0) addIssue("DATE_BEFORE_FIRST_USE", "วันที่ตรวจอยู่ก่อนวันที่เริ่มใช้งานยานพาหนะ");
            else ageMonths = m;
        }
    } else if (input.ageManual) {
        // รถที่ไม่ทราบวันเริ่มใช้งาน: ใช้อายุที่ผู้ตรวจกรอก (ปี + เดือน)
        const y = toIntOrNull(input.ageManual.years);
        const mo = toIntOrNull(input.ageManual.months);
        if (y !== null || mo !== null) {
            ageSource = "manual";
            const yy = y === null ? 0 : y;
            const mm = mo === null ? 0 : mo;
            if (Number.isNaN(yy) || Number.isNaN(mm) || yy < 0 || yy > 100 || mm < 0 || mm > 11) {
                addIssue("AGE_INVALID", "อายุยานพาหนะไม่ถูกต้อง (ปี 0-100, เดือน 0-11)");
            } else {
                ageMonths = yy * 12 + mm;
            }
        }
    }

    // ---- 3) เลขไมล์ ----
    let mileage = toIntOrNull(input.mileage);
    if (Number.isNaN(mileage) || (mileage !== null && (mileage < 0 || mileage > 9999999))) {
        addIssue("MILEAGE_INVALID", "เลขไมล์ต้องเป็นจำนวนเต็ม 0 ขึ้นไป");
        mileage = null;
    }

    const ageScoreH = ageMonths === null ? null : bandScoreH(bands, "AGE", ageMonths);
    const mileScoreH = mileage === null ? null : bandScoreH(bands, "MILEAGE", mileage);

    // ---- 4) ต้องตรวจ ตรอ. ไหม (อายุ "เกิน" เกณฑ์) ----
    const torRequired = ageMonths === null ? null : ageMonths > form.tor_min_age_months;
    const torResult = flag01(input.torResult);

    const answers = input.answers && typeof input.answers === "object" ? input.answers : {};

    // ---- 5) คะแนนรายหมวด ----
    const sections = [];
    let sumH = 0;
    let allScored = true;
    let maxSum = 0;
    let progressAnswered = 0;
    let progressRequired = 0;

    const items = [...template.items].sort((a, b) => a.sort_order - b.sort_order);
    for (const item of items) {
        const section = {
            item_id: item.item_id,
            item_type: item.item_type,
            item_name: item.item_name,
            max: item.total_score,
            score: null,
            status: "pending",
            pending_reason: null,
            pending_message: null,
            answered: null,
            required: null,
        };
        let scoreH = null;
        const pending = (reason, message) => {
            section.pending_reason = reason;
            section.pending_message = message;
        };

        if (item.item_type === "AGE_MILE") {
            // เลือกค่าที่น้อยกว่าระหว่างคะแนนอายุกับคะแนนระยะทาง
            const candidates = [ageScoreH, mileScoreH].filter((x) => x !== null);
            if (candidates.length) scoreH = Math.min(...candidates);
            else pending("AGE_MILEAGE_MISSING", "กรอกเลขไมล์และอายุยานพาหนะ");
        } else if (item.item_type === "TOR") {
            if (torRequired === null) {
                pending("AGE_UNKNOWN", "ต้องทราบอายุยานพาหนะก่อน จึงจะรู้ว่าต้องตรวจ ตรอ. หรือไม่");
            } else if (torRequired) {
                if (torResult === null) pending("TOR_RESULT_MISSING", "เลือกผลตรวจ ตรอ.: ผ่าน หรือ ไม่ผ่าน");
                else scoreH = torResult === 1 ? item.total_score * 100 : 0;
            } else {
                // ยังไม่ถึงเกณฑ์: หน่วยงานผู้ดูแลระบบให้คะแนนเอง 0 ถึงคะแนนเต็ม (ทศนิยมไม่เกิน 2 ตำแหน่ง)
                const raw = input.torManualScore;
                if (raw === null || raw === undefined || raw === "") {
                    pending("TOR_MANUAL_MISSING", `รอ กพน-ห. ให้คะแนน (0-${item.total_score})`);
                } else {
                    const v = Number(raw);
                    const valid =
                        Number.isFinite(v) && v >= 0 && v <= item.total_score && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
                    if (valid) {
                        scoreH = toH(v);
                    } else {
                        addIssue("TOR_MANUAL_INVALID", `คะแนน ตรอ. ต้องอยู่ระหว่าง 0-${item.total_score}`);
                        pending("TOR_MANUAL_INVALID", "คะแนนที่กรอกไม่ถูกต้อง");
                    }
                }
            }
        } else {
            // CHECKLIST: ปกติ = 1, ไม่ปกติ = 0, ไม่ตอบ = ไม่นับ
            const fixed = item.subitems.filter((s) => !s.is_other);
            let normal = 0;
            let counted = 0;
            let answeredFixed = 0;
            for (const s of item.subitems) {
                const a = answers[s.subitem_id];
                const r = a ? flag01(a.result) : null;
                if (r === null) continue;
                counted += 1;
                if (!s.is_other) answeredFixed += 1;
                if (r === 1) {
                    normal += 1;
                } else if (!String(a.remark || "").trim()) {
                    addIssue("REMARK_REQUIRED", `ระบุหมายเหตุของข้อ "${s.subitem_name}" ที่ไม่ปกติ`, { subitem_id: s.subitem_id });
                }
            }
            section.answered = answeredFixed;
            section.required = fixed.length;
            progressAnswered += answeredFixed;
            progressRequired += fixed.length;
            if (answeredFixed === fixed.length && counted > 0) {
                // คะแนนหมวด = คะแนนเต็ม x (ข้อปกติ / ข้อที่นับ) ปัดปกติ 2 ตำแหน่ง
                scoreH = divRoundHalfUp(item.total_score * 100 * normal, counted);
            } else {
                pending("CHECKLIST_INCOMPLETE", `ตอบแล้ว ${answeredFixed}/${fixed.length} ข้อ`);
            }
        }

        maxSum += item.total_score;
        if (scoreH === null) {
            allScored = false;
        } else {
            section.score = fromH(scoreH);
            section.status = "scored";
            sumH += scoreH;
        }
        sections.push(section);
    }

    // ---- 6) สรุป ----
    const complete = allScored && issues.length === 0;
    const thresholdH = toH(form.unfit_threshold);
    const isUnfit = complete ? sumH < thresholdH : null;

    return {
        inspection_date: inspectionDate,
        age: {
            source: ageSource,
            total_months: ageMonths,
            years: ageMonths === null ? null : Math.floor(ageMonths / 12),
            months: ageMonths === null ? null : ageMonths % 12,
            score: fromH(ageScoreH),
        },
        mileage: { value: mileage, score: fromH(mileScoreH) },
        tor: { required: torRequired, min_age_months: form.tor_min_age_months, result: torResult },
        sections,
        total: fromH(sumH),
        total_max: maxSum,
        complete,
        is_unfit: isUnfit,
        verdict: !complete ? "incomplete" : isUnfit ? "unfit" : "ok",
        unfit_threshold: Number(form.unfit_threshold),
        progress: { answered: progressAnswered, required: progressRequired },
        issues,
    };
}

module.exports = { scoreInspection, sanitizeAnswers, parseYmd, monthsBetween, todayYmd, divRoundHalfUp };