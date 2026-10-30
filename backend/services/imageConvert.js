// แปลงรูป HEIC/HEIF ของ iPhone ให้เป็น JPEG ตอนอัปโหลด
//
// ทำไมต้องแปลง ไม่ใช่แค่เรื่องความสะดวก
//   pdf-lib ที่ใช้สร้างรายงานฝังรูปได้แค่ JPEG กับ PNG
//   และ canvas ของ Chrome (ที่ shrinkToJpeg ใน pdfGenerator ใช้ย่อรูป)
//   ถอดรหัส HEIC ไม่ได้เลย
//   ถ้าเก็บไฟล์ HEIC ไว้ตามนั้น หน้าเว็บจะแสดงรูปไม่ขึ้น และรายงาน PDF จะพัง
//
// แปลงที่ฝั่งเซิร์ฟเวอร์ ไม่ใช่ที่เบราว์เซอร์ เพราะไลบรารีถอดรหัส HEIC
// มีขนาดหลัก MB ถ้าเอาไปไว้ที่หน้าเว็บจะกระทบทุกครั้งที่มีคนเปิดแอป
// ไม่ใช่แค่ตอนอัปโหลดรูป
//
// ใช้ heic-convert ไม่ใช่ sharp เพราะไบนารีสำเร็จของ sharp ไม่มีความสามารถ
// อ่าน HEIF (ติดเรื่องสิทธิบัตร HEVC) ถ้าจะใช้ต้องคอมไพล์ libvips เอง
// ซึ่งบน Windows ยุ่งมาก ส่วน heic-convert เป็น JavaScript ล้วน ติดตั้งแล้วใช้ได้เลย
//
// ผลลัพธ์ที่ต้องการคือกฎที่ว่า "ไฟล์รูปที่เก็บในระบบเป็น JPEG/PNG/WEBP เสมอ"
// เพื่อให้โค้ดปลายน้ำทั้งหมดไม่ต้องรู้เลยว่ามี HEIC มาเกี่ยวข้อง
const fs = require("fs");
const path = require("path");
const convert = require("heic-convert");

// คุณภาพ JPEG ที่แปลงออกมา 0.85 เป็นจุดที่ตาแยกไม่ออกจากต้นฉบับ
// แต่ไฟล์ไม่บานเกินไป (HEIC บีบอัดเก่งกว่า JPEG มาก ไฟล์จะใหญ่ขึ้นหลังแปลงอยู่แล้ว)
const JPEG_QUALITY = 0.85;

const HEIC_EXTENSIONS = new Set([".heic", ".heif"]);
const HEIC_MIME_TYPES = new Set(["image/heic", "image/heif", "image/heic-sequence"]);

/**
 * เป็นไฟล์ HEIC/HEIF หรือไม่
 *
 * ต้องดูนามสกุลด้วย ไม่ใช่ดู mimetype อย่างเดียว
 * เพราะบางเบราว์เซอร์ส่ง .heic มาเป็น application/octet-stream คือไม่บอกชนิดเลย
 * ถ้าเช็คแต่ mimetype ไฟล์ที่เราตั้งใจรับจะถูกปฏิเสธ
 */
function isHeic(filename, mimetype) {
  const ext = path.extname(filename || "").toLowerCase();
  if (HEIC_EXTENSIONS.has(ext)) return true;
  return HEIC_MIME_TYPES.has(String(mimetype || "").toLowerCase());
}

/**
 * แปลงไฟล์ HEIC ที่อยู่ในดิสก์แล้วให้เป็น JPEG
 *
 * ถ้าไฟล์ไม่ใช่ HEIC จะคืนชื่อไฟล์เดิมกลับไปเฉย ๆ ไม่ทำอะไร
 * ผู้เรียกจึงเรียกได้เสมอโดยไม่ต้องเช็คก่อน
 *
 * สำเร็จแล้วจะลบไฟล์ต้นฉบับทิ้ง เหลือแต่ .jpg
 * ล้มเหลวจะโยน error ออกไป โดยไฟล์ต้นฉบับยังอยู่ให้ผู้เรียกเก็บกวาด
 *
 * @param {string} dir      โฟลเดอร์ที่ไฟล์อยู่
 * @param {string} filename ชื่อไฟล์ (ไม่มี path)
 * @param {string} mimetype mimetype ที่เบราว์เซอร์แจ้งมา (อาจไม่ตรงความจริง)
 * @returns {Promise<string>} ชื่อไฟล์ที่ควรใช้ต่อ
 */
async function convertHeicToJpeg(dir, filename, mimetype) {
  if (!isHeic(filename, mimetype)) return filename;

  const sourcePath = path.join(dir, filename);
  const base = path.basename(filename, path.extname(filename));
  const targetName = `${base}.jpg`;
  const targetPath = path.join(dir, targetName);

  const input = await fs.promises.readFile(sourcePath);
  const output = await convert({ buffer: input, format: "JPEG", quality: JPEG_QUALITY });
  await fs.promises.writeFile(targetPath, Buffer.from(output));

  // ต้นฉบับไม่มีประโยชน์อีกแล้ว และไม่มีอะไรในระบบอ่านมันได้
  // ลบไม่สำเร็จไม่ถือว่างานล้มเหลว เพราะ .jpg ที่ต้องการมีแล้ว
  try {
    await fs.promises.unlink(sourcePath);
  } catch (err) {
    console.error("ลบไฟล์ HEIC ต้นฉบับไม่สำเร็จ:", sourcePath, err.message);
  }

  return targetName;
}

module.exports = { isHeic, convertHeicToJpeg };
