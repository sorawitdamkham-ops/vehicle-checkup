-- สำเนาฝ่ายของผู้ลงนาม/ผู้อนุมัติ ณ ตอนลงนาม
--
-- chk_inspectors เก็บชื่อ ตำแหน่ง เบอร์ เป็นสำเนาอยู่แล้ว แต่ฝ่ายยังอ่านจากข้อมูลผู้ใช้ปัจจุบัน
-- ถ้าฝ่ายเปลี่ยนตัวย่อ หรือผู้ลงนามย้ายฝ่าย ใบรายงาน PDF ของงานเก่าจะเปลี่ยนตาม
--
-- เก็บทั้งรหัส ชื่อ และตัวย่อ แบบเดียวกับฝ่ายของรถ (migration 018)
-- ไม่ผูก FOREIGN KEY เพื่อให้สำเนาอยู่รอดแม้ฝ่ายถูกควบหรือเปลี่ยนไป
--
-- เติมค่าให้คนที่ลงนามไปแล้วจากฝ่ายปัจจุบัน ซึ่งเป็นค่าที่ดีที่สุดที่มี
-- (ก่อนหน้านี้ไม่มีใครบันทึกฝ่ายตอนลงนามไว้) ตั้งแต่นี้ไปจะไม่เปลี่ยนอีก
--
-- รันก่อนเปิด backend ตัวใหม่ (ตัวใหม่อ่านคอลัมน์ชุดนี้)

ALTER TABLE chk_inspectors
  ADD COLUMN inspector_orgid VARCHAR(8) NULL
    COMMENT 'รหัสฝ่ายที่สังกัดตอนลงนาม ไม่ผูก FK'
    AFTER inspector_tel,
  ADD COLUMN inspector_org_name VARCHAR(128) NULL
    COMMENT 'ชื่อฝ่ายตอนลงนาม'
    AFTER inspector_orgid,
  ADD COLUMN inspector_org_abbr VARCHAR(20) NULL
    COMMENT 'ตัวย่อฝ่ายตอนลงนาม'
    AFTER inspector_org_name;

UPDATE chk_inspectors s
  JOIN chk_users u ON u.user_id = s.inspector_id
  LEFT JOIN chk_organize o ON o.costctr = u.orgid
   SET s.inspector_orgid = u.orgid,
       s.inspector_org_name = o.name,
       s.inspector_org_abbr = o.abbr
 WHERE s.status = 1;
