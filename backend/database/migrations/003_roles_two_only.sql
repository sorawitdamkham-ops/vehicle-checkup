-- แผนข้อ 1: เหลือ role แค่ superadmin กับ admin
-- ผู้ใช้งานจริงยกเลิก role 'user' แล้ว คนที่เป็น 'user' เดิมให้กลายเป็น 'admin' ทั้งหมด

-- 1) ย้าย role เดิมก่อน ไม่ย้ายก่อนแคบ ENUM แถวเก่าจะค้าง
UPDATE chk_users SET role = 'admin' WHERE role = 'user';

-- 2) แคบ ENUM เหลือ 2 ค่า และเปลี่ยน default จาก 'user' เป็น 'admin'
ALTER TABLE chk_users
  MODIFY COLUMN role ENUM('superadmin','admin') NOT NULL DEFAULT 'admin';
