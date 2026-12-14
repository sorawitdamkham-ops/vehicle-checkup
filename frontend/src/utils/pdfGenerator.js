// สร้างใบรายงานผลการตรวจสภาพยานพาหนะเป็น PDF
//
//   หน้า 1  โหลดแบบฟอร์มต้นแบบ (vehicle_form.pdf ใบเดียวใช้ทุกแบบตรวจ)
//           แล้วพ่นข้อมูลลงตามพิกัดใน vehicleFormTemplate.js
//   ถัดไป   สร้างเอง: รายละเอียดการดัดแปลง เฉพาะรถที่ตอบว่า "มี"
//   ท้ายสุด สร้างเอง: รูปถ่ายประกอบการตรวจ (รถยนต์ 8 / จักรยานยนต์ 6 / รอบเก่า 6 ช่อง) หน้าเดียว
//
// ข้อมูลทั้งหมดมาจาก endpoint ที่มีอยู่แล้ว ไม่ต้องมี API เฉพาะสำหรับ PDF

import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import api from "@/services/api";
import { displayRows } from "@/utils/signerRoles";
import defaultImage from "@/assets/no_image.jpg";
import {
  FORM_FILE,
  FONT_FILE,
  DOT_LIFT,
  vehicleFormTemplate as T,
  attachmentPage as A,
} from "./vehicleFormTemplate";

const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.45, 0.45, 0.45);

// ───────────────────────── ตัวช่วยทั่วไป ─────────────────────────
async function loadBytes(url) {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error(`โหลดไฟล์ไม่สำเร็จ: ${res.status} (${url})`);
  const contentType = (res.headers.get("Content-Type") || "").toLowerCase();
  return { bytes: await res.arrayBuffer(), contentType };
}

const looksLikePng = (s = "") =>
  s.toLowerCase().includes("image/png") || s.toLowerCase().endsWith(".png");

// ย่อรูปก่อนฝังลงไฟล์ รูปจากกล้องมือถือ/ภาพจับหน้าจอใหญ่เกินกว่าที่ใบรายงานต้องใช้
// ถ้าฝังตามของเดิม ไฟล์ PDF จะใหญ่หลายสิบ MB จนส่งอีเมลไม่ได้
// กรอบรูปที่ใหญ่สุดในเอกสารกว้างไม่ถึง 300pt จึงเหลือด้านยาว 1400px ก็เกินพอ
const MAX_EDGE = 1400;
const JPEG_QUALITY = 0.82;

async function shrinkToJpeg(bytes, contentType) {
  // ถ้าเบราว์เซอร์ไม่มี API เหล่านี้ (เช่นเวลารันทดสอบนอกเบราว์เซอร์) ก็ใช้ไฟล์เดิม
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return null;

  const bitmap = await createImageBitmap(
    new Blob([bytes], { type: looksLikePng(contentType) ? "image/png" : "image/jpeg" }),
  );
  const ratio = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
  );
  return blob ? await blob.arrayBuffer() : null;
}

// ตัวโหลดรูปที่จำผลไว้ รูปเดียวกันที่ใช้ทั้งหน้าแรกและหน้าแนบจะฝังลงไฟล์ครั้งเดียว
function createImageLoader(pdfDoc) {
  const cache = new Map();

  const embed = async (url) => {
    const { bytes, contentType } = await loadBytes(url);
    const smaller = await shrinkToJpeg(bytes, contentType || url);
    if (smaller) return pdfDoc.embedJpg(smaller);
    return looksLikePng(contentType || url)
      ? pdfDoc.embedPng(bytes)
      : pdfDoc.embedJpg(bytes);
  };

  return async (filePath) => {
    if (!cache.has(filePath)) {
      cache.set(
        filePath,
        embed(`${api.defaults.baseURL}/${filePath}`).catch(() =>
          embed(defaultImage).catch(() => null),
        ),
      );
    }
    return cache.get(filePath);
  };
}

// ย่อรูปให้พอดีกรอบโดยคงสัดส่วน
function fitIntoBox(imgW, imgH, boxW, boxH) {
  const r = Math.min(boxW / imgW, boxH / imgH);
  return { w: imgW * r, h: imgH * r };
}

const safe = (v) => (v === null || v === undefined || v === "" ? "-" : String(v));

// ตัดข้อความให้ไม่กว้างเกินที่กำหนด ถ้าตัดก็เติม ... ท้าย
function clipText(font, value, maxWidth, size) {
  const w = (s) => font.widthOfTextAtSize(String(s), size);
  let out = String(value);
  if (w(out) <= maxWidth) return out;
  while (out.length > 1 && w(`${out}...`) > maxWidth) out = out.slice(0, -1);
  return `${out}...`;
}

// 2026-05-12 -> 12/05/2569
function thaiDate(value) {
  if (!value) return "-";
  const [y, m, d] = String(value).slice(0, 10).split("-");
  if (!y || !m || !d) return "-";
  return `${d}/${m}/${Number(y) + 543}`;
}

