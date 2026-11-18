-- สำเนาเกณฑ์คะแนนของแต่ละรอบตรวจ + ประวัติการแก้เกณฑ์ (เมนู "แก้ไขเกณฑ์คะแนน" ของ superadmin)
--
-- ปัญหาเดิม: ระบบโหลดเกณฑ์จากแบบตรวจ "ปัจจุบัน" ทุกครั้งที่คำนวณ
-- ถ้าแก้เกณฑ์ งานเก่า (หน้าบันทึกผล / หน้าลงนาม / ตอนอนุมัติ / PDF / Excel) จะได้คะแนนตามเกณฑ์ใหม่ไปด้วย
--
-- แก้: เก็บสำเนาเกณฑ์ไว้กับรอบตรวจตอนกด "เริ่มตรวจ" ทุกจุดที่คำนวณใช้สำเนานั้น
-- สำเนาเก็บเฉพาะเกณฑ์ที่แก้ผ่านหน้าเว็บได้ ได้แก่
--   unfit_threshold     เกณฑ์ "ไม่ควรใช้งานต่อ"
--   tor_min_age_months  อายุรถที่ต้องตรวจ ตรอ.
--   bands               ช่วงคะแนนอายุ (AGE) และเลขไมล์ (MILEAGE)
-- หมวด/ข้อย่อย/คะแนนเต็มไม่อยู่ในสำเนา เพราะแก้ผ่านเว็บไม่ได้ (ผูกกับแบบฟอร์ม PDF)
--
-- รอบตรวจที่มีอยู่แล้วทุกรอบ ใส่สำเนาเกณฑ์ปัจจุบันให้เลย คะแนนเดิมจึงไม่ขยับเมื่อแก้เกณฑ์ภายหลัง

ALTER TABLE chk_inspections
  ADD COLUMN criteria_snapshot JSON NULL
    COMMENT 'สำเนาเกณฑ์คะแนน ณ ตอนเริ่มตรวจ {form_id, unfit_threshold, tor_min_age_months, bands}'
    AFTER photo_missing_reasons;

UPDATE chk_inspections i
  JOIN chk_checkupplan p ON p.id = i.plan_id
  JOIN chk_vehicles v ON v.vehicle_id = p.vehicle_id
  JOIN chk_forms f ON f.id = v.form_id
   SET i.criteria_snapshot = JSON_OBJECT(
         'form_id', f.id,
         'unfit_threshold', f.unfit_threshold,
         'tor_min_age_months', f.tor_min_age_months,
         'bands', (
           SELECT JSON_ARRAYAGG(JSON_OBJECT(
                    'band_type', b.band_type,
                    'over_value', b.over_value,
                    'up_to_value', b.up_to_value,
                    'score', b.score))
             FROM chk_scorebands b
            WHERE b.form_id = f.id
         )
       )
 WHERE i.criteria_snapshot IS NULL;

-- ประวัติการแก้เกณฑ์ ว่าใครแก้แบบตรวจไหน เมื่อไร จากค่าอะไรเป็นค่าอะไร
CREATE TABLE IF NOT EXISTS chk_criteria_logs (
  log_id      INT          NOT NULL AUTO_INCREMENT,
  form_id     INT          NOT NULL,
  changed_by  INT          NULL     COMMENT 'user_id ของ superadmin ที่แก้',
  changed_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  before_json JSON         NOT NULL COMMENT 'เกณฑ์ก่อนแก้',
  after_json  JSON         NOT NULL COMMENT 'เกณฑ์หลังแก้',
  PRIMARY KEY (log_id),
  KEY idx_criteria_logs_form (form_id, changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
