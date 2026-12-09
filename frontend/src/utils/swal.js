// หน้าต่างแจ้งเตือนของทั้งระบบ ทุกไฟล์ต้อง import จากที่นี่ ไม่ import "sweetalert2" ตรง ๆ
// จะได้ขนาดบนมือถือ สีปุ่ม และข้อความปุ่มภาษาไทยเหมือนกันหมด (หน้าตาอยู่ที่ assets/swal.css)
//
// สีปุ่ม (ไม่ต้องใส่ confirmButtonColor/cancelButtonColor ในแต่ละจุด)
//   ยืนยัน = กรมท่า / ยกเลิก = ขาวขอบเทา / ลบหรือถอน = แดง ใส่ customClass: SWAL_DANGER
//
// ความปลอดภัย: ช่อง html และ title ของ sweetalert2 แสดงเป็น HTML โดยไม่แปลงให้
//   - ข้อความล้วนที่มีค่าจากผู้ใช้หรือหลังบ้าน ใช้ text หรือ titleText (แปลงให้อัตโนมัติ)
//   - ต้องใช้ html จริง ๆ ให้ครอบค่าที่แทรกด้วย escapeHtml()
import SweetAlert from "sweetalert2";
import "@/assets/swal.css";

const Swal = SweetAlert.mixin({
  confirmButtonText: "ตกลง",
  cancelButtonText: "ยกเลิก",
});

export const SWAL_DANGER = { popup: "swal-danger" };

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

// ── เนื้อหาหน้าต่างแบบ "กล่องสรุป" สำหรับหน้าต่างที่มีข้อมูลหลายอย่าง (2026-12-09) ──
// ไอคอน หัวข้อ และปุ่ม ยังอยู่กลาง ส่วนเนื้อหาชิดซ้าย อ่านง่ายกว่าย่อหน้ากลางหลายบรรทัด
// ข้อความล้วนสั้น ๆ ไม่ต้องใช้ ใช้ text ตามเดิม
//
// ใช้: Swal.fire({ title, html: swalSummary({ rows, alerts, notes }), ... })
//   rows   [{ label, value, sub }]  กล่องฟ้าอ่อน ชื่อข้อมูลซ้าย ค่าตัวหนาขวา
//          value/sub เป็นข้อความ หรือ array (เช่นรายการทะเบียน แต่ละตัวไม่ถูกตัดกลางคำ)
//          หรือ { list, more } เช่น { list: 5 ทะเบียนแรก, more: "และอีก 3 คัน" } (more ต่อท้ายโดยไม่มีลูกน้ำ)
//          แถวที่ value เป็น null/undefined จะไม่แสดง
//   alerts [{ type: "danger" | "warn", text }]  กล่องเตือนสีแดง/เหลือง ใต้กล่องสรุป
//   notes  [ข้อความ]  หมายเหตุตัวเล็กสีเทา มีจุดนำหน้า
// ทุกค่าถูก escapeHtml ให้แล้ว ส่งข้อความจากผู้ใช้หรือหลังบ้านเข้ามาได้เลย
const nowrap = (x) => `<span class="swal-sum-nw">${escapeHtml(x)}</span>`;
const inline = (v) => {
  if (Array.isArray(v)) return v.map(nowrap).join(", ");
  if (v && typeof v === "object") return `${inline(v.list || [])}${v.more ? ` ${nowrap(v.more)}` : ""}`;
  return escapeHtml(v);
};

export function swalSummary({ rows = [], alerts = [], notes = [] } = {}) {
  const shown = rows.filter((r) => r && r.value !== null && r.value !== undefined);
  const box = shown.length
    ? `<dl class="swal-sum-box">${shown.map((r) => `<dt>${escapeHtml(r.label)}</dt><dd>${inline(r.value)}`
      + `${r.sub ? `<span class="swal-sum-sub">${inline(r.sub)}</span>` : ""}</dd>`).join("")}</dl>`
    : "";
  const al = alerts.filter(Boolean)
    .map((a) => `<div class="swal-sum-alert swal-sum-${a.type === "danger" ? "danger" : "warn"}">${escapeHtml(a.text)}</div>`)
    .join("");
  const nt = notes.filter(Boolean);
  const ul = nt.length ? `<ul class="swal-sum-notes">${nt.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>` : "";
  return `<div class="swal-sum">${box}${al}${ul}</div>`;
}

export default Swal;
