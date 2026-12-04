// แปลงค่าจาก API แดชบอร์ดเป็นข้อความที่แสดง ใช้ร่วมกันทั้งตารางและหน้าต่างรายละเอียด

// { years, months } -> "16 ปี 5 เดือน"
export function ageText(age) {
  if (!age) return "-";
  if (!age.years) return `${age.months} เดือน`;
  return age.months ? `${age.years} ปี ${age.months} เดือน` : `${age.years} ปี`;
}

export function plateText(v) {
  return [v.plate_no, v.plate_province].filter(Boolean).join(" ") || "-";
}

// คะแนนมีเฉพาะงานที่เสร็จสิ้น (backend ส่ง null มาสำหรับงานอื่น)
export function scoreText(v) {
  if (v.score === null || v.score === undefined) return "-";
  const verdict = v.is_unfit === null ? "" : v.is_unfit ? " ไม่ผ่าน" : " ผ่าน";
  return `${Number(v.score).toFixed(2)} %${verdict}`;
}

// "2026-11-13" หรือวันเวลา ISO -> "13 พ.ย. 2569"
export function thaiDate(value) {
  if (!value) return "-";
  const text = String(value);
  // วันที่ล้วนอ่านเป็นเวลาท้องถิ่น จะได้ไม่เลื่อนวันเพราะ timezone
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00`) : new Date(text);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
}

// เรียงตามทะเบียนแบบภาษาไทย ตัวเลขเรียงตามค่า (เหมือนหน้ารายงาน)
export function byPlate(a, b) {
  return String(a.plate_no || "").localeCompare(String(b.plate_no || ""), "th", { numeric: true });
}

// ป้ายใต้หัวข้อแดชบอร์ดของปีที่ผ่านไปแล้ว (snapshot จาก API /dashboard/*)
// ปีปัจจุบันคืนค่าว่าง = ไม่แสดงป้าย
export function snapshotNote(snapshot, year) {
  if (!snapshot || !snapshot.frozen) return "";
  return snapshot.has_snapshot
    ? `ข้อมูลยานพาหนะ ณ สิ้นปี ${year}`
    : `ปี ${year} ไม่มีบันทึกรายชื่อยานพาหนะ แสดงเฉพาะยานพาหนะที่มีแผน`;
}
