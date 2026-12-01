-- ชื่อรูปประกอบการตรวจ 6 ช่อง แก้ผ่านหน้าเว็บได้ แยกตามแบบตรวจ
-- (เมนู "เกณฑ์คะแนนและรูปประกอบ" ในหน้าจัดการข้อมูล ของ superadmin)
--
-- เดิมชื่อช่องเขียนตายตัวในโค้ด (backend/services/photoSlots.js) แก้ได้ทางเดียวคือแก้โค้ด
-- และทุกจุดดึงชื่อปัจจุบันไปใช้ ถ้าแก้ชื่อ PDF ของงานที่ปิดไปแล้วจะเปลี่ยนชื่อรูปตาม
--
-- แก้:
--   1. chk_forms.photo_slots เก็บชื่อ คำแนะนำ และช่องบังคับ ของแต่ละแบบตรวจ
--      ใส่ค่าเดิมจากโค้ดให้ก่อน (แบบ 4 = รถจักรยานยนต์ แบบอื่น = รถยนต์) หน้าตาจึงยังเหมือนเดิมทุกอย่าง
--   2. ล็อกชื่อไว้ในสำเนาเกณฑ์ (chk_inspections.criteria_snapshot จาก migration 022) ตอนกด "เริ่มตรวจ"
--      รอบตรวจที่มีอยู่แล้วทุกรอบ ใส่ชื่อชุดปัจจุบันให้เลย แก้ชื่อภายหลังจึงไม่กระทบงานเก่าและ PDF เก่า
--
-- รูปแบบ JSON: [{ "index": 1-6, "name": "...", "hint": "...", "required": true/false }, ...]
--
-- รันก่อนเปิด backend ตัวใหม่ (ตัวใหม่อ่านคอลัมน์นี้)

ALTER TABLE chk_forms
  ADD COLUMN photo_slots JSON NULL
    COMMENT 'ชื่อ คำแนะนำ ช่องบังคับ ของรูปประกอบ 6 ช่อง [{index,name,hint,required}] null = ใช้ค่าตั้งต้นในโค้ด'
    AFTER unfit_threshold;

-- รถยนต์ (แบบ 1-3)
UPDATE chk_forms
   SET photo_slots = JSON_ARRAY(
         JSON_OBJECT('index', 1, 'name', 'ภาพด้านหน้ายานพาหนะ พร้อมแผ่นป้ายทะเบียน',
                     'hint', 'ถ่ายตรงหน้ารถให้เห็นทั้งคัน และอ่านป้ายทะเบียนหน้าได้ชัด',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 2, 'name', 'ภาพด้านหลังยานพาหนะ พร้อมแผ่นป้ายทะเบียน',
                     'hint', 'ถ่ายตรงท้ายรถให้เห็นทั้งคัน และอ่านป้ายทะเบียนหลังได้ชัด',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 3, 'name', 'ภาพด้านข้างด้าน "ซ้าย" ของยานพาหนะ',
                     'hint', 'ให้เห็นรถทั้งคันตั้งแต่หน้าถึงท้าย',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 4, 'name', 'ภาพด้านข้างด้าน "ขวา" ของยานพาหนะ',
                     'hint', 'ให้เห็นรถทั้งคันตั้งแต่หน้าถึงท้าย',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 5, 'name', 'ภาพเครื่องยนต์',
                     'hint', 'เปิดฝากระโปรง ถ่ายให้เห็นเครื่องยนต์ทั้งหมด (รถไฟฟ้าให้ถ่ายห้องมอเตอร์)',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 6, 'name', 'ภาพกระบะของยานพาหนะ (ถ้ามี)',
                     'hint', 'ให้เห็นพื้นกระบะและฝาท้าย รถที่ไม่มีกระบะเว้นช่องนี้ได้',
                     'required', CAST('false' AS JSON))
       )
 WHERE id <> 4;

-- รถจักรยานยนต์ (แบบ 4)
UPDATE chk_forms
   SET photo_slots = JSON_ARRAY(
         JSON_OBJECT('index', 1, 'name', 'ภาพด้านหน้ารถจักรยานยนต์',
                     'hint', 'ถ่ายตรงหน้ารถให้เห็นไฟหน้าและแฮนด์',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 2, 'name', 'ภาพด้านหลังรถจักรยานยนต์ พร้อมแผ่นป้ายทะเบียน',
                     'hint', 'ถ่ายตรงท้ายรถให้อ่านป้ายทะเบียนได้ชัด และเห็นไฟท้าย',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 3, 'name', 'ภาพด้านข้างด้าน "ซ้าย"',
                     'hint', 'ให้เห็นรถทั้งคัน ยาง และโช้คอัพ',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 4, 'name', 'ภาพด้านข้างด้าน "ขวา"',
                     'hint', 'ให้เห็นรถทั้งคัน ยาง และโช้คอัพ',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 5, 'name', 'ภาพเครื่องยนต์และระบบส่งกำลัง',
                     'hint', 'ให้เห็นเครื่องยนต์และโซ่หรือสายพาน รถสกู๊ตเตอร์ถ่ายฝั่งที่เห็นชุดเครื่อง',
                     'required', CAST('true' AS JSON)),
         JSON_OBJECT('index', 6, 'name', 'ภาพกล่องท้ายหรือตะแกรงบรรทุก (ถ้ามี)',
                     'hint', 'ให้เห็นตัวกล่องหรือตะแกรงและขายึด รถที่ไม่มีเว้นช่องนี้ได้',
                     'required', CAST('false' AS JSON))
       )
 WHERE id = 4;

-- ล็อกชื่อชุดปัจจุบันให้รอบตรวจที่มีอยู่แล้ว (ตามแบบตรวจที่บันทึกไว้ในสำเนา)
UPDATE chk_inspections i
  JOIN chk_forms f
    ON f.id = CAST(JSON_UNQUOTE(JSON_EXTRACT(i.criteria_snapshot, '$.form_id')) AS UNSIGNED)
   SET i.criteria_snapshot = JSON_SET(i.criteria_snapshot, '$.photo_slots', f.photo_slots)
 WHERE i.criteria_snapshot IS NOT NULL
   AND JSON_EXTRACT(i.criteria_snapshot, '$.photo_slots') IS NULL;
