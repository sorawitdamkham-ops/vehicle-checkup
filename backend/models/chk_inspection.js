const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const { decimalColumn } = require("./_decimal");

const ChkInspection = sequelize.define(
  "ChkInspection",
  {
    inspection_id: { type: DataTypes.INTEGER, autoIncrement: true, allowNull: false, primaryKey: true },
    plan_id: { type: DataTypes.INTEGER, allowNull: false },
    inspection_date: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    summary_score: decimalColumn("summary_score", 5, 2, { allowNull: true, defaultValue: 0 }),
    currentresult: { type: DataTypes.STRING(255), allowNull: true, defaultValue: "" },
    mile: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true }, // เดิมเป็นข้อความ ตอนนี้เป็นตัวเลข (กม.)
    general: { type: DataTypes.STRING(512), allowNull: true, defaultValue: "" },
    summary_result: { type: DataTypes.TEXT, allowNull: true },
    attach_doc: { type: DataTypes.TEXT, allowNull: true },
    update_by: { type: DataTypes.STRING(255), allowNull: true },
    // สำเนาเลขที่ระบุตัวรถ ณ ตอนส่งผล (plate_snapshot มีตั้งแต่ 001, อีก 2 ช่อง migration 017)
    // รายงานย้อนหลังต้องแสดงเลขตอนตรวจ ไม่ใช่เลขปัจจุบันที่อาจเปลี่ยนไปแล้ว
    plate_snapshot: { type: DataTypes.STRING(20), allowNull: true },
    asset_no_snapshot: { type: DataTypes.STRING(30), allowNull: true },
    // สีที่ผู้ตรวจยืนยัน ณ ตอนตรวจ (migration 023) ใบรายงานใช้ค่านี้ก่อนสีปัจจุบันของรถ
    color_snapshot: { type: DataTypes.STRING(50), allowNull: true },
    plate_province_snapshot: { type: DataTypes.STRING(50), allowNull: true },
    // สำเนาฝ่าย ณ ตอนส่งผล (migration 018) รถบางคันสังกัดถึงระดับฝ่ายเท่านั้น
    orgid_snapshot: { type: DataTypes.STRING(8), allowNull: true },
    org_name_snapshot: { type: DataTypes.STRING(128), allowNull: true },
    org_abbr_snapshot: { type: DataTypes.STRING(20), allowNull: true },
    // เหตุผลที่ถ่ายรูปประกอบการตรวจไม่ได้ รายช่อง (migration 019) เช่น {"6": "..."}
    // เลิกใช้แล้ว: ช่องบังคับต้องแนบรูปจริงเท่านั้น โค้ดไม่อ่านและไม่เขียนคอลัมน์นี้อีก
    // คงไว้ในโมเดลให้ตรงกับตารางจริง จนกว่าจะมี migration ลบคอลัมน์
    photo_missing_reasons: { type: DataTypes.JSON, allowNull: true },
    // สำเนาเกณฑ์คะแนน ณ ตอนเริ่มตรวจ (migration 022) ดู services/criteriaService.js
    criteria_snapshot: { type: DataTypes.JSON, allowNull: true },
    // สำเนาสังกัดระดับกอง/แผนก ณ ตอนส่งผล (migration 015)
    // เก็บทั้ง id และชื่อ เพราะ id ตอบว่า "หน่วยไหน" ส่วนชื่อตอบว่า "ตอนนั้นเรียกว่าอะไร"
    // ซึ่งต่างกันจริง เพราะ กฟผ. เปลี่ยนชื่อและควบหน่วยงานได้
    unit_id_snapshot: { type: DataTypes.INTEGER, allowNull: true },
    division_snapshot: { type: DataTypes.STRING(128), allowNull: true },
    section_snapshot: { type: DataTypes.STRING(128), allowNull: true },
    // ตัวย่อกอง คู่กับ division_snapshot (migration 030) ใช้ในไฟล์ Excel
    division_abbr_snapshot: { type: DataTypes.STRING(128), allowNull: true },
    // ตัวย่อหน่วยงานชั้นลึกสุด ณ ตอนส่งผล (migration 029) รถที่ขึ้นตรงกับฝ่ายเก็บตัวย่อฝ่าย
    unit_abbr_snapshot: { type: DataTypes.STRING(128), allowNull: true },
    age_years: { type: DataTypes.TINYINT.UNSIGNED, allowNull: true },
    age_months: { type: DataTypes.TINYINT.UNSIGNED, allowNull: true },
    age_source: { type: DataTypes.ENUM("calculated", "manual"), allowNull: true },
    age_score: decimalColumn("age_score", 5, 2, { allowNull: true }),
    mile_score: decimalColumn("mile_score", 5, 2, { allowNull: true }),
    tor_required: { type: DataTypes.TINYINT, allowNull: true },
    tor_result: { type: DataTypes.TINYINT, allowNull: true },
    // การดัดแปลงรถ ไม่มีผลต่อคะแนน เป็นข้อมูลบันทึกไว้เท่านั้น
    // null = ยังไม่ตอบ ซึ่งต่างจาก 0 ที่ตอบแล้วว่าไม่มี
    is_modified: { type: DataTypes.TINYINT, allowNull: true },
    modify_note: { type: DataTypes.STRING(512), allowNull: true },
    // คำรับรองของผู้บันทึก ตั้งค่าเฉพาะตอนส่งผล และต้องล้างเมื่อผลถูกตีกลับ
    // เก็บสำเนาชื่อและสำเนาข้อความไว้ เพื่อให้หลักฐานยังอ่านได้ถ้าคนหรือถ้อยคำเปลี่ยน
    certified_at: { type: DataTypes.DATE, allowNull: true },
    certified_by: { type: DataTypes.INTEGER, allowNull: true },
    certified_name: { type: DataTypes.STRING(255), allowNull: true },
    certified_text: { type: DataTypes.STRING(512), allowNull: true },
    is_unfit: { type: DataTypes.TINYINT, allowNull: true },
    return_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    locked_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "chk_inspections", timestamps: false }
);

module.exports = ChkInspection;