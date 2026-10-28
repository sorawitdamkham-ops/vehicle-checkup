const { DataTypes } = require("sequelize");

// MySQL ส่ง DECIMAL กลับมาเป็นข้อความ เช่น "75.50"
// ตัวช่วยนี้ประกาศคอลัมน์ DECIMAL ที่แปลงเป็นตัวเลขให้อัตโนมัติตอนอ่านค่า
function decimalColumn(name, precision, scale, options = {}) {
  return {
    type: DataTypes.DECIMAL(precision, scale),
    ...options,
    get() {
      const v = this.getDataValue(name);
      return v === null || v === undefined ? v : Number(v);
    },
  };
}

module.exports = { decimalColumn };