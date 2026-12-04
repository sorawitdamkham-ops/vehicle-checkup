-- บันทึกรายชื่อรถของแต่ละปี ให้แดชบอร์ดของปีที่ผ่านไปแล้วคงที่ (2026-12-03)
--
-- ตารางรถ (chk_vehicles) เก็บแค่สถานะและสังกัด "ปัจจุบัน" และรถที่ไม่มีแผนไม่มีแถวในตารางแผน
-- ระบบจึงไม่รู้ว่าปีที่ผ่านมามีรถคันไหนบ้าง อยู่หน่วยงานไหน
-- ทำให้แดชบอร์ดปีเก่าขยับตามข้อมูลรถวันนี้ (รถซื้อใหม่ไปโผล่เป็น "ยังไม่มีแผน" ของปีเก่า,
-- รถย้ายหน่วยงานแล้วตัวเลขปีเก่าย้ายตาม)
--
-- 1 แถว = รถ 1 คัน ใน 1 ปี (ปี พ.ศ. เดียวกับ chk_checkupplan.year)
-- backend เขียนทับแถวของ "ปีปัจจุบัน" ให้เป็นข้อมูลล่าสุดเป็นระยะ (services/yearSnapshot.js)
-- พอขึ้นปีใหม่ แถวของปีเก่าจะไม่ถูกเขียนอีก จึงคงที่ ณ ครั้งสุดท้ายที่ backend ทำงานในปีนั้น
--
-- ไม่ผูก FOREIGN KEY เหมือนสำเนาอื่นในระบบ (018, 025) ให้บันทึกอยู่รอดแม้หน่วยงานถูกควบหรือเปลี่ยน
-- ตารางว่างตอนสร้าง backend ตัวใหม่เติมข้อมูลของปีปัจจุบันให้เองตอนเปิด

CREATE TABLE IF NOT EXISTS chk_vehicle_year (
  `year`         INT         NOT NULL COMMENT 'ปี พ.ศ.',
  vehicle_id     INT         NOT NULL,
  orgid          VARCHAR(8)  NOT NULL COMMENT 'หน่วยงานของรถ ณ ปีนั้น ไม่ผูก FK',
  unit_id        INT         NULL     COMMENT 'กอง/แผนกของรถ ณ ปีนั้น ไม่ผูก FK',
  vehicle_status TINYINT(1)  NOT NULL COMMENT '1 ใช้งาน 2 จำหน่าย 3 ระงับชั่วคราว ณ ปีนั้น',
  captured_at    DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'เวลาที่บันทึกครั้งล่าสุด',
  PRIMARY KEY (`year`, vehicle_id),
  KEY idx_vehicle_year_org (`year`, orgid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
