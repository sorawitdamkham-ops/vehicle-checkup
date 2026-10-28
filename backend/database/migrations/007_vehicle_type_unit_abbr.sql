-- แผนข้อ 5.1: เตรียมโครงสร้างให้หน้า CRUD รถ/หน่วยงาน และตัว import ภายหลัง
--
--   1) chk_vehicles.vehicle_type  ลักษณะ/ประเภทรถ ที่ข้อมูลจริงมีมาให้แต่ยังไม่มีที่เก็บ
--   2) chk_vehicles.unit_id       กอง/แผนกที่ดูแลรถ (orgid ยังเป็นฝ่ายเหมือนเดิม)
--   3) abbr ในตารางหน่วยงาน        ตัวย่อ เช่น อปภ. / หบพ-ห. ไว้ให้ import จับคู่
--   4) asset_no ห้ามซ้ำ            เลข กฟผ. เป็นเลขทรัพย์สิน ใช้เป็นตัวระบุตอน import

-- ===================== รถ =====================
ALTER TABLE chk_vehicles
  ADD COLUMN vehicle_type VARCHAR(150) NULL
    COMMENT 'ลักษณะ/ประเภท เช่น รถตรวจการณ์ กระบะบรรทุก' AFTER model,
  ADD COLUMN unit_id INT NULL
    COMMENT 'กอง/แผนกที่ดูแล (chk_orgunit) ส่วน orgid ยังเป็นฝ่าย' AFTER orgid,
  ADD KEY fk_vehicles_unit (unit_id),
  ADD CONSTRAINT fk_vehicles_unit FOREIGN KEY (unit_id) REFERENCES chk_orgunit (unit_id);

-- เลข กฟผ. ห้ามซ้ำ แต่ปล่อยว่างได้ (MySQL ยอมให้ NULL ซ้ำกันใน UNIQUE)
-- ถ้าภายหลังพบว่าของจริงมีเลขซ้ำได้ ให้ลบด้วย
--   ALTER TABLE chk_vehicles DROP INDEX uq_vehicles_asset_no;
ALTER TABLE chk_vehicles
  ADD UNIQUE KEY uq_vehicles_asset_no (asset_no);

-- ===================== หน่วยงาน =====================
-- ตัวย่อห้ามซ้ำภายในตารางเดียวกัน (ปล่อยว่างได้)
ALTER TABLE chk_organize
  ADD COLUMN abbr VARCHAR(20) NULL COMMENT 'ตัวย่อฝ่าย เช่น อปภ.' AFTER name,
  ADD UNIQUE KEY uq_organize_abbr (abbr);

ALTER TABLE chk_orgunit
  ADD COLUMN abbr VARCHAR(20) NULL COMMENT 'ตัวย่อกอง/แผนก เช่น หบพ-ห.' AFTER name,
  ADD UNIQUE KEY uq_orgunit_abbr (abbr);
