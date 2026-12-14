// ออกรายงานผลตรวจสภาพเป็นไฟล์ Excel
//
// หลักการจัดไฟล์: 1 แถว = 1 คันที่ตรวจเสร็จ, 1 คอลัมน์ = 1 ข้อมูล
// ห้าม merge cell และห้ามหัวตารางสองชั้น ไม่งั้น AutoFilter กับ PivotTable ใช้ไม่ได้
// ซึ่งเป็นเหตุผลเดียวที่เลือก Excel แทน PDF
//
// ตัวเลขลงเป็นตัวเลขจริง ไม่ใช่ข้อความ แล้วจัดรูปแบบแสดงผลให้
// เพื่อให้กรองช่วงตัวเลขและคำนวณต่อได้
const ExcelJS = require("exceljs");
const { ChkOrganize } = require("../models");
const { buildReport } = require("../services/inspectionReport");

// ชื่อหมวดที่หน่วยงานตรวจเอง 4 หมวด (คะแนนหมวดละ 10)
const CHECKLIST_HEADERS = [
  "คะแนนตัวถังและโครงยานพาหนะ",
  "คะแนนช่วงล่างและระบบส่งกำลัง",
  "คะแนนเครื่องยนต์/มอเตอร์ไฟฟ้า",
  "คะแนนอุปกรณ์ประกอบทั่วไป",
];

const SCORE_FORMAT = "0.00";
const INT_FORMAT = "#,##0";

// นิยามคอลัมน์ชีต 1 เก็บไว้ที่เดียว ทั้งหัวตารางและการใส่ค่าใช้ชุดนี้ร่วมกัน
const SUMMARY_COLUMNS = [
  { header: "ลำดับ", key: "seq", width: 7 },
  { header: "ปี", key: "year", width: 7 },
  { header: "ฝ่าย", key: "orgName", width: 26 },
  { header: "กอง", key: "division", width: 14 },
  { header: "แผนก", key: "section", width: 14 },
  { header: "เลขครุภัณฑ์ (กฟผ.)", key: "assetNo", width: 18 },
  { header: "หมายเลขทะเบียน", key: "plateNo", width: 15 },
  { header: "จังหวัด", key: "plateProvince", width: 14 },
  { header: "ยี่ห้อ", key: "brand", width: 14 },
  { header: "ประเภทยานพาหนะ", key: "vehicleType", width: 18 },
  { header: "สี", key: "color", width: 10 },
  { header: "แบบตรวจ", key: "formTitle", width: 30 },
  { header: "วันเริ่มใช้งาน", key: "firstUseDate", width: 13 },
  { header: "อายุยานพาหนะ (ปี)", key: "ageYears", width: 15, numFmt: INT_FORMAT },
  { header: "อายุยานพาหนะ (เดือน)", key: "ageMonths", width: 15, numFmt: INT_FORMAT },
  { header: "เลขไมล์ (กม.)", key: "mile", width: 13, numFmt: INT_FORMAT },
  { header: "วันที่ตรวจ", key: "inspectionDate", width: 12 },
  { header: "คะแนนอายุ/ระยะทาง", key: "ageMileScore", width: 17, numFmt: SCORE_FORMAT },
  { header: "ต้องตรวจ ตรอ.", key: "torRequired", width: 13 },
  { header: "ผล ตรอ.", key: "torResult", width: 18 },
  { header: "คะแนน ตรอ.", key: "torScore", width: 12, numFmt: SCORE_FORMAT },
  ...CHECKLIST_HEADERS.map((header, i) => ({
    header, key: `checklist${i}`, width: 17, numFmt: SCORE_FORMAT,
  })),
  { header: "คะแนนรวม", key: "total", width: 11, numFmt: SCORE_FORMAT },
  { header: "คะแนนเต็ม", key: "totalMax", width: 10, numFmt: INT_FORMAT },
  { header: "เกณฑ์ผ่าน", key: "threshold", width: 10, numFmt: INT_FORMAT },
  { header: "ผล", key: "verdict", width: 10 },
  { header: "จำนวนข้อบกพร่อง", key: "defectCount", width: 15, numFmt: INT_FORMAT },
  { header: "ข้อบกพร่องที่พบ", key: "defectText", width: 60 },
  // งานแบบเดิม 3 คน ใส่ชื่อตามลำดับ 1-3 ลงคอลัมน์เดียวกัน
  { header: "ผู้ลงนาม", key: "signer1", width: 22 },
  { header: "ผู้อนุมัติ 1", key: "signer2", width: 22 },
  { header: "ผู้อนุมัติ 2", key: "signer3", width: 22 },
  { header: "วันที่อนุมัติครบ", key: "signedAt", width: 14 },
];

const DEFECT_COLUMNS = [
  { header: "ปี", key: "year", width: 7 },
  { header: "ฝ่าย", key: "org", width: 14 },
  { header: "เลขครุภัณฑ์ (กฟผ.)", key: "assetNo", width: 18 },
  { header: "หมายเลขทะเบียน", key: "plate", width: 15 },
  { header: "หมวดการตรวจ", key: "section", width: 28 },
  { header: "ข้อที่ไม่ปกติ", key: "subitem", width: 32 },
  { header: "หมายเหตุ", key: "remark", width: 45 },
];

function styleHeader(sheet, columnCount) {
  const head = sheet.getRow(1);
  head.font = { bold: true, size: 11 };
  head.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  head.height = 32;
  for (let c = 1; c <= columnCount; c += 1) {
    head.getCell(c).fill = {
      type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF7" },
    };
    head.getCell(c).border = {
      top: { style: "thin" }, left: { style: "thin" },
      bottom: { style: "thin" }, right: { style: "thin" },
    };
  }
  // ตรึงหัวตาราง + เปิดลูกศรกรองให้คนที่เปิดไฟล์ซอยดูข้อมูลเองได้
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columnCount },
  };
}

