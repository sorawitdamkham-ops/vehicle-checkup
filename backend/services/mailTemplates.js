// เนื้อหาอีเมลแจ้งเตือนการลงนามและการอนุมัติ (ขั้นตอนใหม่ migration 021)
//
//   signerTurn()                -> ถึงคิวลงนาม                 (ถึงผู้ลงนาม ตอนระบุชื่อ)
//   signerTurn({isReturned})    -> ถึงคิวลงนามอีกครั้ง         (ถึงผู้ลงนาม หลังผู้ตรวจส่งผลใหม่)
//   approvalRequest()           -> มีงานรออนุมัติ              (ถึง superadmin ทุกคน หลังผู้ลงนามลงนาม)
//   inspectionApproved()        -> ผ่านการอนุมัติจาก กพน-ห.   (ถึงผู้ลงนาม เมื่ออนุมัติครบ)
//   inspectionReturned()        -> ผลตรวจถูกส่งกลับให้แก้ไข     (ถึงผู้ตรวจและผู้ลงนาม)
//   signerAssigned()            -> คุณมีชื่อเป็นผู้ลงนาม        (ใช้กับขั้นตอนเดิม 3 คนเท่านั้น)
//
// signerTurn ใช้เทมเพลตเดียวทั้งครั้งแรกและหลังตีกลับ เพราะเนื้อหาหลักเหมือนกันหมด
// ต่างแค่กล่องเตือนที่เพิ่มเข้ามา ถ้าแยกเป็นคนละไฟล์จะต้องแก้ถ้อยคำสองที่ทุกครั้ง
//
// ส่งทั้ง text และ html เสมอ เผื่อโปรแกรมอ่านเมลที่ไม่รองรับ HTML

// ป้ายบทบาทของขั้นตอนเดิม (ลงนาม 3 คนตามลำดับ)
const ROLE_LABEL = {
  1: "ผู้ตรวจสภาพยานพาหนะ",
  2: "ผู้ตรวจสอบ (ตัวแทนหน่วยงานเจ้าของยานพาหนะ)",
  3: "ผู้รับรองผล (กพน-ห.)",
};

// ป้ายบทบาทของขั้นตอนใหม่ ตรงกับ frontend/src/utils/signerRoles.js
const SIGNER_LABEL = "ผู้ตรวจ/ผู้แทนหน่วยงานเจ้าของยานพาหนะ";
const APPROVER_LABEL = "ผู้อนุมัติจาก กพน-ห.";

const roleOf = (s) => {
  if (s.role === "approve") return APPROVER_LABEL;
  if (s.role === "sign") return SIGNER_LABEL;
  return ROLE_LABEL[s.order_approve] || "ผู้ลงนาม";
};

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const dash = (v) => (v === null || v === undefined || v === "" ? "-" : String(v));

// 2026-05-12 -> 12/05/2569
function thaiDate(value) {
  if (!value) return "-";
  const iso = String(value).slice(0, 10);
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return "-";
  return `${d}/${m}/${Number(y) + 543}`;
}

const score = (n) =>
  n === null || n === undefined ? "-" : Number(n).toFixed(2).replace(/\.00$/, "");

function plateOf(vehicle) {
  return [vehicle.plate_no, vehicle.plate_province].filter(Boolean).join(" ") || "-";
}

// ───────────────────────── ชิ้นส่วนที่ใช้ร่วมกัน ─────────────────────────

function vehicleLines(ctx) {
  const { vehicle, inspection, result } = ctx;
  const verdict = result.is_unfit === null || result.is_unfit === undefined
    ? "ยังสรุปไม่ได้"
    : result.is_unfit ? "ไม่ผ่านเกณฑ์" : "ผ่านเกณฑ์";

  return [
    ["ทะเบียน", plateOf(vehicle)],
    ["หมายเลข กฟผ.", dash(vehicle.asset_no)],
    ["ยี่ห้อ", dash(vehicle.brand)],
    // หน่วยงานจริงของยานพาหนะคู่กับฝ่าย แบบเดียวกับใบรายงาน PDF (ค่าที่จดไว้ตอนส่งผล services/signerNotify.js)
    ["หน่วยงานเจ้าของยานพาหนะ", dash(vehicle.unitLabel)],
    ["ฝ่าย", dash(vehicle.orgLabel)],
    ["วันที่ตรวจ", thaiDate(inspection.inspection_date)],
    // คะแนนสรุปถูกเขียนตอนปิดงานเท่านั้น ก่อนหน้านั้นยังไม่มีคะแนนที่เป็นทางการ
    // จึงไม่แสดงผลผ่าน/ไม่ผ่านคู่กับคะแนนว่าง ซึ่งจะอ่านแล้วเข้าใจผิด
    result.total === null || result.total === undefined
      ? ["คะแนนรวม", "ยังไม่ปิดงาน (ดูคะแนนล่าสุดในระบบ)"]
      : ["คะแนนรวม", `${score(result.total)} / ${dash(result.total_max)}  (${verdict})`],
  ];
}