// เวลารับรองเก็บเป็นเวลาสากล ต้องแปลงเป็นเวลาไทยเสมอ ไม่ขึ้นกับเครื่องที่เปิด
// 2026-11-06T07:30:00.000Z -> 6 พ.ย. 2569 เวลา 14:30 น.
function thaiDateTime(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "-";

  const timeZone = "Asia/Bangkok";
  const day = date.toLocaleDateString("th-TH", {
    day: "numeric", month: "short", year: "numeric", timeZone,
  });
  const time = date.toLocaleTimeString("th-TH", {
    hour: "2-digit", minute: "2-digit", hour12: false, timeZone,
  });
  return `${day} เวลา ${time} น.`;
}

// เลขที่ระบุตัวรถ ใช้สำเนา ณ ตอนส่งผลก่อน ถ้ายังไม่มี (ยังไม่ส่งผล) ค่อยใช้ของตัวรถ
// เพราะทะเบียนและเลข กฟผ. เปลี่ยนได้หลังตรวจ ใบรายงานย้อนหลังต้องตรงกับตอนตรวจ
function vehicleIdentity(detail) {
  const vehicle = detail.vehicle || {};
  const inspection = detail.inspection || {};
  const pick = (snapshot, live) => (snapshot !== null && snapshot !== undefined && snapshot !== "" ? snapshot : live);
  return {
    plateNo: pick(inspection.plate_snapshot, vehicle.plate_no),
    province: pick(inspection.plate_province_snapshot, vehicle.plate_province),
    assetNo: pick(inspection.asset_no_snapshot, vehicle.asset_no),
    // สีที่ผู้ตรวจยืนยัน ถ้ายังไม่มี (ยังไม่เคยบันทึก) ใช้สีปัจจุบันของรถ
    color: pick(inspection.color_snapshot, vehicle.color),
    // หน่วยงานจริงและฝ่าย หลังบ้านเลือกค่าตอนส่งผลหรือค่าปัจจุบันมาให้แล้ว (backend/services/unitLabel.js)
    // รถที่ขึ้นตรงกับฝ่าย สองค่านี้เท่ากัน
    unitLabel: detail.owner?.unit,
    orgLabel: detail.owner?.org,
  };
}

const fmtScore = (n) =>
  n === null || n === undefined ? "-" : Number(n).toFixed(2).replace(/\.00$/, "");

// 140000 -> 140,000
const num = (v) => Number(v).toLocaleString("en-US");

// ภาษาไทยเขียนติดกัน จะตัดบรรทัดตามช่องว่างอย่างเดียวไม่ได้
// ให้เบราว์เซอร์แบ่งคำให้ ถ้าเบราว์เซอร์เก่าไม่รองรับ ค่อยตัดตามช่องว่าง
function splitWords(text) {
  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("th", { granularity: "word" });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }
  return text.split(/(\s+)/).filter(Boolean);
}

// สระบนล่าง วรรณยุกต์ และสระอำ ต้องอยู่ติดกับพยัญชนะตัวหน้า ห้ามตัดบรรทัดคั่น
const THAI_MARK = /[\u0E31\u0E33-\u0E3A\u0E47-\u0E4E]/;

// หาส่วนหน้าของคำที่ยาวเกินบรรทัด โดยไม่ตัดกลางตัวอักษรที่มีสระหรือวรรณยุกต์
function fitPrefix(font, word, room, size) {
  let end = word.length;
  while (end > 1 && font.widthOfTextAtSize(word.slice(0, end), size) > room) end -= 1;
  while (end > 1 && THAI_MARK.test(word[end])) end -= 1;
  return word.slice(0, end);
}

// ตัดข้อความยาวลงหลายบรรทัดตามความกว้างที่แต่ละบรรทัดมี
// คำที่ยาวเกินบรรทัดจะแบ่งส่วนที่เหลือไปบรรทัดถัดไป ข้อความจึงไม่หาย
// บรรทัดสุดท้ายถ้าไม่พอจะเติม ... ให้รู้ว่ายังมีต่อ
function wrapLines(font, value, size, lines, maxX) {
  const words = splitWords(String(value).replace(/\s+/g, " ").trim());
  const out = [];
  let i = 0;

  for (let li = 0; li < lines.length && i < words.length; li += 1) {
    const room = maxX - lines[li].x;
    const last = li === lines.length - 1;
    let line = "";

    while (i < words.length) {
      // ช่องว่างที่ตกมาขึ้นต้นบรรทัดไม่ต้องพิมพ์
      if (!line && !words[i].trim()) { i += 1; continue; }

      const next = line + words[i];
      if (font.widthOfTextAtSize(next, size) <= room) { line = next; i += 1; continue; }

      if (!line) {
        line = fitPrefix(font, words[i], room, size);
        words[i] = words[i].slice(line.length);
      }
      break;
    }

    if (last && i < words.length) {
      line = clipText(font, `${line} ...`, room, size);
      i = words.length;
    }
    if (line) out.push(line.trimEnd());
  }
  return out;
}

