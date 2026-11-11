-- เพิ่มชนิดไฟล์ defect_photo (รูปจุดชำรุดที่พบ ไม่บังคับ)
--
-- file_kind เป็น ENUM (migration 013) ฐานข้อมูลจึงรับเฉพาะค่าที่ประกาศไว้
-- โค้ดเพิ่มชนิดใหม่แต่ไม่ได้ขยาย ENUM การอัปโหลดรูปจุดชำรุดจึงพังด้วย
-- "Data truncated for column 'file_kind'"
--
-- ทุกครั้งที่เพิ่มชนิดไฟล์ใน KINDS ของ vehicleInspectionFileController.js
-- ต้องเพิ่มใน ENUM นี้และใน models/chk_InspectionFile.js ด้วย
--
-- แถวเดิมไม่ถูกแตะ เพราะการเพิ่มค่าท้าย ENUM ไม่เปลี่ยนค่าที่มีอยู่

ALTER TABLE chk_inspectionfiles
  MODIFY COLUMN file_kind ENUM('condition','modify_photo','modify_doc','defect_photo')
    NOT NULL DEFAULT 'condition'
    COMMENT 'condition=รูปสภาพรถ 6 ช่อง | modify_photo=รูปจุดดัดแปลง | modify_doc=เอกสารแนบ | defect_photo=รูปจุดชำรุด';