// ตารางผู้ลงนามและผู้อนุมัติ ช่องผู้อนุมัติที่ยังไม่มีคนกด แสดงเป็น "รออนุมัติ"
function signerLines(ctx) {
  const rows = (ctx.signers || []).map((s) => {
    const mark = !s.signed ? "รอลงนาม" : s.role === "approve" ? "อนุมัติแล้ว" : "ลงนามแล้ว";
    const label = s.role === "legacy" || !s.role ? `${s.order_approve}. ${roleOf(s)}` : roleOf(s);
    return [label, `${dash(s.name)} (${mark})`];
  });

  if (!ctx.legacy && rows.length) {
    const missing = Math.max(0, (ctx.approvalsRequired || 0) - (ctx.approvalsDone || 0));
    for (let i = 0; i < missing; i += 1) rows.push([APPROVER_LABEL, "รออนุมัติ"]);
  }
  return rows;
}

const SIGNERS_HEADING = "ผู้ลงนามและผู้อนุมัติ";

function textBlock(pairs) {
  const width = Math.max(...pairs.map(([k]) => k.length));
  return pairs.map(([k, v]) => `  ${k.padEnd(width)}  ${v}`).join("\n");
}

function htmlTable(pairs) {
  const rows = pairs.map(([k, v]) => `
      <tr>
        <td style="padding:6px 14px 6px 0;color:#555;vertical-align:top;white-space:nowrap">${esc(k)}</td>
        <td style="padding:6px 0;color:#111;font-weight:500">${esc(v)}</td>
      </tr>`).join("");
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:15px">${rows}</table>`;
}

// รายชื่อผู้ลงนามและผู้อนุมัติ: บทบาทบรรทัดบน (ตัวเล็กสีเทา) ชื่อและสถานะบรรทัดล่าง
// ไม่วางซ้ายขวาแบบ htmlTable เพราะป้าย "ผู้ตรวจ/ผู้แทนหน่วยงานเจ้าของยานพาหนะ" ยาวมาก
// บนจอมือถือจะดันช่องชื่อจนเหลือบรรทัดละ 2-3 ตัวอักษร (โปรแกรมอ่านเมลหลายตัวไม่รองรับ media query จึงจัดแบบเดียวทุกจอ)
function htmlPeople(pairs) {
  const rows = pairs.map(([role, who]) => `
      <div style="padding:6px 0;border-bottom:1px solid #f0f0f0">
        <div style="color:#555;font-size:13px">${esc(role)}</div>
        <div style="color:#111;font-weight:500;font-size:15px">${esc(who)}</div>
      </div>`).join("");
  return `<div>${rows}</div>`;
}

function htmlShell({ title, noticeHtml, bodyHtml, link, linkLabel = "เปิดหน้าลงนาม" }) {
  return `<!doctype html>
<html lang="th">
<body style="margin:0;padding:24px;background:#f4f5f7;font-family:'Segoe UI',Tahoma,sans-serif;color:#111">
  <div style="max-width:620px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e3e5e8">
    <div style="background:#15803d;color:#fff;padding:18px 24px">
      <div style="font-size:13px;opacity:.85">ระบบตรวจสภาพยานพาหนะ กฟผ.</div>
      <div style="font-size:20px;font-weight:600;margin-top:2px">${esc(title)}</div>
    </div>
    <div style="padding:24px">
      ${noticeHtml || ""}
      ${bodyHtml}
      ${link ? `
      <div style="margin:26px 0 8px">
        <a href="${esc(link)}"
           style="display:inline-block;background:#15803d;color:#fff;text-decoration:none;
                  padding:12px 26px;border-radius:6px;font-weight:600;font-size:15px">
          ${esc(linkLabel)}
        </a>
      </div>
      <div style="font-size:12px;color:#777;word-break:break-all">
        หรือคัดลอกลิงก์นี้ไปเปิดในเบราว์เซอร์: ${esc(link)}
      </div>` : ""}
    </div>
    <div style="background:#fafafa;border-top:1px solid #eee;padding:14px 24px;font-size:12px;color:#888">
      อีเมลฉบับนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ
    </div>
  </div>
</body>
</html>`;
}

