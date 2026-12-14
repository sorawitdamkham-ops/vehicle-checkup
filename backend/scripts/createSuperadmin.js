// สร้างผู้ดูแลระบบ (superadmin) คนแรกในฐานใหม่ ผ่านบรรทัดคำสั่ง (2026-12-14)
//
// ฐานที่สร้างใหม่จาก migrate + seed --ref-only ยังไม่มีผู้ใช้สักคน
// แต่หน้านำเข้าผู้ใช้ต้องเข้าสู่ระบบเป็น superadmin ก่อน สคริปต์นี้จึงสร้างคนแรกให้
// คนที่เหลือนำเข้าจากไฟล์ Excel ที่หน้าเว็บตามปกติ
//
// วิธีใช้ (สั่งจากโฟลเดอร์ backend หลังนำเข้าผังองค์กรแล้ว เพราะต้องรู้ว่าสังกัดหน่วยงานไหน)
//   npm run create:superadmin -- <รหัสพนักงาน> --name "ชื่อ สกุล" --email "x@egat.co.th" --unit "กพน-ห."
//   ตัวเลือก
//     --unit          ตัวย่อหรือรหัส cost center ของ ฝ่าย / กอง / แผนก ที่สังกัด (จำเป็น)
//     --position      ตำแหน่ง
//     --tel           เบอร์มือถือ
//     --set-password  ตั้งรหัสผ่านตอนนี้เลย (ถามให้พิมพ์ 2 ครั้ง ไม่โชว์บนจอ)
//                     ไม่ใส่ = ไม่มีรหัสผ่าน ให้กด "สร้างรหัสผ่านครั้งแรก" ที่หน้าเข้าสู่ระบบ แล้วรับ OTP ทางอีเมล
//                     ใช้ตอนที่ยังส่งอีเมลไม่ได้
//     --dry-run       ตรวจข้อมูลและบอกสิ่งที่จะทำ แต่ไม่เขียนฐานข้อมูล
//
// ฐานที่เขียนคือ DEV_DB_NAME (หรือ PROD_DB_NAME เมื่อ NODE_ENV=production) ใน .env สคริปต์พิมพ์ชื่อฐานให้เห็นก่อนเสมอ
// ถ้ารหัสพนักงานนี้มีอยู่แล้ว: เปลี่ยนสิทธิ์เป็น superadmin และเปิดใช้งาน ไม่สร้างซ้ำ ไม่ลบอะไร
// กติกาข้อมูลผู้ใช้ใช้ชุดเดียวกับหน้าจัดการผู้ใช้ (services/userRules.js)
const path = require("path");
const readline = require("readline");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const bcrypt = require("bcryptjs");
const { sequelize, ChkUser, ChkOrganize, ChkOrgUnit } = require("../models");
const { validateUser } = require("../services/userRules");

const MIN_PASSWORD_LEN = 8; // เท่ากับหน้าตั้งรหัสผ่าน (controllers/passwordResetController.js)

// ---------- อ่านอาร์กิวเมนต์ ----------
function parseArgs(argv) {
  const out = { flags: new Set() };
  const valued = new Set(["--name", "--email", "--unit", "--position", "--tel"]);
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (valued.has(a)) {
      out[a.slice(2)] = argv[i + 1];
      i += 1;
    } else if (a.startsWith("--")) {
      out.flags.add(a);
    } else if (!out.usercode) {
      out.usercode = a;
    }
  }
  return out;
}

// ---------- หาหน่วยงานจากตัวย่อหรือรหัส ----------
// กอง/แผนก (chk_orgunit) ก่อน แล้วค่อยฝ่าย (chk_organize) / ได้หลายแห่งให้ระบุด้วยรหัสแทน
async function resolveUnit(text) {
  const key = String(text || "").trim();
  if (!key) return { error: "กรุณาระบุ --unit (ตัวย่อหรือรหัสของ ฝ่าย / กอง / แผนก ที่สังกัด)" };

  const units = await ChkOrgUnit.findAll({
    where: sequelize.or({ abbr: key }, { costctr: key }),
    attributes: ["unit_id", "orgid", "costctr", "abbr", "name", "unit_type"],
  });
  if (units.length > 1) {
    const list = units.map((u) => `  ${u.costctr}  ${u.unit_type} ${u.abbr || ""} ${u.name}`).join("\n");
    return { error: `ตัวย่อ "${key}" ตรงกับหลายหน่วยงาน ให้ระบุด้วยรหัสแทน:\n${list}` };
  }
  if (units.length === 1) {
    const u = units[0];
    return { orgid: u.orgid, unit_id: u.unit_id, label: `${u.unit_type} ${u.abbr || u.name} (${u.costctr})` };
  }

  const orgs = await ChkOrganize.findAll({
    where: sequelize.or({ abbr: key }, { costctr: key }),
    attributes: ["costctr", "abbr", "name"],
  });
  if (orgs.length > 1) {
    const list = orgs.map((o) => `  ${o.costctr}  ${o.abbr || ""} ${o.name}`).join("\n");
    return { error: `ตัวย่อ "${key}" ตรงกับหลายฝ่าย ให้ระบุด้วยรหัสแทน:\n${list}` };
  }
  if (orgs.length === 1) {
    const o = orgs[0];
    return { orgid: o.costctr, unit_id: null, label: `ฝ่าย ${o.abbr || o.name} (${o.costctr})` };
  }

  const [[count]] = await sequelize.query("SELECT COUNT(*) AS n FROM chk_organize");
  if (!Number(count.n)) {
    return { error: "ฐานนี้ยังไม่มีผังองค์กร ให้รัน npm run import:orgs ก่อน" };
  }
  return { error: `ไม่พบหน่วยงาน "${key}" ในฐานนี้` };
}

