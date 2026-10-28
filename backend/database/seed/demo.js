// ข้อมูลตัวอย่างสำหรับทดสอบ (สมมติทั้งหมด ไม่ใช่ข้อมูลของบุคคลหรือรถจริง)

// [รหัสหน่วยงาน, ชื่อฝ่าย, ตัวย่อ]
const ORGS = [
    ["O0001", "กพน.-ห.", "กพน.-ห."],
    ["O0002", "ฝ่ายสนับสนุนภาคเหนือ", "อสน."],
    ["O0003", "ฝ่ายสนับสนุนภาคกลาง", "อสก."],
    ["O0004", "ฝ่ายสนับสนุนภาคตะวันออกเฉียงเหนือ", "อสอ."],
    ["O0005", "ฝ่ายสนับสนุนภาคใต้", "อสต."],
];

// ---------- ผู้ใช้ 23 คน: superadmin 3 (O0001) + หน่วยงานละ admin 2 + user 3 (O0002-O0005)
const FIRST_NAMES = [
    "สมชาย", "สมหญิง", "ประเสริฐ", "วิภา", "ธนา", "นภา", "อนันต์", "กมล", "สุรชัย", "พรทิพย์",
    "วีระ", "ลลิตา", "ชาญชัย", "มณี", "ธีรพงษ์", "สุดา", "ปิยะ", "รัตนา", "ณัฐ", "อรุณ",
    "เกศินี", "ภาณุ", "จินตนา",
];
const LAST_NAMES = [
    "ใจดี", "สุขสันต์", "แก้วมณี", "ทองดี", "รุ่งเรือง", "ศรีสุข", "บุญมา", "วงศ์ไทย", "พิทักษ์", "สมบัติ",
];

function buildUsers() {
    const users = [];
    const add = (usercode, orgid, role, position) => {
        const i = users.length;
        users.push({
            usercode, orgid, role, position,
            name: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3 + 1) % LAST_NAMES.length]}`,
            tel: `081-000-${String(i + 1).padStart(4, "0")}`,
            email: `user${usercode}@example.com`,
        });
    };

    ["100001", "100002", "100003"].forEach((code, k) =>
        add(code, "O0001", "superadmin", k === 0 ? "หัวหน้าส่วน" : "วิศวกร")
    );

    for (let o = 2; o <= 5; o++) {
        for (let k = 1; k <= 5; k++) {
            // รหัส: เลขหน่วยงาน + 0000 + ลำดับ เช่น 200001-200005 (admin ทั้งหมด)
            const role = "admin";
            const position = k === 1 ? "วิศวกร" : k === 2 ? "หัวหน้างาน" : "เจ้าหน้าที่";
            add(`${o}0000${k}`, `O000${o}`, role, position);
        }
    }
    return users;
}

// ---------- รถ 60 คัน (ผลสุ่มแบบคงที่ รันกี่ครั้งก็ได้ชุดเดิม)
const CARS = [
    ["Toyota", "Hilux Revo", "ดีเซล"], ["Isuzu", "D-Max", "ดีเซล"], ["Toyota", "Fortuner", "ดีเซล"],
    ["Mitsubishi", "Triton", "ดีเซล"], ["Ford", "Ranger", "ดีเซล"], ["Nissan", "Navara", "ดีเซล"],
    ["Toyota", "Camry", "เบนซิน"], ["Honda", "City", "เบนซิน"], ["Toyota", "Yaris Ativ", "เบนซิน"],
    ["MG", "ZS EV", "ไฟฟ้า"], ["Toyota", "Commuter", "ดีเซล"], ["Mazda", "BT-50", "ดีเซล"],
];
const MOTOS = [
    ["Honda", "Wave 110i", "เบนซิน"], ["Honda", "Click 125i", "เบนซิน"], ["Yamaha", "Spark 115i", "เบนซิน"],
    ["Honda", "PCX 160", "เบนซิน"], ["Yamaha", "Aerox", "เบนซิน"], ["Suzuki", "Smash", "เบนซิน"],
];
const PLATE_LETTERS = ["ก", "ข", "ค", "ง", "จ", "ช", "ฎ", "ฒ", "ณ", "ด", "ต", "ถ", "ท", "ธ", "น", "บ", "ผ", "ฝ", "พ", "ฟ", "ม", "ย", "ร"];
const PROVINCES = ["กรุงเทพมหานคร", "เชียงใหม่", "นนทบุรี", "ปทุมธานี", "ขอนแก่น", "นครราชสีมา", "ชลบุรี", "สงขลา", "ภูเก็ต", "พิษณุโลก"];
const ORG_CODES = ORGS.map((o) => o[0]);

// ตัวสุ่มแบบกำหนด seed ได้ (ได้ลำดับตัวเลขชุดเดิมทุกครั้ง)
function mulberry32(seed) {
    return function () {
        seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function buildVehicles(total = 60) {
    const rand = mulberry32(20260701);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const used = new Set();
    const list = [];

    for (let i = 1; i <= total; i++) {
        const isMoto = i % 4 === 0; // ทุกคันที่ 4 เป็นจักรยานยนต์ (ประมาณ 25%)
        const formId = isMoto ? 4 : pick([1, 2, 3]);
        const [brand, model, fuel] = pick(isMoto ? MOTOS : CARS);

        // ทะเบียนต้องไม่ซ้ำ (ทะเบียน + จังหวัด)
        let plate, province;
        do {
            const letters = pick(PLATE_LETTERS) + pick(PLATE_LETTERS);
            const digits = String(1000 + Math.floor(rand() * 9000));
            plate = isMoto ? `${1 + Math.floor(rand() * 9)}${letters} ${digits}` : `${letters} ${digits}`;
            province = pick(PROVINCES);
        } while (used.has(`${plate}|${province}`));
        used.add(`${plate}|${province}`);

        // ประมาณ 10% ไม่ทราบวันเริ่มใช้งาน (ให้ผู้ตรวจกรอกอายุเอง)
        const unknownDate = rand() < 0.1;
        const y = 2008 + Math.floor(rand() * 18); // 2008-2025
        const m = 1 + Math.floor(rand() * 12);
        const d = 1 + Math.floor(rand() * 28);
        const firstUse = unknownDate ? null : `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

        list.push({
            asset_no: `VH-${String(i).padStart(4, "0")}`,
            plate_no: plate,
            plate_province: province,
            chassis_no: `MR0SEED${String(i).padStart(10, "0")}`,
            engine_no: `ENG${String(i).padStart(7, "0")}`,
            brand, model, fuel_type: fuel,
            first_use_date: firstUse,
            form_id: formId,
            orgid: ORG_CODES[i % ORG_CODES.length],
            status: rand() < 0.08 ? 2 : 1, // ประมาณ 8% จำหน่ายแล้ว
        });
    }
    return list;
}

module.exports = { ORGS, buildUsers, buildVehicles };