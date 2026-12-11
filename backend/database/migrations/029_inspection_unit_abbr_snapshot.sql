-- สำเนาตัวย่อ "หน่วยงาน" ของรถ ณ ตอนส่งผล (2026-12-11)
--
-- หน่วยงาน = สังกัดจริงของรถในชั้นที่ลึกที่สุด: แผนก ถ้าไม่มีใช้กอง ถ้าไม่มีอีกใช้ฝ่าย
-- หน้าเว็บและใบรายงาน PDF แสดงคู่กับฝ่าย เช่น หบบ-ห. (อหท.)
--
-- migration 015 เก็บกอง/แผนกไว้แค่รหัสกับชื่อเต็ม ไม่มีตัวย่อ ส่วนฝ่ายมีตัวย่อแล้ว (018)
-- ถ้าอ่านตัวย่อจากผังองค์กรปัจจุบัน ใบรายงานเก่าจะเปลี่ยนตามเมื่อ กฟผ. เปลี่ยนตัวย่อ
--
-- รถที่ขึ้นตรงกับฝ่าย เก็บตัวย่อของฝ่ายลงช่องนี้ด้วย ไม่ปล่อยว่าง
-- จะได้แยกออกว่า "ขึ้นตรงกับฝ่าย" ไม่ใช่ "งานเก่าที่ไม่มีข้อมูล"
--
-- ยาว 128 เพราะหน่วยงานที่ไม่มีตัวย่อจะเก็บชื่อเต็มแทน
--
-- เติมค่าให้งานที่ส่งผลแล้ว (มีสำเนาฝ่าย) ตามลำดับ
--   1) มีสำเนากอง/แผนก        -> ตัวย่อปัจจุบันของหน่วยนั้น ถ้าถูกลบไปแล้วใช้ชื่อที่จดไว้
--   2) ไม่มี และรถยังอยู่ฝ่ายเดิม -> หน่วยงานปัจจุบันของรถ (กติกาเดียวกับไฟล์ Excel)
--   3) นอกนั้น                 -> ฝ่ายที่จดไว้ ไม่เดา
--
-- รันก่อนเปิด backend ตัวใหม่ (ตัวใหม่อ่านคอลัมน์นี้)

ALTER TABLE chk_inspections
  ADD COLUMN unit_abbr_snapshot VARCHAR(128) NULL
    COMMENT 'ตัวย่อหน่วยงาน (แผนก/กอง/ฝ่าย ชั้นลึกสุด) ที่รถสังกัดตอนส่งผล'
    AFTER section_snapshot;

UPDATE chk_inspections i
  JOIN chk_checkupplan p ON p.id = i.plan_id
  JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
  LEFT JOIN chk_orgunit su ON su.unit_id = i.unit_id_snapshot
  LEFT JOIN chk_orgunit vu ON vu.unit_id = v.unit_id AND v.orgid = i.orgid_snapshot
SET i.unit_abbr_snapshot = CASE
    WHEN i.unit_id_snapshot IS NOT NULL OR i.section_snapshot IS NOT NULL OR i.division_snapshot IS NOT NULL
      THEN COALESCE(NULLIF(su.abbr, ''), i.section_snapshot, i.division_snapshot)
    WHEN vu.unit_id IS NOT NULL
      THEN COALESCE(NULLIF(vu.abbr, ''), vu.name)
    ELSE COALESCE(NULLIF(i.org_abbr_snapshot, ''), i.org_name_snapshot)
  END
WHERE i.orgid_snapshot IS NOT NULL;