// ───────────────────────── ดึงข้อมูล ─────────────────────────
async function fetchReportData(inspectionId) {
  const [detailRes, signRes, fileRes, modifyPhotoRes, modifyDocRes, defectPhotoRes] = await Promise.all([
    api.get(`/vehicle-inspection/${inspectionId}`),
    api.get(`/vehicle-inspection/${inspectionId}/signers`),
    api.get(`/vehicle-inspection/${inspectionId}/files`),
    api.get(`/vehicle-inspection/${inspectionId}/files/kind/modify_photo`),
    api.get(`/vehicle-inspection/${inspectionId}/files/kind/modify_doc`),
    api.get(`/vehicle-inspection/${inspectionId}/files/kind/defect_photo`),
  ]);

  const uploaded = (res) => (res.data.items || []).filter((item) => item.file_path);

  return {
    detail: detailRes.data,
    // แบบใหม่เติมช่อง "รออนุมัติ" ให้ครบ 2 คน งานแบบเดิมได้รายชื่อ 3 คนตามเดิม
    signers: displayRows({ ...signRes.data, signers: signRes.data.signers || [] }),
    slots: fileRes.data.slots || [],
    modifyPhotos: uploaded(modifyPhotoRes),
    modifyDocs: uploaded(modifyDocRes),
    defectPhotos: uploaded(defectPhotoRes),
  };
}

// รวมข้อย่อยที่ตอบว่าไม่ปกติ แยกตามหมวด
// ใช้ answers (คำตอบ+หมายเหตุ) ประกบกับ template.items ที่ได้มาจาก endpoint เดียวกัน
function collectIssues(detail) {
  const answers = detail.answers || {};
  const issues = [];

  (detail.template?.items || []).forEach((item) => {
    (item.subitems || []).forEach((sub) => {
      const answer = answers[sub.subitem_id];
      // ข้อที่ยังไม่ตอบ (result = null) ไม่ใช่ข้อไม่ปกติ
      // ต้องเทียบแบบเจาะจง เพราะ Number(null) ได้ 0 ซึ่งจะหลุดมาเป็นข้อไม่ปกติ
      if (!answer || answer.result === null || answer.result === undefined) return;
      if (Number(answer.result) !== 0) return;

      issues.push({
        itemId: item.item_id,
        section: item.item_name,
        subitem: sub.subitem_name,
        remark: (answer.remark || "").trim(),
      });
    });
  });

  return issues;
}

// ───────────────────────── หน้า 1 ─────────────────────────
// เครื่องหมายถูกในช่อง ☐ วาดเป็นเส้นสองเส้น
// (ไม่ใช้ glyph จากฟอนต์ เพื่อไม่ต้องฝังฟอนต์ตัวที่สองเข้าไปในไฟล์)
function drawTick(page, spot, scale = 1) {
  const line = (from, to) =>
    page.drawLine({ start: from, end: to, thickness: 1.4, color: BLACK });

  const s = scale;
  line({ x: spot.x, y: spot.y + 3.5 * s }, { x: spot.x + 3 * s, y: spot.y });
  line({ x: spot.x + 3 * s, y: spot.y }, { x: spot.x + 8.5 * s, y: spot.y + 8 * s });
}

// ข้อมูล modify_* มีความหมายเฉพาะเมื่อ is_modified = 1
// ตอบ "ไม่มี" แล้วข้อมูลเดิมยังค้างในฐานข้อมูลได้ จึงห้ามดูจากการมีไฟล์หรือข้อความ
const isModified = (inspection) => Number(inspection.is_modified) === 1;

