// ถามหน้าปัจจุบันก่อนออก เมื่อมีสิ่งที่แก้แล้วยังไม่บันทึก
//
// การเปลี่ยนหน้าปกติ (ปุ่มกลับ เมนู ปุ่มย้อนกลับของเบราว์เซอร์) ใช้ beforeRouteLeave ของหน้านั้นเอง
// แต่ "ออกจากระบบ" ล้าง session ก่อนแล้วค่อยเปลี่ยนหน้า ถ้ารอถามตอนเปลี่ยนหน้าจะสายไป
// Header จึงเรียก confirmLeave() ก่อนออกจากระบบ
//
// หน้าที่ต้องการ: setLeaveGuard(fn) ตอนสร้าง และ clearLeaveGuard(fn) ก่อนถูกถอด
// fn คืน true = ออกได้ / false = อยู่หน้าเดิม
// ตอนนี้ใช้ที่หน้าเกณฑ์คะแนนและรูปประกอบ (CriteriaManage.vue)
let current = null;

export function setLeaveGuard(fn) {
    current = fn;
}

export function clearLeaveGuard(fn) {
    if (current === fn) current = null;
}

export async function confirmLeave() {
    return current ? current() : true;
}
