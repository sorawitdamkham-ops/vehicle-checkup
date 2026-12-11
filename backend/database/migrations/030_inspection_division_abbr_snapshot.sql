-- สำเนาตัวย่อ "กอง" ของรถ ณ ตอนส่งผล (2026-12-11) ใช้ในไฟล์ Excel ที่แสดงกองและแผนกเป็นตัวย่อ
--
-- migration 029 เก็บตัวย่อของหน่วยงานชั้นลึกสุดตัวเดียว รถที่อยู่ใต้แผนกจึงมีแค่ตัวย่อแผนก
-- ส่วนกองที่แผนกนั้นสังกัดมีแต่ชื่อเต็ม (division_snapshot จาก 015)
--
-- ความหมายคู่กับ division_snapshot: รถใต้กอง = กองนั้น / รถใต้แผนก = กองแม่
-- ว่าง = ขึ้นตรงกับฝ่าย หรือแผนกที่ขึ้นตรงกับฝ่าย
-- ยาว 128 เพราะกองที่ไม่มีตัวย่อจะเก็บชื่อเต็มแทน
--
-- เติมค่าให้งานที่มีสำเนากองแล้ว: หากองชื่อเดียวกันในฝ่ายเดิม ถ้าไม่เจอ (เปลี่ยนชื่อหรือถูกลบ) ใช้ชื่อที่จดไว้
--
-- รันก่อนเปิด backend ตัวใหม่ (ตัวใหม่อ่านคอลัมน์นี้)

ALTER TABLE chk_inspections
  ADD COLUMN division_abbr_snapshot VARCHAR(128) NULL
    COMMENT 'ตัวย่อกองที่รถสังกัดตอนส่งผล (คู่กับ division_snapshot)'
    AFTER division_snapshot;

UPDATE chk_inspections i
  LEFT JOIN chk_orgunit d
    ON d.orgid = i.orgid_snapshot AND d.unit_type = 'กอง' AND d.name = i.division_snapshot
SET i.division_abbr_snapshot = CASE
    WHEN i.section_snapshot IS NULL THEN COALESCE(i.unit_abbr_snapshot, NULLIF(d.abbr, ''), i.division_snapshot)
    ELSE COALESCE(NULLIF(d.abbr, ''), i.division_snapshot)
  END
WHERE i.division_snapshot IS NOT NULL;