// ---------- ถามรหัสผ่าน (ไม่โชว์ตัวอักษรบนจอ) ----------
// ใช้ readline ตัวเดียวถามทั้ง 2 ครั้ง ถ้าเปิดใหม่ทุกครั้ง ตัวแรกจะกินข้อมูลที่ส่งผ่าน pipe ไปหมด
// พิมพ์จากหน้าจอ: ซ่อนตัวอักษร / ส่งผ่าน pipe: อ่านทีละบรรทัดตามปกติ
async function askPassword() {
  const tty = !!process.stdin.isTTY;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: tty });
  let prompt = "";
  if (tty) {
    rl._writeToOutput = (s) => {
      if (s.includes(prompt)) rl.output.write(prompt);
    };
  }
  const lines = tty ? null : rl[Symbol.asyncIterator]();
  const ask = async (question) => {
    prompt = question;
    if (!tty) {
      process.stdout.write(question + "\n");
      const { value } = await lines.next();
      return value || "";
    }
    const answer = await new Promise((resolve) => rl.question(question, resolve));
    process.stdout.write("\n");
    return answer;
  };

  try {
    const first = await ask(`ตั้งรหัสผ่าน (อย่างน้อย ${MIN_PASSWORD_LEN} ตัว): `);
    if (first.length < MIN_PASSWORD_LEN) throw new Error(`รหัสผ่านต้องยาวอย่างน้อย ${MIN_PASSWORD_LEN} ตัวอักษร`);
    const second = await ask("พิมพ์รหัสผ่านอีกครั้ง: ");
    if (first !== second) throw new Error("รหัสผ่านสองครั้งไม่ตรงกัน");
    return bcrypt.hash(first, 10);
  } finally {
    rl.close();
  }
}

// ---------- main ----------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = args.flags.has("--dry-run");
  const setPassword = args.flags.has("--set-password");

  console.log(`ฐานข้อมูล: ${sequelize.getDatabaseName()}`);
  console.log(dryRun ? "โหมด: ซ้อม (--dry-run) ไม่เขียนฐานข้อมูล" : "โหมด: เขียนจริง");

  const unit = await resolveUnit(args.unit);
  if (unit.error) throw new Error(unit.error);

  const input = {
    usercode: args.usercode,
    name: args.name,
    email: args.email,
    position: args.position,
    tel: args.tel,
    orgid: unit.orgid,
    role: "superadmin",
    is_active: 1,
  };
  const errors = validateUser(input, { isNew: true });
  if (errors.length) throw new Error(`ข้อมูลไม่ครบหรือไม่ถูกต้อง\n  - ${errors.join("\n  - ")}`);

  const usercode = String(args.usercode).trim();
  const existing = await ChkUser.findOne({ where: { usercode } });

  console.log(`\nรหัสพนักงาน  ${usercode}`);
  console.log(`ชื่อ         ${String(args.name).trim()}`);
  console.log(`อีเมล        ${String(args.email).trim()}`);
  console.log(`สังกัด       ${unit.label}`);
  console.log(`สิทธิ์        superadmin (ใช้งานได้ทุกปี ไม่ต้องให้สิทธิ์รายปี)`);
  console.log(existing
    ? `\nมีรหัสพนักงานนี้อยู่แล้ว (สิทธิ์เดิม ${existing.role}) จะเปลี่ยนเป็น superadmin และเปิดใช้งาน`
    : "\nยังไม่มีในระบบ จะเพิ่มใหม่");
  console.log(setPassword
    ? "รหัสผ่าน: ตั้งตอนนี้"
    : existing
      ? "รหัสผ่าน: ไม่เปลี่ยน"
      : "รหัสผ่าน: ยังไม่มี ให้กด \"สร้างรหัสผ่านครั้งแรก\" ที่หน้าเข้าสู่ระบบ แล้วรับ OTP ทางอีเมล");

  if (dryRun) {
    console.log("\nซ้อมเสร็จ ไม่มีการเขียนฐานข้อมูล");
    return;
  }

  const passwordHash = setPassword ? await askPassword() : null;
  const row = {
    name: String(args.name).trim(),
    email: String(args.email).trim(),
    position: args.position ? String(args.position).trim() : null,
    tel: args.tel ? String(args.tel).trim() : null,
    orgid: unit.orgid,
    unit_id: unit.unit_id,
    role: "superadmin",
    is_active: 1,
  };
  if (passwordHash) {
    Object.assign(row, { password_hash: passwordHash, password_changed_at: new Date() });
  }

  if (existing) {
    await ChkUser.update(row, { where: { user_id: existing.user_id } });
  } else {
    // ไม่มีรหัสผ่าน: "!" ไม่ใช่ bcrypt hash จึงล็อกอินด้วยรหัสใด ๆ ไม่ได้ (แบบเดียวกับการเพิ่มผู้ใช้ที่หน้าเว็บ)
    await ChkUser.create({ usercode, password_hash: "!", ...row });
  }

  console.log(`\n${existing ? "แก้ไข" : "เพิ่ม"}ผู้ดูแลระบบเรียบร้อย`);
  console.log(passwordHash
    ? "เข้าสู่ระบบด้วยรหัสพนักงานและรหัสผ่านที่เพิ่งตั้งได้เลย"
    : existing
      ? "เข้าสู่ระบบด้วยรหัสผ่านเดิม"
      : "ขั้นต่อไป: หน้าเข้าสู่ระบบ > สร้างรหัสผ่านครั้งแรก / ลืมรหัสผ่าน > รับ OTP ทางอีเมล");
}

main()
  .then(() => sequelize.close())
  .catch(async (error) => {
    console.error(`\nไม่สำเร็จ: ${error.message}`);
    await sequelize.close();
    process.exitCode = 1;
  });
