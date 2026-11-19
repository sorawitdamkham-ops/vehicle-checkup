-- สีรถ
--
-- chk_vehicles.color            สีปัจจุบันของรถ มาจากไฟล์นำเข้า (คอลัมน์ K) หรือแก้ที่หน้าจัดการยานพาหนะ
-- chk_inspections.color_snapshot สีที่ผู้ตรวจยืนยัน ณ ตอนตรวจ
--
-- หน้าบันทึกผลเติมสีจากข้อมูลรถไว้ให้ ถ้ารถทำสีใหม่แล้วข้อมูลรถยังไม่อัปเดต ผู้ตรวจแก้ได้
-- สีที่ผู้ตรวจแก้ไม่เปลี่ยนสีในข้อมูลรถ แต่หน้าลงนาม/อนุมัติจะเตือนเมื่อสองค่าไม่ตรงกัน
-- และ superadmin กดอัปเดตสีในข้อมูลรถได้ในคลิกเดียว
--
-- ใบรายงาน PDF และ Excel ใช้ color_snapshot ก่อน ถ้ายังไม่มีใช้สีปัจจุบันของรถ
-- ไม่ backfill รอบตรวจเก่า เพราะไม่มีใครยืนยันสีของรอบเหล่านั้นไว้

ALTER TABLE chk_vehicles
  ADD COLUMN color VARCHAR(50) NULL
    COMMENT 'สีปัจจุบันของรถ'
    AFTER vehicle_type;

ALTER TABLE chk_inspections
  ADD COLUMN color_snapshot VARCHAR(50) NULL
    COMMENT 'สีที่ผู้ตรวจยืนยัน ณ ตอนตรวจ'
    AFTER asset_no_snapshot;
