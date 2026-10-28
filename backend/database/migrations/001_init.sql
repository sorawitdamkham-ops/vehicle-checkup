-- 001_init.sql : โครงตารางทั้งหมดของระบบตรวจสภาพยานพาหนะ
-- (บันทึกเป็น UTF-8 แบบไม่มี BOM)

-- ===================== หน่วยงาน =====================
CREATE TABLE chk_organize (
  costctr   VARCHAR(8)   NOT NULL COMMENT 'รหัสหน่วยงาน',
  name      VARCHAR(128) NOT NULL,
  `longtext` VARCHAR(255) NOT NULL COMMENT 'ชื่อเต็ม',
  validfrom VARCHAR(10)  NOT NULL,
  validto   VARCHAR(10)  NOT NULL,
  status    TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '1=ใช้งาน 0=ปิด',
  PRIMARY KEY (costctr)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== สถานะ (โค้ดอ้างเลข id จึงใส่ค่าตายตัวไว้เลย) =====================
CREATE TABLE chk_status (
  id     INT          NOT NULL,
  status VARCHAR(255) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO chk_status (id, status) VALUES
  (1, 'รอตรวจ'),
  (2, 'กำลังตรวจ'),
  (3, 'บันทึกผล'),
  (4, 'ผู้ตรวจลงนาม'),
  (5, 'หน่วยงานลงนาม'),
  (6, 'เสร็จสิ้น'),
  (7, 'ส่งกลับแก้ไข');

-- ===================== แบบตรวจ (id 1-4 = แบบ 01, 02, 03, 04) =====================
CREATE TABLE chk_forms (
  id                 INT          NOT NULL AUTO_INCREMENT,
  form_title         VARCHAR(100) NOT NULL,
  version            INT          NOT NULL DEFAULT 1,
  status             TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '1=ใช้งาน 0=ปิด',
  tor_min_age_months INT          NOT NULL COMMENT 'อายุ(เดือน)ที่เกินแล้วต้องตรวจ ตรอ.',
  unfit_threshold    DECIMAL(5,2) NOT NULL DEFAULT 45.00 COMMENT 'ต่ำกว่านี้=ไม่ควรใช้ต่อ',
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ผู้ใช้งาน =====================
CREATE TABLE chk_users (
  user_id              INT          NOT NULL AUTO_INCREMENT,
  usercode             VARCHAR(20)  NOT NULL COMMENT 'รหัสพนักงาน = ชื่อผู้ใช้',
  password_hash        VARCHAR(255) NOT NULL COMMENT 'bcrypt hash',
  name                 VARCHAR(255) NOT NULL,
  `position`           VARCHAR(255) NULL,
  tel                  VARCHAR(20)  NULL,
  email                VARCHAR(255) NULL,
  orgid                VARCHAR(8)   NOT NULL,
  role                 ENUM('superadmin','admin','user') NOT NULL DEFAULT 'user',
  is_active            TINYINT(1)   NOT NULL DEFAULT 1,
  must_change_password TINYINT(1)   NOT NULL DEFAULT 1,
  failed_login_count   INT          NOT NULL DEFAULT 0,
  locked_until         DATETIME     NULL,
  last_login_at        DATETIME     NULL,
  password_changed_at  DATETIME     NULL,
  created_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_usercode (usercode),
  KEY idx_users_orgid (orgid),
  CONSTRAINT fk_users_org FOREIGN KEY (orgid) REFERENCES chk_organize (costctr)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ยานพาหนะ (เก็บถาวร ไม่ลบ ใช้ status=2 แทน) =====================
CREATE TABLE chk_vehicles (
  vehicle_id     INT          NOT NULL AUTO_INCREMENT,
  asset_no       VARCHAR(30)  NULL COMMENT 'เลขครุภัณฑ์',
  plate_no       VARCHAR(20)  NOT NULL,
  plate_province VARCHAR(50)  NOT NULL DEFAULT '' COMMENT 'ว่างเป็น ค่าว่าง ไม่ใช่ NULL เพื่อให้ UNIQUE ทำงาน',
  chassis_no     VARCHAR(50)  NULL,
  engine_no      VARCHAR(50)  NULL,
  brand          VARCHAR(100) NULL,
  model          VARCHAR(100) NULL,
  fuel_type      VARCHAR(30)  NULL,
  first_use_date DATE         NULL COMMENT 'ว่างได้ ถ้าไม่ทราบให้ผู้ตรวจกรอกอายุเอง',
  form_id        INT          NOT NULL COMMENT 'แบบตรวจที่ใช้กับรถคันนี้',
  orgid          VARCHAR(8)   NOT NULL COMMENT 'หน่วยงานเจ้าของรถ',
  status         TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '1=ใช้งาน 2=จำหน่าย',
  note           VARCHAR(255) NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (vehicle_id),
  UNIQUE KEY uq_vehicles_plate (plate_no, plate_province),
  KEY idx_vehicles_org_status (orgid, status),
  CONSTRAINT fk_vehicles_form FOREIGN KEY (form_id) REFERENCES chk_forms (id),
  CONSTRAINT fk_vehicles_org  FOREIGN KEY (orgid)   REFERENCES chk_organize (costctr)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== แผนการตรวจรายปี =====================
CREATE TABLE chk_checkupplan (
  id         INT         NOT NULL AUTO_INCREMENT,
  `year`     INT         NOT NULL,
  orgid      VARCHAR(11) NOT NULL,
  vehicle_id INT         NOT NULL,
  statusid   INT         NOT NULL DEFAULT 1,
  `create`   DATE        NULL,
  `update`   DATE        NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_plan_year_vehicle (`year`, vehicle_id), -- 1 คัน ต่อ 1 ปี ได้แผนเดียว
  KEY idx_plan_org_year (orgid, `year`),
  CONSTRAINT fk_plan_org     FOREIGN KEY (orgid)      REFERENCES chk_organize (costctr),
  CONSTRAINT fk_plan_vehicle FOREIGN KEY (vehicle_id) REFERENCES chk_vehicles (vehicle_id),
  CONSTRAINT fk_plan_status  FOREIGN KEY (statusid)   REFERENCES chk_status (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ผลการตรวจ (หัวเอกสาร) =====================
CREATE TABLE chk_inspections (
  inspection_id   INT          NOT NULL AUTO_INCREMENT,
  plan_id         INT          NOT NULL,
  inspection_date DATE         NOT NULL,
  summary_score   DECIMAL(5,2) NULL DEFAULT 0.00 COMMENT 'คะแนนรวม เต็ม 100',
  currentresult   VARCHAR(255) NULL,
  mile            INT UNSIGNED NULL COMMENT 'เลขไมล์ (กม.)',
  `general`       VARCHAR(512) NULL,
  summary_result  TEXT         NULL,
  attach_doc      TEXT         NULL,
  update_by       VARCHAR(255) NULL,
  plate_snapshot  VARCHAR(20)  NULL COMMENT 'ทะเบียน ณ วันที่ตรวจ',
  age_years       TINYINT UNSIGNED NULL,
  age_months      TINYINT UNSIGNED NULL COMMENT '0-11',
  age_source      ENUM('calculated','manual') NULL,
  age_score       DECIMAL(5,2) NULL,
  mile_score      DECIMAL(5,2) NULL,
  tor_required    TINYINT(1)   NULL COMMENT '1=ถึงเกณฑ์ต้องตรวจ ตรอ.',
  tor_result      TINYINT(1)   NULL COMMENT '1=ผ่าน 0=ไม่ผ่าน',
  is_unfit        TINYINT(1)   NULL COMMENT '1=ไม่ควรใช้ต่อ',
  return_count    INT          NOT NULL DEFAULT 0,
  locked_at       DATETIME     NULL COMMENT 'ลงนามครบ 3 คนแล้ว ห้ามแก้',
  PRIMARY KEY (inspection_id),
  UNIQUE KEY uq_inspections_plan (plan_id), -- 1 แผน ต่อ 1 ผลตรวจ
  CONSTRAINT fk_inspections_plan FOREIGN KEY (plan_id) REFERENCES chk_checkupplan (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== หมวดการตรวจ =====================
CREATE TABLE chk_inspectionitems (
  item_id     INT          NOT NULL AUTO_INCREMENT,
  item_name   VARCHAR(100) NOT NULL,
  total_score INT          NOT NULL COMMENT '40 / 20 / 10',
  form_id     INT          NOT NULL,
  status      TINYINT(1)   NOT NULL DEFAULT 1,
  item_type   ENUM('AGE_MILE','TOR','CHECKLIST') NOT NULL DEFAULT 'CHECKLIST',
  sort_order  INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (item_id),
  KEY idx_items_form (form_id, sort_order),
  CONSTRAINT fk_items_form FOREIGN KEY (form_id) REFERENCES chk_forms (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ข้อย่อยการตรวจ =====================
CREATE TABLE chk_inspectionsubitems (
  subitem_id   INT          NOT NULL AUTO_INCREMENT,
  subitem_name VARCHAR(255) NOT NULL,
  item_id      INT          NOT NULL,
  is_other     TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '1=แถว อื่นๆ (ไม่บังคับตอบ)',
  sort_order   INT          NOT NULL DEFAULT 0,
  status       TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (subitem_id),
  KEY idx_subitems_item (item_id, sort_order),
  CONSTRAINT fk_subitems_item FOREIGN KEY (item_id) REFERENCES chk_inspectionitems (item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== คะแนนรายหมวดของผลตรวจ =====================
CREATE TABLE chk_inspectiondetails (
  detail_id      INT          NOT NULL AUTO_INCREMENT,
  inspection_id  INT          NOT NULL,
  item_id        INT          NOT NULL,
  score_received DECIMAL(5,2) NULL DEFAULT NULL COMMENT 'NULL=ยังไม่มีคะแนน',
  remark         VARCHAR(100) NULL,
  score_source   ENUM('auto','manual') NOT NULL DEFAULT 'auto',
  scored_by      INT          NULL COMMENT 'ผู้ให้คะแนนด้วยมือ (superadmin)',
  PRIMARY KEY (detail_id),
  UNIQUE KEY uq_details_inspection_item (inspection_id, item_id),
  CONSTRAINT fk_details_inspection FOREIGN KEY (inspection_id) REFERENCES chk_inspections (inspection_id) ON DELETE CASCADE,
  CONSTRAINT fk_details_item       FOREIGN KEY (item_id)       REFERENCES chk_inspectionitems (item_id),
  CONSTRAINT fk_details_scored_by  FOREIGN KEY (scored_by)     REFERENCES chk_users (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ผลตรวจรายข้อย่อย =====================
CREATE TABLE chk_inspecsubdetails (
  subdetail_id INT          NOT NULL AUTO_INCREMENT,
  detail_id    INT          NOT NULL,
  subitem_id   INT          NOT NULL,
  level_score  INT          NULL COMMENT '1=ปกติ 0=ไม่ปกติ NULL=ยังไม่ตอบ',
  remark       VARCHAR(255) NULL COMMENT 'บังคับกรอกเมื่อ level_score=0 (ตรวจที่ server)',
  PRIMARY KEY (subdetail_id),
  UNIQUE KEY uq_subdetails_detail_subitem (detail_id, subitem_id),
  CONSTRAINT fk_subdetails_detail  FOREIGN KEY (detail_id)  REFERENCES chk_inspectiondetails (detail_id) ON DELETE CASCADE,
  CONSTRAINT fk_subdetails_subitem FOREIGN KEY (subitem_id) REFERENCES chk_inspectionsubitems (subitem_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ผู้ลงนาม (3 คนต่อ 1 ผลตรวจ) =====================
CREATE TABLE chk_inspectors (
  id             INT          NOT NULL AUTO_INCREMENT,
  inspection_id  INT          NOT NULL,
  order_approve  INT          NOT NULL COMMENT '1=ผู้ตรวจ 2=admin หน่วยงานเดียวกัน 3=superadmin',
  inspector_id   INT          NOT NULL,
  inspector_name VARCHAR(255) NULL COMMENT 'สำเนา ณ ตอนลงนาม',
  inspector_pos  VARCHAR(255) NULL,
  inspector_tel  VARCHAR(20)  NULL,
  status         INT          NOT NULL DEFAULT 0 COMMENT '0=ยังไม่ลงนาม 1=ลงนามแล้ว',
  approve_date   TIMESTAMP    NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_inspectors_order (inspection_id, order_approve),
  UNIQUE KEY uq_inspectors_person (inspection_id, inspector_id), -- 3 คนต้องคนละคน
  CONSTRAINT fk_inspectors_inspection FOREIGN KEY (inspection_id) REFERENCES chk_inspections (inspection_id) ON DELETE CASCADE,
  CONSTRAINT fk_inspectors_user       FOREIGN KEY (inspector_id)  REFERENCES chk_users (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ไฟล์แนบ =====================
CREATE TABLE chk_inspectionfiles (
  id            INT          NOT NULL AUTO_INCREMENT,
  inspection_id INT          NOT NULL,
  file_index    INT          NULL,
  file_title    VARCHAR(255) NULL,
  file_path     VARCHAR(255) NOT NULL,
  uploaded_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_files_inspection (inspection_id),
  CONSTRAINT fk_files_inspection FOREIGN KEY (inspection_id) REFERENCES chk_inspections (inspection_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ตารางช่วงคะแนนอายุ/ระยะทาง =====================
CREATE TABLE chk_scorebands (
  band_id     INT          NOT NULL AUTO_INCREMENT,
  form_id     INT          NOT NULL,
  band_type   ENUM('AGE','MILEAGE') NOT NULL COMMENT 'AGE=เดือน MILEAGE=กม.',
  over_value  INT          NULL COMMENT 'ขอบล่าง (ไม่รวม) NULL=ช่วงแรก',
  up_to_value INT          NULL COMMENT 'ขอบบน (รวม) NULL=ไม่จำกัด',
  score       DECIMAL(5,2) NOT NULL,
  PRIMARY KEY (band_id),
  KEY idx_bands_form_type (form_id, band_type),
  CONSTRAINT fk_bands_form FOREIGN KEY (form_id) REFERENCES chk_forms (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== ประวัติการตีกลับ =====================
CREATE TABLE chk_inspectionreturns (
  return_id     INT          NOT NULL AUTO_INCREMENT,
  inspection_id INT          NOT NULL,
  round_no      INT          NOT NULL,
  returned_by   INT          NOT NULL,
  returned_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reason        VARCHAR(500) NOT NULL,
  snapshot      TEXT         NULL COMMENT 'JSON สำเนาลายเซ็น+คะแนนก่อนรีเซ็ต',
  PRIMARY KEY (return_id),
  KEY idx_returns_inspection (inspection_id),
  CONSTRAINT fk_returns_inspection FOREIGN KEY (inspection_id) REFERENCES chk_inspections (inspection_id) ON DELETE CASCADE,
  CONSTRAINT fk_returns_user       FOREIGN KEY (returned_by)   REFERENCES chk_users (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ===================== บันทึกการใช้งาน =====================
CREATE TABLE chk_auditlogs (
  log_id       BIGINT       NOT NULL AUTO_INCREMENT,
  user_id      INT          NULL,
  action       VARCHAR(50)  NOT NULL,
  target_table VARCHAR(64)  NULL,
  target_id    VARCHAR(64)  NULL,
  detail       TEXT         NULL,
  ip_address   VARCHAR(45)  NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (log_id),
  KEY idx_audit_target (target_table, target_id),
  KEY idx_audit_user (user_id),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES chk_users (user_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;