function drawFirstPage(page, font, data, issues) {
  const { detail, signers } = data;
  const vehicle = detail.vehicle || {};
  const inspection = detail.inspection || {};
  const result = detail.result || {};
  const sections = result.sections || [];

  const text = (s, x, y, size) =>
    page.drawText(String(s), { x, y, size, font, color: BLACK });

  // วางข้อความกึ่งกลางช่วง x1..x2 และตัดถ้ายาวเกินช่อง
  // lift = ยกเส้นฐานขึ้น ใช้กับช่องที่เป็นเส้นประ ไม่ให้ตัวอักษรชิดเส้น
  const center = (s, x1, x2, y, size, lift = 0, pad = 2) => {
    const body = clipText(font, s, x2 - x1 - pad * 2, size);
    const w = font.widthOfTextAtSize(body, size);
    text(body, x1 + (x2 - x1 - w) / 2, y + lift, size);
  };

  // วางค่าต่อท้าย label/": " ที่ฟอร์มพิมพ์มาแล้ว
  // ช่องที่ตั้ง onDots ไว้จะยกขึ้นเหนือเส้นประ
  const atSpot = (spot, value, size, onDots) =>
    text(
      clipText(font, value, spot.maxX - spot.x, size),
      spot.x,
      spot.y + (onDots || spot.onDots ? DOT_LIFT : 0),
      size,
    );

  // ---------- หัวกระดาษ ----------
  const H = T.header;
  atSpot(H.inspectionDate, thaiDate(inspection.inspection_date), H.size);
  // ว.ด.ป จดทะเบียน กับวันเริ่มใช้งาน เป็นข้อมูลตัวเดียวกัน
  atSpot(H.registerDate, thaiDate(vehicle.first_use_date), H.size);

  // ---------- ข้อมูลรถ ----------
  const I = T.info;
  const id = vehicleIdentity(detail);
  const plate = [id.plateNo, id.province].filter(Boolean).join(" ");
  const mile = inspection.mile;

  atSpot(I.brand, safe(vehicle.brand), I.size, I.onDots); // ชื่อยานพาหนะ = ยี่ห้อ ไม่เอารุ่น
  atSpot(I.assetNo, safe(id.assetNo), I.size, I.onDots);
  atSpot(I.plateNo, plate || "-", I.size, I.onDots);
  atSpot(
    I.mileage,
    mile === null || mile === undefined ? "-" : `${num(mile)} กม.`,
    I.size,
    I.onDots,
  );
  atSpot(I.engineNo, safe(vehicle.engine_no), I.size, I.onDots);
  atSpot(I.chassisNo, safe(vehicle.chassis_no), I.size, I.onDots);
  atSpot(I.ageYears, result.age?.years ?? "-", I.size, I.onDots);
  atSpot(I.unitName, safe(id.unitLabel), I.size, I.onDots); // หน่วยงานเจ้าของยานพาหนะ
  atSpot(I.orgName, safe(id.orgLabel), I.size, I.onDots);
  atSpot(I.color, safe(id.color), I.size, I.onDots);

  // ---------- ตารางคะแนน ----------
  const S = T.scoreTable;
  const { result: colResult, got: colGot, sum: colSum } = S.cols;

  const cell = (col, value, y) => center(String(value), col.x1, col.x2, y, col.size);
  const byType = (type) => sections.find((x) => x.item_type === type);

  // นับข้อไม่ปกติแยกตามหมวด เอาไว้เขียนช่องผลการตรวจของหมวด 3
  const issueCount = {};
  issues.forEach((x) => { issueCount[x.itemId] = (issueCount[x.itemId] || 0) + 1; });

  // --- หมวด 1: อายุยานพาหนะหรือระยะทาง (2 ข้อย่อย) ---
  const age = result.age || {};
  const mileage = result.mileage || {};

  cell(colResult, age.total_months === null || age.total_months === undefined
    ? "-" : `${age.years} ปี ${age.months} เดือน`, S.rows.age);
  cell(colGot, fmtScore(age.score), S.rows.age);

  cell(colResult, mileage.value === null || mileage.value === undefined
    ? "-" : `${num(mileage.value)} กม.`, S.rows.mileage);
  cell(colGot, fmtScore(mileage.score), S.rows.mileage);

  const ageMile = byType("AGE_MILE");
  cell(colSum, fmtScore(ageMile && ageMile.score), S.sums.ageMile);

  // --- หมวด 2: ตรอ. (ช่องผลการตรวจกับคะแนนเป็นเซลล์เดียวรวม 2.1 + 2.2) ---
  const tor = result.tor || {};
  const torSection = byType("TOR");

  if (tor.required === true) {
    // รถถึงเกณฑ์ต้องตรวจ ตรอ. -> ติ๊กข้อ 2.1 แล้วบอกผลว่าผ่านหรือไม่
    drawTick(page, S.checkbox.tor, S.checkbox.scale);
    const label = tor.result === 1 ? "ผ่าน" : tor.result === 0 ? "ไม่ผ่าน" : "-";
    cell(colResult, label, S.rows.tor);
  } else if (tor.required === false) {
    // ยังไม่ถึงเกณฑ์ ตรอ. -> กพน-ห. เป็นผู้ให้คะแนน ติ๊กข้อ 2.2
    drawTick(page, S.checkbox.manual, S.checkbox.scale);
    cell(colResult, "กพน-ห. ตรวจสภาพ", S.rows.tor);
  } else {
    cell(colResult, "-", S.rows.tor);
  }

  cell(colGot, fmtScore(torSection && torSection.score), S.rows.tor);
  cell(colSum, fmtScore(torSection && torSection.score), S.sums.tor);

  // --- หมวด 3: ประเมินโดยหน่วยงานเจ้าของยานพาหนะ (4 ข้อย่อย) ---
  // "ข้อย่อย 3.1-3.4" ในฟอร์ม = หมวด CHECKLIST ในฐานข้อมูล (หมวดละ 10 คะแนน)
  const checklists = sections.filter((x) => x.item_type === "CHECKLIST");
  let checklistSum = 0;
  let checklistReady = checklists.length > 0;

  checklists.forEach((sec, i) => {
    const y = S.rows.checklist[i];
    if (y === undefined) return; // ฟอร์มมีที่ให้ 4 ข้อ

    const found = issueCount[sec.item_id] || 0;
    cell(colResult, found ? `พบข้อบกพร่อง ${found} ข้อ` : "ปกติ", y);
    cell(colGot, fmtScore(sec.score), y);

    if (sec.score === null || sec.score === undefined) checklistReady = false;
    else checklistSum += Number(sec.score);
  });

  cell(colSum, checklistReady ? fmtScore(checklistSum) : "-", S.sums.checklist);

  // --- แถวสภาพโดยรวม ---
  cell(colSum, fmtScore(result.total), S.sums.total);

  // ---------- ผลการตรวจสภาพ: ☐ ใช้งานต่อได้ / ☐ ไม่ควรใช้งานต่อ ----------
  // ติ๊กได้เฉพาะเมื่อให้คะแนนครบแล้ว ถ้ายังไม่ครบ is_unfit จะเป็น null
  const V = T.verdict;
  if (result.is_unfit === true) drawTick(page, V.unfit, V.scale);
  else if (result.is_unfit === false) drawTick(page, V.ok, V.scale);

  // ---------- ข้อบกพร่องที่ตรวจพบ ----------
  // เอาหมายเหตุของข้อย่อยที่ไม่ปกติทุกข้อมาต่อกัน คั่นด้วยลูกน้ำ
  const D = T.defects;
  const notes = issues.map((x) => x.remark || x.subitem).filter(Boolean);
  if (notes.length) {
    const lift = D.onDots ? DOT_LIFT : 0;
    wrapLines(font, notes.join(", "), D.size, D.lines, D.maxX).forEach((line, i) => {
      text(line, D.lines[i].x, D.lines[i].y + lift, D.size);
    });
  }

  // ---------- การดัดแปลงยานพาหนะ ----------
  // ต้องเทียบแบบเจาะจง เพราะ Number(null) ได้ 0 รอบที่ยังไม่ตอบจะกลายเป็น "ไม่มี"
  const M = T.modification;
  if (isModified(inspection)) drawTick(page, M.yes, M.scale);
  else if (inspection.is_modified !== null && inspection.is_modified !== undefined) {
    drawTick(page, M.none, M.scale);
  }

  // ---------- คำรับรองของผู้ตรวจ ----------
  // ยังไม่รับรองก็พิมพ์ข้อความไว้ ไม่ให้เหลือช่องเปล่าที่ไม่รู้ว่าคืออะไร แต่ไม่ติ๊ก
  const C = T.certification;
  const certifyText = inspection.certified_text || detail.certification_text;
  if (certifyText) {
    text(
      clipText(font, certifyText, C.text.maxX - C.text.x, C.text.size),
      C.text.x, C.text.y, C.text.size,
    );
  }
  if (inspection.certified_at) {
    drawTick(page, C.tick, C.tickScale);
    const certifier = `รับรองโดย ${safe(inspection.certified_name)} เมื่อ ${thaiDateTime(inspection.certified_at)}`;
    text(
      clipText(font, certifier, C.certifier.maxX - C.certifier.x, C.certifier.size),
      C.certifier.x, C.certifier.y, C.certifier.size,
    );
  }

  // ---------- ตารางผู้ลงนาม ----------
  const G = T.signers;
  const lift = G.onDots ? DOT_LIFT : 0;
  signers.slice(0, G.ys.length).forEach((signer, i) => {
    const y = G.ys[i];
    center(safe(signer.name), G.name.x1, G.name.x2, y, G.size, lift);
    center(signStatusText(signer), G.sign.x1, G.sign.x2, y, G.signSize, lift);
    // ช่องนี้แคบ ใช้ตัวย่อฝ่าย ถ้าไม่มีก็ใช้ชื่อเต็มแล้วให้ clipText ตัดเอง
    center(safe(signer.orgabbr || signer.orgname), G.org.x1, G.org.x2, y, G.size, lift);
    center(safe(signer.tel), G.tel.x1, G.tel.x2, y, G.size, lift);
  });
}