function assignedByLine(ctx) {
  if (!ctx.assignedBy) return null;
  const who = ctx.assignedBy.usercode
    ? `${dash(ctx.assignedBy.name)} (รหัส ${ctx.assignedBy.usercode})`
    : dash(ctx.assignedBy.name);
  return ["ผู้กรอกรายชื่อผู้ลงนาม", who];
}

// ───────────────────────── แบบที่ 1: มีชื่อเป็นผู้ลงนาม ─────────────────────────

function signerAssigned(ctx) {
  const { recipient, vehicle } = ctx;
  const role = ROLE_LABEL[recipient.order_approve] || "ผู้ลงนาม";
  const subject = `[ตรวจสภาพยานพาหนะ] คุณมีชื่อเป็นผู้ลงนาม ทะเบียน ${plateOf(vehicle)}`;

  const info = vehicleLines(ctx);
  const by = assignedByLine(ctx);
  if (by) info.push(by);

  const intro = `เรียน ${dash(recipient.name)}`;
  const lead = `คุณถูกระบุให้เป็น "${role}" ลำดับที่ ${recipient.order_approve} `
    + `ของผลการตรวจสภาพยานพาหนะรายการนี้`;
  const note = "ขณะนี้ยังไม่ถึงคิวของคุณ ระบบจะส่งอีเมลแจ้งอีกครั้งเมื่อถึงลำดับที่คุณต้องลงนาม "
    + "แจ้งล่วงหน้าเพื่อให้เตรียมตัวไว้";

  const text = [
    intro, "",
    lead, "",
    "รายละเอียดยานพาหนะ",
    textBlock(info), "",
    "ลำดับผู้ลงนาม",
    textBlock(signerLines(ctx)), "",
    note, "",
    "หากคุณไม่ได้เกี่ยวข้องกับรายการนี้ กรุณาแจ้งผู้กรอกรายชื่อข้างต้น", "",
    "-- อีเมลฉบับนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ --",
  ].join("\n");

  const html = htmlShell({
    title: "คุณมีชื่อเป็นผู้ลงนาม",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:15px">เรียน <b>${esc(dash(recipient.name))}</b></p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6">
        คุณถูกระบุให้เป็น <b>${esc(role)}</b> ลำดับที่ ${recipient.order_approve}
        ของผลการตรวจสภาพยานพาหนะรายการนี้
      </p>
      <div style="font-weight:600;margin:0 0 8px">รายละเอียดยานพาหนะ</div>
      ${htmlTable(info)}
      <div style="font-weight:600;margin:20px 0 8px">ลำดับผู้ลงนาม</div>
      ${htmlPeople(signerLines(ctx))}
      <div style="margin-top:20px;padding:12px 14px;background:#eff6ff;border-left:4px solid #3b82f6;
                  font-size:14px;line-height:1.6;color:#1e3a5f">
        ${esc(note)}
      </div>
      <p style="margin:18px 0 0;font-size:13px;color:#777;line-height:1.6">
        หากคุณไม่ได้เกี่ยวข้องกับรายการนี้ กรุณาแจ้งผู้กรอกรายชื่อข้างต้น
      </p>`,
  });

  return { subject, text, html };
}

// ───────────────────────── แบบที่ 2 และ 3: ถึงคิวลงนาม ─────────────────────────

function signerTurn(ctx) {
  const { recipient, vehicle, inspection, link, isReturned } = ctx;
  const role = roleOf(recipient);
  const round = inspection.return_count || 0;

  const subject = isReturned
    ? `[ตรวจสภาพยานพาหนะ] ถึงคิวลงนามอีกครั้ง (แก้ไขแล้ว) ทะเบียน ${plateOf(vehicle)}`
    : `[ตรวจสภาพยานพาหนะ] ถึงคิวลงนามของคุณ ทะเบียน ${plateOf(vehicle)}`;

  const info = vehicleLines(ctx);
  const by = assignedByLine(ctx);
  if (by) info.push(by);

  // กล่องเตือนกรณีถูกตีกลับ ต้องบอกให้ครบ 3 อย่าง
  // ไม่งั้นคนที่เคยลงนามรอบก่อนจะงงว่า "ก็เซ็นไปแล้วนี่"
  const noticeLines = [
    `ผลการตรวจนี้เคยถูกส่งกลับให้แก้ไข (รอบแก้ไขที่ ${round}) และผู้ตรวจได้แก้ไขแล้ว`,
    "การลงนามและการอนุมัติเดิมถูกล้างทั้งหมด จึงต้องลงนามใหม่ และ กพน-ห. ต้องอนุมัติใหม่",
    "คะแนนอาจเปลี่ยนจากครั้งก่อน กรุณาตรวจสอบผลก่อนลงนาม",
  ];
  const noticeText = isReturned ? noticeLines.join("\n") : null;

  // null = บรรทัดที่ตัดทิ้ง, "" = บรรทัดว่างที่ตั้งใจให้มี
  // ถ้ากรอง "" ออกด้วย ข้อความจะติดกันเป็นพืดอ่านยาก
  const text = [
    `เรียน ${dash(recipient.name)}`, "",
    noticeText ? `[แจ้งให้ทราบ]\n${noticeText}` : null,
    noticeText ? "" : null,
    `ขณะนี้ถึงคิวลงนามของคุณ ในฐานะ "${role}"`,
    "เมื่อลงนามแล้ว งานจะถูกส่งต่อให้ กพน-ห. อนุมัติ", "",
    "รายละเอียดยานพาหนะ",
    textBlock(info), "",
    SIGNERS_HEADING,
    textBlock(signerLines(ctx)), "",
    link ? `เปิดหน้าลงนามที่ลิงก์นี้\n${link}` : null,
    link ? "" : null,
    "-- อีเมลฉบับนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ --",
  ].filter((x) => x !== null).join("\n");

  const noticeHtml = noticeText
    ? `<div style="margin:0 0 18px;padding:12px 14px;background:#fff7ed;border-left:4px solid #f59e0b;
                   font-size:14px;line-height:1.7;color:#7c2d12">
         <b>แจ้งให้ทราบ</b><br>
         ${noticeLines.map(esc).join("<br>")}
       </div>`
    : "";

  const html = htmlShell({
    title: isReturned ? "ถึงคิวลงนามอีกครั้ง (แก้ไขแล้ว)" : "ถึงคิวลงนามของคุณ",
    noticeHtml,
    link,
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:15px">เรียน <b>${esc(dash(recipient.name))}</b></p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6">
        ขณะนี้ถึงคิวลงนามของคุณ ในฐานะ <b>${esc(role)}</b><br>
        เมื่อลงนามแล้ว งานจะถูกส่งต่อให้ กพน-ห. อนุมัติ
      </p>
      <div style="font-weight:600;margin:0 0 8px">รายละเอียดยานพาหนะ</div>
      ${htmlTable(info)}
      <div style="font-weight:600;margin:20px 0 8px">${SIGNERS_HEADING}</div>
      ${htmlPeople(signerLines(ctx))}`,
  });

  return { subject, text, html };
}

