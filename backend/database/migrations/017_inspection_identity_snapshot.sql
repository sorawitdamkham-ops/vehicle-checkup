-- สำเนาเลข กฟผ. และจังหวัดของทะเบียน ณ ตอนส่งผล
--
-- ทำไมต้องมี: ตัวนำเข้าจับคู่ด้วยหมายเลขคัสซีแล้ว (migration 016)
-- รถที่เปลี่ยนทะเบียนหรือเลข กฟผ. จะถูกอัปเดตบนแถวเดิมในตาราง chk_vehicles
-- ถ้ารายงานย้อนหลังอ่านจากตารางรถ ใบรายงานของปีก่อนจะแสดงเลขใหม่
-- ซึ่งไม่ตรงกับเอกสารที่ออกไปตอนตรวจจริง
--
-- plate_snapshot มีอยู่แล้วตั้งแต่ 001 แต่ยังไม่มีรายงานไหนอ่าน
-- เพิ่มอีก 2 ช่องให้ครบชุดที่ใบรายงานใช้ระบุตัวรถ
--
-- เติมค่าให้รอบตรวจที่ส่งผลแล้ว (สถานะ 3 ขึ้นไป) จากข้อมูลรถปัจจุบัน
-- ซึ่งเป็นค่าที่ดีที่สุดที่มี เพราะยังไม่เคยมีการนำเข้าที่เปลี่ยนเลขเหล่านี้
-- รอบที่ยังไม่ส่งผลปล่อยว่างไว้ ระบบจะเก็บให้ตอนส่งผล
-- และระหว่างนั้นรายงานจะอ่านจากตัวรถแทน

ALTER TABLE chk_inspections
  ADD COLUMN asset_no_snapshot VARCHAR(30) NULL
    COMMENT 'เลข กฟผ. ตอนส่งผล'
    AFTER plate_snapshot,
  ADD COLUMN plate_province_snapshot VARCHAR(50) NULL
    COMMENT 'จังหวัดของทะเบียนตอนส่งผล'
    AFTER asset_no_snapshot;

UPDATE chk_inspections i
  JOIN chk_checkupplan p ON p.id = i.plan_id
  JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
SET
  i.plate_snapshot = COALESCE(i.plate_snapshot, v.plate_no),
  i.asset_no_snapshot = COALESCE(i.asset_no_snapshot, v.asset_no),
  i.plate_province_snapshot = COALESCE(i.plate_province_snapshot, v.plate_province)
WHERE p.statusid >= 3;