// คำในช่องลายมือชื่อ ลงนามทางอิเล็กทรอนิกส์จึงลงวันที่แทนลายเซ็น
//   งานแบบเดิม (3 คน) ทุกแถวเป็น "ลงนาม"
//   แบบใหม่ แถวผู้อนุมัติเป็น "อนุมัติ" ช่องที่ยังไม่มีใครอนุมัติเป็น "รออนุมัติ"
function signStatusText(signer) {
  const isApprover = signer.role === "approve";
  if (signer.placeholder || !signer.signed) return isApprover ? "รออนุมัติ" : "รอลงนาม";
  return `${isApprover ? "อนุมัติ" : "ลงนาม"} ${thaiDate(signer.approve_date)}`;
}

function startAttachmentPage(pdfDoc, font, title, subtitle) {
  const page = pdfDoc.addPage(A.size);
  const width = (s, size) => font.widthOfTextAtSize(String(s), size);

  page.drawText(title, {
    x: (A.size[0] - width(title, A.text.title)) / 2,
    y: A.titleY,
    size: A.text.title,
    font,
    color: BLACK,
  });

  page.drawText(subtitle, {
    x: (A.size[0] - width(subtitle, A.text.subtitle)) / 2,
    y: A.subtitleY,
    size: A.text.subtitle,
    font,
    color: GREY,
  });

  return page;
}