// ───────────────────────── มีงานรออนุมัติ (ถึง superadmin ทุกคน) ─────────────────────────
//
// ส่งให้ superadmin ทุกคนพร้อมกัน แล้วให้ตกลงกันเองว่าใคร 2 คนจะเป็นผู้อนุมัติ
// ระบบไม่ได้ระบุตัวผู้อนุมัติล่วงหน้า จึงต้องบอกในเมลว่าถ้ามีคนอนุมัติครบแล้วก็ไม่ต้องทำอะไร

function approvalRequest(ctx) {
  const { recipient, vehicle, link } = ctx;
  const subject = `[ตรวจสภาพยานพาหนะ] มีงานรออนุมัติ ทะเบียน ${plateOf(vehicle)}`;

  const info = vehicleLines(ctx);
  const lead = "ผู้ลงนามได้ลงนามผลการตรวจสภาพยานพาหนะรายการนี้แล้ว "
    + `ขณะนี้รอการอนุมัติจาก กพน-ห. ${ctx.approvalsRequired} คน`;
  const note = "ผู้ดูแลระบบคนใดก็อนุมัติได้ และไม่มีลำดับ ก่อนอนุมัติตรวจสอบผลได้ หรือตีกลับให้ผู้ตรวจแก้ไข "
    + "หากเปิดลิงก์แล้วพบว่าอนุมัติครบแล้ว ไม่ต้องดำเนินการใด ๆ";

  const text = [
    `เรียน ${dash(recipient.name)}`, "",
    lead, "",
    "รายละเอียดยานพาหนะ",
    textBlock(info), "",
    SIGNERS_HEADING,
    textBlock(signerLines(ctx)), "",
    note, "",
    link ? `เปิดหน้าอนุมัติที่ลิงก์นี้\n${link}` : null,
    link ? "" : null,
    "-- อีเมลฉบับนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ --",
  ].filter((x) => x !== null).join("\n");

  const html = htmlShell({
    title: "มีงานรออนุมัติ",
    link,
    linkLabel: "เปิดหน้าอนุมัติ",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:15px">เรียน <b>${esc(dash(recipient.name))}</b></p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6">${esc(lead)}</p>
      <div style="font-weight:600;margin:0 0 8px">รายละเอียดยานพาหนะ</div>
      ${htmlTable(info)}
      <div style="font-weight:600;margin:20px 0 8px">${SIGNERS_HEADING}</div>
      ${htmlPeople(signerLines(ctx))}
      <div style="margin-top:20px;padding:12px 14px;background:#eff6ff;border-left:4px solid #3b82f6;
                  font-size:14px;line-height:1.6;color:#1e3a5f">${esc(note)}</div>`,
  });

  return { subject, text, html };
}

