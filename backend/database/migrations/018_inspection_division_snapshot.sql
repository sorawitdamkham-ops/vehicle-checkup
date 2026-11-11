-- สำเนาฝ่ายที่รถสังกัด ณ ตอนส่งผล
--
-- migration 015 เก็บแค่กองและแผนก แต่รถบางคันสังกัดถึงระดับฝ่ายเท่านั้น
-- และรถย้ายฝ่ายได้ (ตัวนำเข้าอัปเดตสังกัดบนรถคันเดิม)
-- ถ้าใบรายงานย้อนหลังอ่านฝ่ายจากตัวรถ จะได้ฝ่ายใหม่ ไม่ใช่ฝ่ายตอนตรวจ
--
-- เก็บทั้งรหัสและชื่อ ตามแบบเดียวกับ 015
--   รหัส   ตอบว่าเป็นฝ่ายไหน
--   ชื่อ/ตัวย่อ ตอบว่าตอนนั้นเรียกว่าอะไร (กฟผ. เปลี่ยนชื่อและตัวย่อได้)
-- ไม่ผูก FOREIGN KEY เพื่อให้สำเนาอยู่รอดแม้ฝ่ายถูกลบหรือควบไปแล้ว
--
-- เติมค่าให้รอบที่ส่งผลแล้ว (สถานะ 3 ขึ้นไป) จากฝ่ายของแผนตรวจ
-- ใช้ฝ่ายของแผน ไม่ใช่ฝ่ายปัจจุบันของรถ เพราะแผนถูกสร้างในปีที่ตรวจ จึงใกล้ความจริงตอนตรวจกว่า

ALTER TABLE chk_inspections
  ADD COLUMN orgid_snapshot VARCHAR(8) NULL
    COMMENT 'รหัสฝ่ายที่รถสังกัดตอนส่งผล ไม่ผูก FK เพื่อให้สำเนาอยู่รอดแม้ฝ่ายถูกลบ'
    AFTER plate_province_snapshot,
  ADD COLUMN org_name_snapshot VARCHAR(128) NULL
    COMMENT 'ชื่อฝ่ายตอนส่งผล'
    AFTER orgid_snapshot,
  ADD COLUMN org_abbr_snapshot VARCHAR(20) NULL
    COMMENT 'ตัวย่อฝ่ายตอนส่งผล'
    AFTER org_name_snapshot;

UPDATE chk_inspections i
  JOIN chk_checkupplan p ON p.id = i.plan_id
  LEFT JOIN chk_organize o ON o.costctr = p.orgid
SET
  i.orgid_snapshot = COALESCE(i.orgid_snapshot, p.orgid),
  i.org_name_snapshot = COALESCE(i.org_name_snapshot, o.name),
  i.org_abbr_snapshot = COALESCE(i.org_abbr_snapshot, o.abbr)
WHERE p.statusid >= 3;
