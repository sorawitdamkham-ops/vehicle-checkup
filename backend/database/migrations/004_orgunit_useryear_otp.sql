-- แผนข้อ 2: เพิ่มโครงสร้างรองรับ 3 เรื่อง ในครั้งเดียว
--   1) กอง/แผนก ใต้ฝ่าย            -> chk_orgunit + chk_users.unit_id
--   2) สิทธิ์ใช้งานรายปี            -> chk_user_year
--   3) OTP ตั้งรหัสผ่าน/ลืมรหัสผ่าน -> chk_otp
-- หมายเหตุ: chk_organize คงเดิม ยังเป็นตารางของ "ฝ่าย" เท่านั้น
--           รถและแผนตรวจยังสังกัดฝ่ายเหมือนเดิม ไม่ต้องย้ายข้อมูล

-- ===================== กอง / แผนก (หน่วยย่อยในฝ่าย) =====================
CREATE TABLE chk_orgunit (
  unit_id        INT                  NOT NULL AUTO_INCREMENT,
  orgid          VARCHAR(8)           NOT NULL COMMENT 'ฝ่ายที่หน่วยนี้สังกัด',
  parent_unit_id INT                  NULL     COMMENT 'กอง=NULL, แผนก=unit_id ของกอง',
  unit_type      ENUM('กอง','แผนก')   NOT NULL,
  name           VARCHAR(128)         NOT NULL,
  status         TINYINT(1)           NOT NULL DEFAULT 1 COMMENT '1=ใช้งาน 0=ปิด',
  created_at     DATETIME             NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME             NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- MySQL ปล่อยให้ค่า NULL ซ้ำกันได้ใน UNIQUE KEY ถ้าใช้ parent_unit_id ตรง ๆ
  -- กองสองกองชื่อเดียวกันในฝ่ายเดียวจะหลุดเข้ามาได้ จึงแปลง NULL เป็น 0 ก่อน
  parent_key     INT                  AS (IFNULL(parent_unit_id, 0)) STORED NOT NULL,
  PRIMARY KEY (unit_id),
  UNIQUE KEY uq_orgunit_name (orgid, parent_key, name),
  KEY idx_orgunit_org (orgid, unit_type),
  KEY fk_orgunit_parent (parent_unit_id),
  CONSTRAINT fk_orgunit_org    FOREIGN KEY (orgid)          REFERENCES chk_organize (costctr),
  CONSTRAINT fk_orgunit_parent FOREIGN KEY (parent_unit_id) REFERENCES chk_orgunit (unit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ผู้ใช้สังกัดแผนก (ชั้นลึกสุด) ส่วน orgid ยังเป็นฝ่ายเหมือนเดิม ไม่เปลี่ยนความหมาย
ALTER TABLE chk_users
  ADD COLUMN unit_id INT NULL COMMENT 'แผนกที่สังกัด (chk_orgunit)' AFTER orgid,
  ADD KEY fk_users_unit (unit_id),
  ADD CONSTRAINT fk_users_unit FOREIGN KEY (unit_id) REFERENCES chk_orgunit (unit_id);

-- ===================== สิทธิ์ใช้งานรายปี =====================
-- 1 แถว = คน 1 คน มีสิทธิ์ใช้งาน 1 ปี
-- ไม่มีแถวของปีไหน = ล็อกอินปีนั้นไม่ได้ (superadmin ไม่ต้องมีแถว ใช้งานได้ทุกปี)
-- ข้อมูลสะสมไปเรื่อย ๆ ไม่ลบของปีเก่า เพราะต้องรู้ว่าปีนั้นใครมีสิทธิ์
CREATE TABLE chk_user_year (
  user_id    INT      NOT NULL,
  year       INT      NOT NULL COMMENT 'ปี พ.ศ.',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by INT      NULL COMMENT 'superadmin ที่นำเข้ารายชื่อ',
  PRIMARY KEY (user_id, year),
  KEY idx_user_year_year (year),
  KEY fk_user_year_by (created_by),
  CONSTRAINT fk_user_year_user FOREIGN KEY (user_id)    REFERENCES chk_users (user_id) ON DELETE CASCADE,
  CONSTRAINT fk_user_year_by   FOREIGN KEY (created_by) REFERENCES chk_users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ให้สิทธิ์คนที่ใช้งานอยู่ตอนนี้ไว้ก่อน ไม่ให้ใครล็อกอินไม่ได้ตอนเปิดใช้แผนข้อ 3
-- ใส่ทั้งปีปฏิทินปัจจุบันและปีถัดไป เพราะยังไม่สรุปว่าจะนับปีปฏิทินหรือปีงบประมาณ
INSERT INTO chk_user_year (user_id, year)
SELECT user_id, YEAR(CURDATE()) + 543     FROM chk_users WHERE role <> 'superadmin' AND is_active = 1
UNION ALL
SELECT user_id, YEAR(CURDATE()) + 543 + 1 FROM chk_users WHERE role <> 'superadmin' AND is_active = 1;

-- ===================== OTP =====================
-- ใช้ตอนตั้งรหัสผ่านครั้งแรก (first_setup) และลืมรหัสผ่าน (reset) เท่านั้น
-- ไม่ใช่ทางเข้าปกติ เก็บเป็น hash ไม่เก็บเลข OTP ตรง ๆ
CREATE TABLE chk_otp (
  otp_id        INT                             NOT NULL AUTO_INCREMENT,
  user_id       INT                             NOT NULL,
  purpose       ENUM('first_setup','reset')     NOT NULL,
  otp_hash      VARCHAR(255)                    NOT NULL,
  expires_at    DATETIME                        NOT NULL,
  used_at       DATETIME                        NULL COMMENT 'ใช้ได้ครั้งเดียว',
  attempt_count INT                             NOT NULL DEFAULT 0 COMMENT 'กรอกผิดกี่ครั้ง',
  request_ip    VARCHAR(45)                     NULL,
  created_at    DATETIME                        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (otp_id),
  KEY idx_otp_user (user_id, created_at),
  CONSTRAINT fk_otp_user FOREIGN KEY (user_id) REFERENCES chk_users (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