// ───────────────────────── ผ่านการอนุมัติแล้ว (ถึงผู้ลงนาม) ─────────────────────────
//
// แจ้งผู้ลงนามว่างานที่ตนลงนามไปถึงขั้นสุดท้ายแล้ว ไม่ต้องเข้าระบบมาเปิดดูเอง

function inspectionApproved(ctx) {
  const { recipient, vehicle, link } = ctx;
  const subject = `[ตรวจสภาพยานพาหนะ] ผลตรวจผ่านการอนุมัติจาก กพน-ห. แล้ว ทะเบียน ${plateOf(vehicle)}`;

  const info = vehicleLines(ctx);
  const lead = "ผลการตรวจสภาพยานพาหนะที่คุณลงนามไว้ ได้รับการอนุมัติจาก กพน-ห. ครบแล้ว และปิดงานเรียบร้อย";
  const note = "ไม่ต้องดำเนินการใด ๆ เพิ่มเติม ดูใบรายงานผลได้จากเมนูรายงานในระบบ";

  const text = [
    `เรียน ${dash(recipient.name)}`, "",
    lead, "",
    "รายละเอียดยานพาหนะ",
    textBlock(info), "",
    SIGNERS_HEADING,
    textBlock(signerLines(ctx)), "",
    note, "",
    link ? `ดูรายละเอียดที่ลิงก์นี้\n${link}` : null,
    link ? "" : null,
    "-- อีเมลฉบับนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ --",
  ].filter((x) => x !== null).join("\n");

  const html = htmlShell({
    title: "ผ่านการอนุมัติจาก กพน-ห. แล้ว",
    link,
    linkLabel: "ดูรายละเอียด",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:15px">เรียน <b>${esc(dash(recipient.name))}</b></p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6">${esc(lead)}</p>
      <div style="font-weight:600;margin:0 0 8px">รายละเอียดยานพาหนะ</div>
      ${htmlTable(info)}
      <div style="font-weight:600;margin:20px 0 8px">${SIGNERS_HEADING}</div>
      ${htmlPeople(signerLines(ctx))}
      <div style="margin-top:20px;padding:12px 14px;background:#f0fdf4;border-left:4px solid #16a34a;
                  font-size:14px;line-height:1.6;color:#14532d">${esc(note)}</div>`,
  });

  return { subject, text, html };
}

// ───────────────────────── OTP ลืมรหัสผ่าน ─────────────────────────

