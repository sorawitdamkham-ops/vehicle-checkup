// จำนวนแถวต่อหน้าของตาราง ที่ผู้ใช้เลือกไว้ ใช้ค่าเดียวกันทุกตารางในระบบ (เรียกผ่าน utils/tablePaging.js)
// เก็บใน localStorage ของเครื่องนั้น เปิดครั้งหน้าจะได้จำนวนเดิม
// 0 = แสดงทั้งหมด
//
// localStorage อาจใช้ไม่ได้ (โหมดไม่ระบุตัวตน / ปิดการเก็บข้อมูล) จึงครอบ try/catch ทุกครั้ง
// ใช้ไม่ได้ก็แค่ไม่จำ กลับไปเริ่มที่ 20 หน้าเว็บยังทำงานปกติ

export const PAGE_SIZE_OPTIONS = [20, 50, 100, 0];
export const DEFAULT_PAGE_SIZE = 20;

// ชื่อเดิมตั้งแต่มีแค่แดชบอร์ด ไม่เปลี่ยน ค่าที่ผู้ใช้เลือกไว้แล้วจะได้ไม่หาย
const KEY = "dashboard.pageSize";

export function loadPageSize() {
  try {
    const value = Number(localStorage.getItem(KEY));
    return PAGE_SIZE_OPTIONS.includes(value) && localStorage.getItem(KEY) !== null ? value : DEFAULT_PAGE_SIZE;
  } catch {
    return DEFAULT_PAGE_SIZE;
  }
}

export function savePageSize(value) {
  try {
    localStorage.setItem(KEY, String(value));
  } catch {
    // จำไม่ได้ก็ไม่เป็นไร
  }
}

// จำนวนแถวที่ใช้ตัดจริง: "ทั้งหมด" (0) = เท่าจำนวนแถวที่มี (อย่างน้อย 1 กันหารด้วยศูนย์)
export function rowsPerPage(choice, totalRows) {
  return choice > 0 ? choice : Math.max(1, totalRows);
}
