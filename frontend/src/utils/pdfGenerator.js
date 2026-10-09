// pdfGenerator.js
// เป็น helper ในการสร้างแบบฟอร์มผลลัพธ์ pdf
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import api from "@/services/api";
import defaultImage from "@/assets/no_image.jpg";
import { machineTemplates } from "./machineTemplates";

const fetchMachineDetail = async (machineId) => {
  try {
    const res = await api.get(`/detail/machine/${machineId}`);
    return res.data || {};
  } catch {
    return {};
  }
};

const fetchInspectionResult = async (inspection_id) => {
  try {
    const res = await api.get(`/inspection/result/${inspection_id}`);
    return res.data || [];
  } catch {
    return [];
  }
};

const fetchMachineImage = async (inspection_id) => {
  try {
    const res = await api.get(`/file/inspection/${inspection_id}`);
    return res.data || [];
  } catch {
    return [];
  }
};

async function loadBytes(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch failed: ${res.status} (${url})`);
  const contentType = (res.headers.get("Content-Type") || "").toLowerCase();
  const bytes = await res.arrayBuffer();
  return { bytes, contentType };
}

const looksLikePng = (s = "") =>
  s.toLowerCase().includes("image/png") || s.toLowerCase().endsWith(".png");

async function embedImageWithFallback(pdfDoc, url, fallbackUrl) {
  try {
    const { bytes, contentType } = await loadBytes(url);
    return looksLikePng(contentType || url)
      ? await pdfDoc.embedPng(bytes)
      : await pdfDoc.embedJpg(bytes);
  } catch {
    const { bytes, contentType } = await loadBytes(fallbackUrl);
    return looksLikePng(contentType || fallbackUrl)
      ? await pdfDoc.embedPng(bytes)
      : await pdfDoc.embedJpg(bytes);
  }
}

function fitIntoBox(imgW, imgH, boxW, boxH) {
  const r = Math.min(boxW / imgW, boxH / imgH);
  return { w: imgW * r, h: imgH * r };
}

const safeCaption = (s) => (s ?? "").toString().trim() || "ไม่ระบุ";

export async function generatePdf(machineId, inspection_id, typemachine) {
  const template = machineTemplates[typemachine];
  if (!template)
    throw new Error("Template not found for machine type " + typemachine);

  const [detail, inspectionData, imagesData] = await Promise.all([
    fetchMachineDetail(machineId),
    fetchInspectionResult(inspection_id),
    fetchMachineImage(inspection_id),
  ]);

  const detailSafe = detail || {};
  const inspectionSafe =
    Array.isArray(inspectionData) && inspectionData.length > 0
      ? inspectionData[0]
      : {};
  const imagesSafe = Array.isArray(imagesData) ? imagesData : [];

  const formRes = await fetch(template.formUrl);
  if (!formRes.ok) throw new Error(`Template not found: ${template.formUrl}`);
  const pdfBytes = await formRes.arrayBuffer();
  const pdfDoc = await PDFDocument.load(pdfBytes);
  pdfDoc.registerFontkit(fontkit);

  const fontBytes = await fetch("./fonts/THSarabunNew.ttf").then((r) =>
    r.arrayBuffer(),
  );
  const checkBytes = await fetch("./fonts/DejaVuSans.ttf").then((r) =>
    r.arrayBuffer(),
  );
  const customFont = await pdfDoc.embedFont(fontBytes);
  const checkFont = await pdfDoc.embedFont(checkBytes);

  // First Page
  const firstPage = pdfDoc.getPages()[0];
  const textSize = 12;
  const currentYear = new Date().getFullYear();
  const recvYear = parseInt((detailSafe.recvdd || "").slice(-4), 10);
  const serviceYear = isNaN(recvYear)
    ? "-"
    : Math.max(0, currentYear - recvYear + 543);

  const mapping = {
    egatnumber: "egatid",
    acq_date: "recvdd",
    license: "eqip_lic",
    Service_life: "recvdd",
    sub_type: "sub_type",
    place: "newdept",
    owner: "newdept",
    chasis_brand: "carr_body_mk_ml",
    chasis_no: "carr_body_chassis_nbr",
    engine_brand: "carr_eng_mk_ml",
    engine_no: "carr_eng_serial_nbr",
    chasis_pos: "carr_srl_pos",
    engine_pos: "carr_eng_srl_pos",
    spec_code: "speccode",
    equipment: "equip",
  };

  for (const [key, pos] of Object.entries(template.textPositions)) {
    const field = mapping[key];
    let value = "-";
    if (key === "Service_life")
      value = isNaN(recvYear) ? "-" : String(serviceYear);
    else value = detailSafe[field] || "-";
    firstPage.drawText(value, {
      x: pos.x,
      y: pos.y,
      size: textSize,
      font: customFont,
    });
  }

  // Results Data
  const resultData = Array.isArray(inspectionSafe.result)
    ? inspectionSafe.result
    : [];
  resultData.forEach((item, i) => {
    const y =
      template.inspectionFields.startY - i * template.inspectionFields.yOffset;
    firstPage.drawText(String(item.score_received ?? ""), {
      x: template.inspectionFields.startScoreX,
      y,
      size: textSize,
      font: customFont,
    });
    firstPage.drawText(String(item.remark || ""), {
      x: template.inspectionFields.startRemarkX,
      y,
      size: textSize,
      font: customFont,
    });
  });

  firstPage.drawText(String(inspectionSafe.summary_score ?? ""), {
    x: template.inspectionFields.summaryScore.x,
    y:
      template.inspectionFields.startY -
      resultData.length * template.inspectionFields.yOffset,
    size: textSize,
    font: customFont,
  });

  firstPage.drawText(String(inspectionSafe.currentresult ?? ""), {
    x: template.inspectionFields.result.x,
    y: template.inspectionFields.result.y,
    size: textSize,
    font: customFont,
  });

  // Wrap Text
  const wrapText = (text, maxW, font, size, maxLines, secondW) => {
    const words = (text || "").split(" ");
    const lines = [];
    let line = "";
    for (const w of words) {
      const test = line + (line ? " " : "") + w;
      const width = font.widthOfTextAtSize(test, size);
      const limit = lines.length === 1 ? secondW : maxW;
      if (width > limit) {
        if (lines.length + 1 === maxLines) {
          lines.push(line + " ...");
          return lines;
        }
        lines.push(line);
        line = w;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  };
  const general = inspectionSafe.general || "";
  const lines = wrapText(
    general,
    template.wrapTextConfig.maxWidthFirstLine,
    customFont,
    textSize,
    template.wrapTextConfig.maxLines,
    template.wrapTextConfig.maxWidthSecondLine,
  );
  let wrapY = template.wrapTextConfig.startY;
  const { initialX, indentOffset, lineHeight } = template.wrapTextConfig;
  lines.forEach((line, i) => {
    const x = i === 0 ? initialX : initialX - indentOffset;
    firstPage.drawText(line, {
      x: Math.max(x, 0),
      y: wrapY,
      size: textSize,
      font: customFont,
    });
    wrapY -= lineHeight;
  });

  const summaryResult = inspectionSafe.summary_result;
  if (summaryResult && template.checkmark[summaryResult]) {
    const { x, y } = template.checkmark[summaryResult];
    firstPage.drawText("✓", { x, y, size: textSize, font: checkFont });
  }

  firstPage.drawText(String(inspectionSafe.mile ?? ""), {
    x: template.mile.x,
    y: template.mile.y,
    size: textSize,
    font: customFont,
  });

  // Inspectors
  const inspectors = Array.isArray(inspectionSafe.inspector)
    ? inspectionSafe.inspector.sort((a, b) => a.order_approve - b.order_approve)
    : [];

  inspectors.forEach((ins, idx) => {
    const y = template.inspectorY - idx * template.inspectorYOffset;
    firstPage.drawText(String(ins.inspector_name || ""), {
      x: template.inspectorX.name,
      y,
      size: textSize,
      font: customFont,
    });

    const statusText =
      ins.status === 0 ? "รอลงนาม" : "ลงนามผ่านระบบอิเล็กทรอนิกส์";
    const statusTextSize = ins.status === 0 ? textSize : textSize - 2;
    const inspectorX =
      ins.status === 0
        ? template.inspectorX.status + 20
        : template.inspectorX.status;

    firstPage.drawText(statusText, {
      x: inspectorX,
      y,
      size: statusTextSize,
      font: customFont,
    });
    firstPage.drawText(String(ins.inspector_pos || ""), {
      x: template.inspectorX.pos,
      y,
      size: textSize,
      font: customFont,
    });
    firstPage.drawText(String(ins.inspector_tel || ""), {
      x: template.inspectorX.tel,
      y,
      size: textSize,
      font: customFont,
    });
  });

  // Date
  const rawDate = inspectionSafe.inspection_date;
  if (rawDate) {
    const [year, month, day] = rawDate.split("-");
    firstPage.drawText(`${day}/${month}/${parseInt(year) + 543}`, {
      x: template.datePosition.x,
      y: template.datePosition.y,
      size: textSize,
      font: customFont,
    });
  }

  // Preview Image
  const previewImage =
    imagesSafe.find((img) => img.file_index === 1) || imagesSafe[0];

  if (previewImage?.file_path) {
    try {
      const preview = await embedImageWithFallback(
        pdfDoc,
        `${api.defaults.baseURL}/${previewImage.file_path}`,
        defaultImage,
      );

      firstPage.drawImage(preview, {
        x: template.imagePreview.x,
        y: template.imagePreview.y,
        width: template.imagePreview.width,
        height: template.imagePreview.height,
      });
    } catch (err) {
      console.warn("⚠️ preview load failed:", err);
    }
  }

  // Second Page
  const secondPage = pdfDoc.addPage([595.28, 841.89]);
  const pageW = secondPage.getWidth();
  const pageH = secondPage.getHeight();
  secondPage.drawText("\u200B", { x: 5, y: 5, size: 1, font: customFont });

  const title = `รูปถ่ายเครื่องจักรกล หมายเลข กฟผ. ${detailSafe.egatid || ""} ${
    detailSafe.newdept || ""
  }`;
  const titleW = customFont.widthOfTextAtSize(title, 18);
  secondPage.drawText(title, {
    x: (pageW - titleW) / 2,
    y: pageH - 60,
    size: 18,
    font: customFont,
  });

  let headerBottomY = pageH - 100;
  if (rawDate) {
    const [y, m, d] = rawDate.split("-");
    const thaiMonths = [
      "มกราคม",
      "กุมภาพันธ์",
      "มีนาคม",
      "เมษายน",
      "พฤษภาคม",
      "มิถุนายน",
      "กรกฎาคม",
      "สิงหาคม",
      "กันยายน",
      "ตุลาคม",
      "พฤศจิกายน",
      "ธันวาคม",
    ];
    const sub = `วันที่ตรวจสภาพ ${parseInt(d)} ${thaiMonths[parseInt(m) - 1]} ${
      parseInt(y) + 543
    }`;
    const subW = customFont.widthOfTextAtSize(sub, 14);
    secondPage.drawText(sub, {
      x: (pageW - subW) / 2,
      y: pageH - 80,
      size: 14,
      font: customFont,
    });
    headerBottomY = pageH - 120;
  }

  const margin = 36,
    cols = 2,
    rows = 3,
    gutterX = 16,
    gutterY = 18,
    framePad = 8;
  const contentW = pageW - margin * 2,
    contentH = headerBottomY - margin;
  const cellW = (contentW - gutterX * (cols - 1)) / cols;
  const cellH = (contentH - gutterY * (rows - 1)) / rows;
  const maxSlots = rows * cols;

  const imageSlots = Array.from({ length: 6 }, () => null);

  imagesSafe.forEach((img) => {
    const idx = img.file_index - 1;

    if (idx >= 0 && idx < imageSlots.length) {
      imageSlots[idx] = img;
    }
  });

  for (let i = 0; i < maxSlots; i++) {
    try {
      const r = Math.floor(i / cols),
        c = i % cols;
      const cellX = margin + c * (cellW + gutterX);
      const cellY = headerBottomY - r * (cellH + gutterY) - cellH;

      secondPage.drawRectangle({
        x: cellX,
        y: cellY,
        width: cellW,
        height: cellH,
        borderColor: rgb(0, 0, 0),
        borderWidth: 1,
      });

      const imgBoxX = cellX + framePad,
        imgBoxY = cellY + framePad;
      const imgBoxW = cellW - framePad * 2,
        imgBoxH = cellH - framePad * 2;

      const meta = imageSlots[i];
      const imgUrl = meta
        ? `${api.defaults.baseURL}/${meta.file_path}`
        : defaultImage;
      const image = await embedImageWithFallback(pdfDoc, imgUrl, defaultImage);
      const dims = fitIntoBox(image.width, image.height, imgBoxW, imgBoxH);
      const imgX = imgBoxX + (imgBoxW - dims.w) / 2,
        imgY = imgBoxY + (imgBoxH - dims.h) / 2;

      secondPage.drawImage(image, {
        x: imgX,
        y: imgY,
        width: dims.w,
        height: dims.h,
      });

      const caption = safeCaption(meta?.file_title);
      const capSize = 12,
        capW = customFont.widthOfTextAtSize(caption, capSize);
      const overlayH = 22,
        overlayY = imgY;
      secondPage.drawRectangle({
        x: imgX,
        y: overlayY,
        width: dims.w,
        height: overlayH,
        color: rgb(1, 1, 1),
        opacity: 0.85,
      });
      secondPage.drawText(caption, {
        x: imgX + Math.max((dims.w - capW) / 2, 4),
        y: overlayY + 4,
        size: capSize,
        font: customFont,
        color: rgb(0, 0, 0),
      });
    } catch (err) {
      console.error("page2 image error", err);
    }
  }

  // Save
  try {
    const out = await pdfDoc.save();
    const blob = new Blob([out], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const tab = window.open("", "_blank");
    if (tab && !tab.closed) tab.location.href = url;
    else {
      const a = document.createElement("a");
      a.href = url;
      a.download = `inspection_${machineId}_${inspection_id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  } catch (err) {
    console.error("Error saving PDF:", err);
  }
}