// วาดรูป 1 ช่องพร้อมชื่อใต้กรอบ ใช้ร่วมกันทั้งหน้ารูปถ่ายและหน้าการดัดแปลง
async function drawPhotoCell(page, font, cell, filePath, loadImage) {
  const { x, top, width, boxHeight, captionHeight, caption, emptyText } = cell;

  page.drawRectangle({
    x,
    y: top - boxHeight,
    width,
    height: boxHeight,
    borderColor: GREY,
    borderWidth: 0.7,
  });

  // ชื่อภาพผู้ตรวจตั้งเองได้ ยาวแค่ไหนก็ได้ ต้องตัดไม่ให้ล้นไปทับช่องข้างๆ
  page.drawText(clipText(font, caption, width, A.text.body), {
    x,
    y: top - boxHeight - captionHeight + 5,
    size: A.text.body,
    font,
    color: BLACK,
  });

  // ข้อความกลางกรอบเมื่อไม่มีรูป ตัดบรรทัดได้ เผื่อผู้เรียกส่งข้อความยาวมา
  const note = (message) => {
    const lineHeight = A.text.body + 3;
    const rows = wrapLines(font, message, A.text.body, Array(6).fill({ x: 0 }), width - 16);
    const firstY = top - boxHeight / 2 + ((rows.length - 1) * lineHeight) / 2;
    rows.forEach((row, i) => {
      page.drawText(row, {
        x: x + (width - font.widthOfTextAtSize(row, A.text.body)) / 2,
        y: firstY - i * lineHeight,
        size: A.text.body,
        font,
        color: GREY,
      });
    });
  };

  if (!filePath) {
    note(emptyText || "ไม่มีภาพ");
    return;
  }

  // รูปเสียหรือโหลดไม่ได้ ต้องบอกให้เห็น ไม่ใช่ปล่อยกรอบว่างเงียบๆ
  const image = await loadImage(filePath);
  if (!image) {
    note("โหลดภาพไม่สำเร็จ");
    return;
  }

  const size = fitIntoBox(image.width, image.height, width - 8, boxHeight - 8);
  page.drawImage(image, {
    x: x + (width - size.w) / 2,
    y: top - boxHeight + (boxHeight - size.h) / 2,
    width: size.w,
    height: size.h,
  });
}

