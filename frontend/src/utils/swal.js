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

export default Swal;