function passwordResetOtp({ name, code, expireMinutes, maxAttempts }) {
  const subject = `[ตรวจสภาพยานพาหนะ] รหัส OTP สำหรับสร้างหรือตั้งรหัสผ่านใหม่: ${code}`;

  const warn = [
    `รหัสนี้ใช้ได้ภายใน ${expireMinutes} นาที และใช้ได้ครั้งเดียว`,
    `กรอกผิดเกิน ${maxAttempts} ครั้ง ต้องขอรหัสใหม่`,
    "ห้ามบอกรหัสนี้กับผู้อื่น เจ้าหน้าที่จะไม่ขอรหัสนี้จากคุณ",
  ];

  const text = [
    `เรียน ${dash(name)}`, "",
    "มีการขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณในระบบตรวจสภาพยานพาหนะ",
    "กรุณานำรหัสนี้ไปกรอกในหน้าเว็บเพื่อยืนยันตัวตน", "",
    `     ${code}`, "",
    warn.map((w) => `- ${w}`).join("\n"), "",
    "หากคุณไม่ได้เป็นผู้ขอ ไม่ต้องดำเนินการใด ๆ รหัสนี้จะหมดอายุไปเอง",
    "และรหัสผ่านเดิมของคุณยังใช้งานได้ตามปกติ", "",
    "-- อีเมลฉบับนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ --",
  ].join("\n");

  const html = htmlShell({
    title: "รหัส OTP สำหรับสร้างหรือตั้งรหัสผ่านใหม่",
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:15px">เรียน <b>${esc(dash(name))}</b></p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6">
        มีการขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ
        กรุณานำรหัสด้านล่างไปกรอกในหน้าเว็บเพื่อยืนยันตัวตน
      </p>
      <div style="margin:0 0 20px;padding:18px;background:#f0fdf4;border:1px solid #bbf7d0;
                  border-radius:8px;text-align:center">
        <div style="font-size:34px;font-weight:700;letter-spacing:10px;color:#15803d;
                    font-family:'Courier New',monospace">${esc(code)}</div>
      </div>
      <ul style="margin:0 0 18px;padding-left:20px;font-size:14px;line-height:1.8;color:#444">
        ${warn.map((w) => `<li>${esc(w)}</li>`).join("")}
      </ul>
      <div style="padding:12px 14px;background:#fff7ed;border-left:4px solid #f59e0b;
                  font-size:14px;line-height:1.7;color:#7c2d12">
        หากคุณไม่ได้เป็นผู้ขอ <b>ไม่ต้องดำเนินการใด ๆ</b> รหัสนี้จะหมดอายุไปเอง
        และรหัสผ่านเดิมของคุณยังใช้งานได้ตามปกติ
      </div>`,
  });

  return { subject, text, html };
}

// ───────────────────────── ผลตรวจถูกส่งกลับให้แก้ไข ─────────────────────────
//
// ฟังก์ชันเดียวแต่พ่นออกมา 2 แบบ เพราะเนื้อหาซ้ำกันราว 80%
//   isInspector = true   ถึงผู้ตรวจ   -> ต้องลงมือแก้ มีลิงก์เข้าหน้าให้คะแนน
//   isInspector = false  ถึงผู้ลงนาม -> แค่แจ้งให้ทราบว่างานถูกส่งกลับ ยังไม่ต้องทำอะไร
//
// ผู้ตรวจกับผู้ลงนามอาจเป็นคนเดียวกัน (ผู้ตรวจกรอกรหัสตัวเอง) ซึ่งจะได้แบบผู้ตรวจฉบับเดียว
// ทำไมต้องแจ้งผู้ลงนามด้วย: การตีกลับล้างการลงนาม
// ถ้าไม่บอก เขาจะไปงงเอาตอนได้เมล "ถึงคิวอีกครั้ง" ว่าทำไมต้องลงนามซ้ำ

function inspectionReturned(ctx) {
  const { recipient, vehicle, reason, roundNo, returnedBy, link, isInspector } = ctx;

  const subject = isInspector
    ? `[ตรวจสภาพยานพาหนะ] ผลตรวจถูกส่งกลับให้แก้ไข ทะเบียน ${plateOf(vehicle)}`
    : `[ตรวจสภาพยานพาหนะ] ผลตรวจที่คุณเป็นผู้ลงนามถูกส่งกลับให้แก้ไข ทะเบียน ${plateOf(vehicle)}`;

  const info = vehicleLines(ctx);
  info.push(["รอบแก้ไขที่", String(roundNo)]);
  if (returnedBy) {
    const who = returnedBy.usercode
      ? `${dash(returnedBy.name)} (รหัส ${returnedBy.usercode})`
      : dash(returnedBy.name);
    info.push(["ผู้ส่งกลับ", who]);
  }

  const lead = isInspector
    ? "ผลการตรวจสภาพที่คุณส่งไว้ถูกส่งกลับมาให้แก้ไข กรุณาตรวจสอบเหตุผลด้านล่าง แก้ไขแล้วส่งผลใหม่อีกครั้ง"
    : "ผลการตรวจสภาพที่คุณเป็นผู้ลงนาม ถูกส่งกลับให้ผู้ตรวจแก้ไข";

  // ผู้ลงนามต้องรู้ 2 อย่าง: การลงนามเดิมถูกล้างแล้ว และยังไม่ต้องทำอะไรตอนนี้
  const note = isInspector
    ? "การลงนามและการอนุมัติเดิมถูกล้างทั้งหมด เมื่อคุณส่งผลใหม่ "
      + "ผู้ลงนามต้องลงนามใหม่ และ กพน-ห. ต้องอนุมัติใหม่ครบ 2 คน"
    : "การลงนามเดิมถูกล้างแล้ว ขณะนี้ยังไม่ต้องดำเนินการใด ๆ "
      + "ระบบจะส่งอีเมลแจ้งอีกครั้งเมื่อผู้ตรวจแก้ไขเสร็จและถึงคิวที่คุณต้องลงนามใหม่";

  const text = [
    `เรียน ${dash(recipient.name)}`, "",
    lead, "",
    "เหตุผลที่ส่งกลับ",
    `  ${reason}`, "",
    "รายละเอียดยานพาหนะ",
    textBlock(info), "",
    SIGNERS_HEADING,
    textBlock(signerLines(ctx)), "",
    note, "",
    link ? `เปิดหน้าแก้ไขผลการตรวจที่ลิงก์นี้\n${link}` : null,
    link ? "" : null,
    "-- อีเมลฉบับนี้ส่งจากระบบอัตโนมัติ กรุณาอย่าตอบกลับ --",
  ].filter((x) => x !== null).join("\n");

  const html = htmlShell({
    title: isInspector ? "ผลตรวจถูกส่งกลับให้แก้ไข" : "ผลตรวจที่คุณเป็นผู้ลงนามถูกส่งกลับ",
    link,
    linkLabel: "เปิดหน้าแก้ไขผลการตรวจ",
    // เหตุผลที่ส่งกลับคือสิ่งสำคัญที่สุดในเมลนี้ จึงวางไว้บนสุดและเน้นสี
    noticeHtml: `
      <div style="margin:0 0 18px;padding:14px 16px;background:#fef2f2;border-left:4px solid #dc2626;
                  border-radius:4px">
        <div style="font-weight:600;color:#991b1b;margin-bottom:6px">เหตุผลที่ส่งกลับ</div>
        <div style="font-size:15px;line-height:1.7;color:#7f1d1d;white-space:pre-wrap">${esc(reason)}</div>
      </div>`,
    bodyHtml: `
      <p style="margin:0 0 14px;font-size:15px">เรียน <b>${esc(dash(recipient.name))}</b></p>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6">${esc(lead)}</p>
      <div style="font-weight:600;margin:0 0 8px">รายละเอียดยานพาหนะ</div>
      ${htmlTable(info)}
      <div style="font-weight:600;margin:20px 0 8px">${SIGNERS_HEADING}</div>
      ${htmlPeople(signerLines(ctx))}
      <div style="margin-top:20px;padding:12px 14px;background:#fff7ed;border-left:4px solid #f59e0b;
                  font-size:14px;line-height:1.7;color:#7c2d12">${esc(note)}</div>`,
  });

  return { subject, text, html };
}

module.exports = {
  signerAssigned,
  signerTurn,
  approvalRequest,
  inspectionApproved,
  passwordResetOtp,
  inspectionReturned,
  ROLE_LABEL,
};