// ───────────────────────── หน้ารายละเอียดการดัดแปลง ─────────────────────────
// ลำดับ: คำอธิบาย -> เอกสารแนบ -> รูป
// ความยาวขึ้นกับข้อมูล จึงวางต่อกันลงมาแล้วขึ้นหน้าใหม่เองเมื่อที่ไม่พอ
async function drawModifyPages(pdfDoc, font, data, subtitle, loadImage) {
  const { lineHeight, sectionGap, headingHeight, dotDrop, photoGrid: grid } = A.modifyPage;
  const title = "รายละเอียดการดัดแปลงยานพาหนะ";
  const left = A.margin;
  const contentW = A.size[0] - A.margin * 2;

  let page = startAttachmentPage(pdfDoc, font, title, subtitle);
  let y = A.contentTopY;

  const newPage = () => {
    page = startAttachmentPage(pdfDoc, font, `${title} (ต่อ)`, subtitle);
    y = A.contentTopY;
  };
  const roomLeft = () => y - A.bottomY;

  const drawLine = (message) => {
    page.drawText(message, { x: left, y: y - 11, size: A.text.body, font, color: BLACK });
    y -= lineHeight;
  };
  // ข้อความที่ระบบเติมมีเส้นประรองรับ ให้ดูเหมือนช่องกรอกบนหน้าแบบฟอร์ม
  const drawAnswer = (message) => {
    const dotY = y - 11 - dotDrop;
    page.drawLine({
      start: { x: left, y: dotY },
      end: { x: left + contentW, y: dotY },
      thickness: 0.6,
      color: BLACK,
      dashArray: [1, 2],
    });
    drawLine(message);
  };
  const drawHeading = (message) => {
    page.drawText(message, { x: left, y: y - 13, size: A.text.body, font, color: BLACK });
    y -= headingHeight;
  };

  // --- คำอธิบาย ---
  drawHeading("รายละเอียดการดัดแปลง");
  const noteRows = Array(Math.floor(roomLeft() / lineHeight)).fill({ x: left });
  wrapLines(font, safe(data.detail.inspection?.modify_note), A.text.body, noteRows, left + contentW)
    .forEach(drawAnswer);
  y -= sectionGap;

  // --- เอกสารแนบ แสดงเฉพาะชื่อ เนื้อหาเปิดจากไฟล์ในระบบ ---
  const docs = data.modifyDocs;
  drawHeading(docs.length ? `เอกสารแนบ (${docs.length} รายการ)` : "เอกสารแนบ");
  if (!docs.length) drawAnswer("ไม่มีเอกสารแนบ");
  docs.forEach((doc, i) => {
    if (roomLeft() < lineHeight) {
      newPage();
      drawHeading("เอกสารแนบ (ต่อ)");
    }
    // ระบุว่าเป็นชื่อไฟล์ เผื่อผู้แนบไม่ได้เปลี่ยนชื่อ คนอ่านจะได้ไม่งงกับชื่ออย่าง IMG_1234
    const name = doc.file_title || `เอกสารที่ ${i + 1}`;
    drawAnswer(clipText(font, `${i + 1}. ชื่อไฟล์ : ${name}`, contentW, A.text.body));
  });
  y -= sectionGap;

  // --- รูป ปิดท้าย ---
  const photos = data.modifyPhotos;
  const cellW = (contentW - grid.gap * (grid.cols - 1)) / grid.cols;
  const rowHeight = grid.boxHeight + grid.captionHeight + grid.rowGap;

  if (roomLeft() < headingHeight + rowHeight) newPage();
  drawHeading(photos.length ? `รูปจุดที่ดัดแปลง (${photos.length} รูป)` : "รูปจุดที่ดัดแปลง");
  if (!photos.length) drawLine("ไม่มีรูปจุดที่ดัดแปลง");

  let rowsOnPage = 0;
  for (let i = 0; i < photos.length; i += grid.cols) {
    if (rowsOnPage === grid.rowsPerPage || roomLeft() < rowHeight) {
      newPage();
      drawHeading("รูปจุดที่ดัดแปลง (ต่อ)");
      rowsOnPage = 0;
    }

    const row = photos.slice(i, i + grid.cols);
    for (let col = 0; col < row.length; col += 1) {
      await drawPhotoCell(
        page,
        font,
        {
          x: left + col * (cellW + grid.gap),
          top: y,
          width: cellW,
          boxHeight: grid.boxHeight,
          captionHeight: grid.captionHeight,
          caption: `${i + col + 1}. ${row[col].file_title || "ไม่ระบุชื่อภาพ"}`,
        },
        row[col].file_path,
        loadImage,
      );
    }
    y -= rowHeight;
    rowsOnPage += 1;
  }
}

// ───────────────────────── หน้ารูปถ่ายประกอบการตรวจ ─────────────────────────
async function drawPhotoPage(pdfDoc, font, data, subtitle, loadImage) {
  const page = startAttachmentPage(pdfDoc, font, "ภาพถ่ายประกอบการตรวจสภาพ", subtitle);

  // ชื่อช่องตามแบบตรวจ ชุดที่ล็อกไว้ตอนเริ่มตรวจ (แก้ชื่อภายหลัง PDF เก่าไม่เปลี่ยน)
  // รอบตรวจเดิมที่ผู้ตรวจตั้งชื่อไว้เองยังใช้ชื่อเดิม
  // ช่องบังคับต้องมีรูปก่อนส่งผล ช่องว่างจึงมีแค่ช่องไม่บังคับ (เช่น รถไม่มีกระบะ)
  const slotDefs = data.detail.photo_slots || [];

  // จำนวนแถวตามจำนวนช่องของรอบตรวจ ทุกรูปอยู่ในหน้าเดียว
  // 6 ช่อง (รถจักรยานยนต์ / รอบเก่า) = 3 แถวเท่าเดิม / 8 ช่อง (รถยนต์) = 4 แถว รูปเล็กลง
  const { cols, rows: minRows, gap, captionHeight } = A.photoGrid;
  const slotCount = Math.max(slotDefs.length, data.slots.length, 1);
  const rows = Math.max(minRows, Math.ceil(slotCount / cols));
  const usableW = A.size[0] - A.margin * 2;
  const cellW = (usableW - gap * (cols - 1)) / cols;
  const cellH = (A.contentTopY - A.bottomY - gap * (rows - 1)) / rows;

  for (let i = 0; i < Math.min(slotCount, cols * rows); i += 1) {
    const slot = data.slots[i] || {};
    const def = slotDefs[i] || {};
    const col = i % cols;
    const row = Math.floor(i / cols);

    await drawPhotoCell(
      page,
      font,
      {
        x: A.margin + col * (cellW + gap),
        top: A.contentTopY - row * (cellH + gap),
        width: cellW,
        boxHeight: cellH - captionHeight,
        captionHeight,
        caption: `${i + 1}. ${slot.file_title || def.name || "ไม่ระบุชื่อภาพ"}`,
      },
      slot.file_path,
      loadImage,
    );
  }
}

