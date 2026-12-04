-- รูปประกอบการตรวจ: เพิ่มรูปหน้าปัดเลขไมล์ และกระบะ / ห้องโดยสาร 2 รูป (2026-12-03)
--
--   แบบ 1-3 รถยนต์       6 ช่อง -> 8 ช่อง
--     1-5 คงเดิม (ชื่อที่ superadmin เคยแก้ไว้ในหน้าเกณฑ์ยังอยู่)
--     6   ภาพหน้าปัดเลขไมล์      บังคับ    (เดิมช่อง 6 คือกระบะ ไม่บังคับ)
--     7   กระบะ / ห้องโดยสาร     ไม่บังคับ
--     8   กระบะ / ห้องโดยสาร     ไม่บังคับ
--   แบบ 4 รถจักรยานยนต์   ยัง 6 ช่อง
--     1-5 คงเดิม
--     6   ภาพหน้าปัดเลขไมล์      บังคับ    (แทนกล่องท้าย/ตะแกรงบรรทุกเดิม)
--
-- รอบตรวจที่เริ่มไปแล้วไม่เปลี่ยน: ชื่อรูปถูกล็อกไว้ใน chk_inspections.criteria_snapshot ตอนเริ่มตรวจ
-- (backend ใช้จำนวนช่องตามที่ล็อกไว้ รอบเก่าจึงยังเป็น 6 ช่อง และ PDF เก่าเหมือนเดิม)
-- รูปที่อัปโหลดไว้แล้วผูกกับเลขช่องของรอบตรวจนั้นเอง ไม่ต้องย้าย
--
-- รันก่อนเปิด backend ตัวใหม่

-- 1) กันพลาด: รอบตรวจที่ยังไม่ได้ล็อกชื่อรูป ล็อกชุดเดิม (6 ช่อง) ให้ก่อนเปลี่ยนแบบตรวจ
--    (migration 026 ทำไปแล้ว ข้อนี้เผื่อมีรอบที่หลุดมา ทำซ้ำได้ไม่เสียหาย)
UPDATE chk_inspections i
  JOIN chk_forms f
    ON f.id = CAST(JSON_UNQUOTE(JSON_EXTRACT(i.criteria_snapshot, '$.form_id')) AS UNSIGNED)
   SET i.criteria_snapshot = JSON_SET(i.criteria_snapshot, '$.photo_slots', f.photo_slots)
 WHERE i.criteria_snapshot IS NOT NULL
   AND JSON_EXTRACT(i.criteria_snapshot, '$.photo_slots') IS NULL
   AND f.photo_slots IS NOT NULL;

-- 2) รถยนต์ (แบบ 1-3): ตัดช่องที่ 6 เดิมออก แล้วต่อช่อง 6-8 ใหม่
--    ทำเฉพาะแบบที่ยังเป็นชุดเดิม 6 ช่องเรียงตามเลข (ช่องสุดท้ายคือเลข 6)
--    แบบที่ยังไม่มีค่า (null) ไม่ต้องทำ ระบบใช้ค่าตั้งต้นในโค้ดซึ่งเป็นชุดใหม่อยู่แล้ว
UPDATE chk_forms
   SET photo_slots = JSON_ARRAY_APPEND(
         JSON_ARRAY_APPEND(
           JSON_ARRAY_APPEND(
             JSON_REMOVE(photo_slots, '$[5]'),
             '$', JSON_OBJECT('index', 6, 'name', 'ภาพหน้าปัดเลขไมล์',
                              'hint', 'ถ่ายหน้าปัดให้อ่านเลขไมล์ได้ชัด ตรงกับเลขที่กรอกในหน้าบันทึกผล',
                              'required', CAST('true' AS JSON))),
           '$', JSON_OBJECT('index', 7, 'name', 'กระบะ / ห้องโดยสาร',
                            'hint', 'ถ่ายกระบะ (พื้นและฝาท้าย) หรือห้องโดยสาร รถที่ไม่มีส่วนนี้เว้นได้',
                            'required', CAST('false' AS JSON))),
         '$', JSON_OBJECT('index', 8, 'name', 'กระบะ / ห้องโดยสาร',
                          'hint', 'รูปเพิ่มเติมของกระบะหรือห้องโดยสาร (มุมอื่น) ถ้าไม่จำเป็นเว้นได้',
                          'required', CAST('false' AS JSON)))
 WHERE id <> 4
   AND photo_slots IS NOT NULL
   AND JSON_LENGTH(photo_slots) = 6
   AND CAST(JSON_EXTRACT(photo_slots, '$[5].index') AS UNSIGNED) = 6;

-- 3) รถจักรยานยนต์ (แบบ 4): แทนช่องที่ 6 ด้วยหน้าปัดเลขไมล์
UPDATE chk_forms
   SET photo_slots = JSON_ARRAY_APPEND(
         JSON_REMOVE(photo_slots, '$[5]'),
         '$', JSON_OBJECT('index', 6, 'name', 'ภาพหน้าปัดเลขไมล์',
                          'hint', 'ถ่ายหน้าปัดให้อ่านเลขไมล์ได้ชัด ตรงกับเลขที่กรอกในหน้าบันทึกผล',
                          'required', CAST('true' AS JSON)))
 WHERE id = 4
   AND photo_slots IS NOT NULL
   AND JSON_LENGTH(photo_slots) = 6
   AND CAST(JSON_EXTRACT(photo_slots, '$[5].index') AS UNSIGNED) = 6;