function buildWorkbook({ summary, defects }, meta) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ระบบตรวจสภาพยานพาหนะ กฟผ.";
  wb.created = new Date();

  // ── ชีต 1: สรุปรายคัน ──
  const s1 = wb.addWorksheet("สรุปรายคัน", {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  s1.columns = SUMMARY_COLUMNS.map(({ header, key, width }) => ({ header, key, width }));

  summary.forEach((row) => {
    s1.addRow({
      ...row,
      // แตกอาเรย์คะแนน 4 หมวดออกเป็นคอลัมน์ละค่า
      ...Object.fromEntries(row.checklistScores.map((v, i) => [`checklist${i}`, v])),
    });
  });

  SUMMARY_COLUMNS.forEach((col, i) => {
    if (col.numFmt) s1.getColumn(i + 1).numFmt = col.numFmt;
  });
  s1.getColumn("defectText").alignment = { wrapText: true, vertical: "top" };
  styleHeader(s1, SUMMARY_COLUMNS.length);

  // ── ชีต 2: ข้อบกพร่องรายข้อ ──
  // ตอบคำถามที่ชีต 1 ตอบไม่ได้ เช่น "ปีนี้ยางเสื่อมกี่คัน" กรองคอลัมน์เดียวรู้เลย
  const s2 = wb.addWorksheet("ข้อบกพร่องรายข้อ");
  s2.columns = DEFECT_COLUMNS.map(({ header, key, width }) => ({ header, key, width }));
  defects.forEach((row) => s2.addRow(row));
  s2.getColumn("remark").alignment = { wrapText: true, vertical: "top" };
  styleHeader(s2, DEFECT_COLUMNS.length);

  // ── ชีต 3: ข้อมูลการออกรายงาน ──
  // ไฟล์ Excel มักถูกส่งต่อทางอีเมล ต้องสาวกลับได้ว่าเป็นข้อมูลของเมื่อไร
  // แยกเป็นชีตของตัวเอง ไม่ใส่หัวชีต 1 เพราะจะทำให้หัวตารางไม่อยู่แถว 1
  const s3 = wb.addWorksheet("ข้อมูลการออกรายงาน");
  s3.columns = [{ width: 24 }, { width: 50 }];
  [
    ["รายงาน", "ผลการตรวจสภาพยานพาหนะ"],
    ["ปีของแผนตรวจ", String(meta.year)],
    ["ฝ่าย", meta.orgLabel],
    ["ผลการตรวจ", meta.verdictLabel],
    ["เงื่อนไข", "เฉพาะรอบตรวจที่อนุมัติครบและปิดงานแล้ว (สถานะเสร็จสิ้น)"],
    ["จำนวนรายการ", `${summary.length} คัน`],
    ["จำนวนข้อบกพร่อง", `${defects.length} ข้อ`],
    ["ออกรายงานเมื่อ", meta.generatedAt],
    ["ผู้ออกรายงาน", meta.generatedBy],
  ].forEach(([k, v]) => {
    const row = s3.addRow([k, v]);
    row.getCell(1).font = { bold: true };
  });

  return wb;
}

// GET /reports/inspections/excel?year=&orgid=&verdict=
exports.inspectionsExcel = async (req, res) => {
  try {
    const year = Number(req.query.year);
    if (!Number.isInteger(year) || year < 2500 || year > 2700) {
      return res.status(400).json({ message: "ต้องระบุปีของแผนตรวจให้ถูกต้อง" });
    }

    const orgid = String(req.query.orgid || "").trim();
    const verdict = String(req.query.verdict || "").trim();
    if (verdict && verdict !== "pass" && verdict !== "unfit") {
      return res.status(400).json({ message: "ตัวกรองผลการตรวจไม่ถูกต้อง" });
    }

    let orgLabel = "ทุกฝ่าย";
    if (orgid) {
      const org = await ChkOrganize.findByPk(orgid);
      if (!org) return res.status(404).json({ message: "ไม่พบฝ่ายที่เลือก" });
      orgLabel = org.name || orgid;
    }

    const data = await buildReport({ year, orgid, verdict });

    if (!data.summary.length) {
      return res.status(404).json({
        message: "ไม่พบผลการตรวจที่ตรงกับเงื่อนไข (นับเฉพาะรอบที่อนุมัติครบแล้ว)",
        code: "EMPTY",
      });
    }

    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const wb = buildWorkbook(data, {
      year,
      orgLabel,
      verdictLabel: verdict === "pass" ? "ผ่านเกณฑ์" : verdict === "unfit" ? "ไม่ผ่านเกณฑ์" : "ทั้งหมด",
      generatedAt:
        `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear() + 543} ` +
        `${pad(now.getHours())}:${pad(now.getMinutes())}`,
      generatedBy: `${req.user.name || "-"} (${req.user.usercode})`,
    });

    // ชื่อไฟล์เป็นอักษรอังกฤษ/ตัวเลข กัน header เพี้ยนในเบราว์เซอร์เก่า
    const fileName = `vehicle_inspection_report_${year}${orgid ? `_${orgid}` : ""}.xlsx`;
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

    await wb.xlsx.write(res);
    return res.end();
  } catch (error) {
    console.error("inspectionsExcel error:", error);
    // ส่ง header ไปแล้วจะแก้เป็น json ไม่ได้ ต้องตัดสายทิ้ง
    if (res.headersSent) return res.end();
    return res.status(500).json({ message: "ออกรายงานไม่สำเร็จ" });
  }
};