// ───────────────────────── หน้ารูปจุดชำรุด ─────────────────────────
// ไม่บังคับ ออกเฉพาะเมื่อมีรูป และใช้ขนาดรูปเดียวกับหน้าการดัดแปลง (หน้าละ 4 รูป)
async function drawDefectPages(pdfDoc, font, data, subtitle, loadImage) {
  const photos = data.defectPhotos;
  if (!photos.length) return;

  const grid = A.modifyPage.photoGrid;
  const perPage = grid.cols * grid.rowsPerPage;
  const contentW = A.size[0] - A.margin * 2;
  const cellW = (contentW - grid.gap * (grid.cols - 1)) / grid.cols;
  const rowHeight = grid.boxHeight + grid.captionHeight + grid.rowGap;
  const title = "ภาพจุดชำรุดที่พบ";

  for (let start = 0; start < photos.length; start += perPage) {
    const page = startAttachmentPage(pdfDoc, font, start === 0 ? title : `${title} (ต่อ)`, subtitle);

    const chunk = photos.slice(start, start + perPage);
    for (let k = 0; k < chunk.length; k += 1) {
      const n = start + k;
      await drawPhotoCell(
        page,
        font,
        {
          x: A.margin + (k % grid.cols) * (cellW + grid.gap),
          top: A.contentTopY - Math.floor(k / grid.cols) * rowHeight,
          width: cellW,
          boxHeight: grid.boxHeight,
          captionHeight: grid.captionHeight,
          caption: `${n + 1}. ${chunk[k].file_title || "ไม่ระบุชื่อภาพ"}`,
        },
        chunk[k].file_path,
        loadImage,
      );
    }
  }
}

// ───────────────────────── ตัวหลัก ─────────────────────────
export async function generatePdf(inspectionId) {
  const data = await fetchReportData(inspectionId);
  const vehicle = data.detail.vehicle || {};

  const { bytes: formBytes } = await loadBytes(FORM_FILE);
  const pdfDoc = await PDFDocument.load(formBytes);
  pdfDoc.registerFontkit(fontkit);

  const { bytes: thaiFont } = await loadBytes(FONT_FILE);
  const font = await pdfDoc.embedFont(thaiFont, { subset: false });

  const issues = collectIssues(data.detail);

  drawFirstPage(pdfDoc.getPages()[0], font, data, issues);

  const id = vehicleIdentity(data.detail);
  const plate = `${id.plateNo || ""} ${id.province || ""}`.trim();
  const subtitle = `ทะเบียน ${plate} · เลข กฟผ. ${safe(id.assetNo)} · วันที่ตรวจ ${thaiDate(
    data.detail.inspection?.inspection_date,
  )}`;

  // แบบฟอร์มใหม่ไม่มีช่องรูปในหน้าแรกแล้ว รูปทั้งหมดไปอยู่หน้าแนบ
  const loadImage = createImageLoader(pdfDoc);

  // หน้าการดัดแปลงต้องอยู่ถัดจากหน้า 1 เพราะฟอร์มพิมพ์ว่า "ดูรายละเอียดในหน้าถัดไป"
  if (isModified(data.detail.inspection || {})) {
    await drawModifyPages(pdfDoc, font, data, subtitle, loadImage);
  }

  // หน้าตารางรายละเอียดข้อไม่ปกติถูกตัดออก เพราะหน้าแรกมีช่อง
  // "ข้อบกพร่องที่ตรวจพบ" รวมหมายเหตุทุกข้ออยู่แล้ว
  await drawPhotoPage(pdfDoc, font, data, subtitle, loadImage);
  await drawDefectPages(pdfDoc, font, data, subtitle, loadImage);

  const out = await pdfDoc.save();
  const plateTag = String(id.plateNo || vehicle.vehicle_id).replace(/\s+/g, "");
  const fileName = `vcr_${plateTag}_${inspectionId}.pdf`;
  const blob = new Blob([out], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);

  // เปิดพรีวิวในแท็บใหม่ ไม่โหลดลงเครื่องทันที
  // ผู้ใช้ดูก่อนแล้วกดเซฟ/พิมพ์เองจากตัวอ่าน PDF ของเบราว์เซอร์
  const tab = window.open(url, "_blank");

  if (tab) {
    // ปล่อย URL ช้าหน่อย ให้แท็บใหม่โหลดไฟล์เสร็จก่อน
    // ถ้าปล่อยทันทีแท็บจะขึ้นหน้าว่าง
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return { fileName, previewed: true };
  }

  // เบราว์เซอร์บล็อกป๊อปอัป ก็ถอยไปใช้วิธีโหลดลงเครื่องแทน ไม่ให้ผู้ใช้มือเปล่า
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { fileName, previewed: false };
}
