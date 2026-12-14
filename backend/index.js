require("dotenv").config();

const express = require("express");
const fs = require("fs");
const path = require("path");
const bodyParser = require("body-parser");
const session = require("express-session");
const cors = require("cors");
const compression = require("compression");

const sequelize = require("./config/database");

require("./models"); // โหลด model ทั้งหมดและความสัมพันธ์

const { BASE, PORT, frontendBaseUrl } = require("./config/env");

// Import routes
const authRoutes = require("./routes/authRoutes");
const chkOrganizeRoutes = require("./routes/organizeRoutes");
const planRoutes = require("./routes/planRoutes");
const vehicleCheckupRoutes = require("./routes/vehicleCheckupRoutes");
const userManageRoutes = require("./routes/userManageRoutes");
const reportRoutes = require("./routes/reportRoutes");
const importRoutes = require("./routes/importRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const criteriaRoutes = require("./routes/criteriaRoutes");

const { requireAuthExceptPublicRead } = require("./middlewares/authMiddleware");

const app = express();

// บีบอัด (gzip) ทุกคำตอบที่เป็นข้อความ: หน้าเว็บที่ build แล้ว js/css และ JSON ของ API (2026-12-14)
// หน้าเว็บ 2.1 MB เหลือราว 0.8 MB มือถือที่ใช้ wifi ร่วมกันเปิดครั้งแรกเร็วขึ้น
// รูปและ PDF บีบอัดมาแล้วในตัว compression ข้ามให้เอง (ดูจากชนิดไฟล์) จึงไม่เปลือง CPU
app.use(compression());

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.json());

app.use(
  cors({
    origin: new URL(frontendBaseUrl).origin,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.set("trust proxy", 1);

app.use(
  session({
    name: process.env.SESSION_NAME || "connect.sid",
    secret: process.env.SESSION_SECRET || "secret_squirrel",
    proxy: true,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      // development ใช้ HTTP → secure=false, production ใช้ HTTPS → secure=true
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  }),
);

// ── Routes ที่ไม่ต้อง login (auth) ──────────────────────
app.use(BASE, authRoutes);

// ── Middleware: ต้อง login ───────────────────────────────
// แดชบอร์ด 2 หน้า รายละเอียดรถ และ PDF อ่านได้โดยไม่ต้องเข้าสู่ระบบ (รายการเส้นอยู่ใน authMiddleware.js)
// เส้นอื่นทั้งหมด และการเขียนทุกชนิด ยังต้องเข้าสู่ระบบเหมือนเดิม
app.use(BASE, requireAuthExceptPublicRead);

// ── Routes ที่ต้อง login แล้ว ────────────────────────────
app.use(BASE, vehicleCheckupRoutes);
app.use(BASE, userManageRoutes);
app.use(BASE, reportRoutes);
app.use(BASE, importRoutes);
app.use(BASE, dashboardRoutes);
app.use(BASE, criteriaRoutes);
app.use(BASE, chkOrganizeRoutes);
app.use(BASE, planRoutes);

// Uploads
app.use(`${BASE}/uploads`, express.static(path.join(__dirname, "uploads")));

// ── หน้าเว็บที่ build แล้ว (2026-12-14) ─────────────────
// npm run build (ในโฟลเดอร์ frontend) วางไฟล์ไว้ที่ frontend/dist
// หลังบ้านส่งไฟล์ชุดนั้นที่ /checkupapp/ ให้ตรงกับ publicPath ใน frontend/vue.config.js
// เปิดเว็บกับเรียก API จึงอยู่ที่เดียวกัน http://<IP>:<PORT>/checkupapp/
//
// ตอนพัฒนา (npm run serve พอร์ต 8080) และเทสต์ e2e หน้าเว็บมาจาก dev server ของตัวเอง
// คำขอที่มาถึงหลังบ้านมีแต่ BASE (/api/v1/checkup/...) ซึ่งถูกตอบไปก่อนถึงส่วนนี้ จึงไม่กระทบ
//
// build ใหม่ได้โดยไม่ต้องรีสตาร์ทหลังบ้าน เพราะอ่านไฟล์จากโฟลเดอร์ทุกครั้งที่มีคำขอ
// แต่ค่า VUE_APP_API_BASE_URL ใน frontend/.env ถูกฝังลงไฟล์ตอน build ต้องเป็น IP ของเครื่อง ไม่ใช่ localhost
const APP_PATH = "/checkupapp";
const distPath = path.join(__dirname, "..", "frontend", "dist");
const distIndex = path.join(distPath, "index.html");

// ไฟล์ js/css/รูป ของหน้าเว็บ (ชื่อไฟล์เปลี่ยนทุกครั้งที่ build จึงแคชได้ตามปกติ)
app.use(APP_PATH, express.static(distPath, { index: false }));

// index.html ห้ามแคช build ใหม่แล้วกดรีเฟรชครั้งเดียวต้องได้หน้าล่าสุด
// ใช้กับทุกเส้นทางของหน้าเว็บ เช่น /checkupapp/save-data ที่เปิดลิงก์ตรงหรือกดรีเฟรชกลางหน้า
// path ที่มีนามสกุลไฟล์ (เช่น js ที่ไม่มีอยู่จริง) ไม่ส่ง index.html แทน ให้เป็น 404 ตรง ๆ จะได้รู้ว่าไฟล์หาย
function sendAppIndex(req, res, next) {
  if (path.extname(req.path)) return next();
  if (!fs.existsSync(distIndex)) {
    return res.status(503).type("text").send("ยังไม่มีหน้าเว็บที่ build ไว้ ให้รัน npm run build ในโฟลเดอร์ frontend ก่อน");
  }
  res.set("Cache-Control", "no-store");
  return res.sendFile(distIndex);
}
app.get(`${APP_PATH}/*`, sendAppIndex);
app.get(APP_PATH, (_req, res) => res.redirect(`${APP_PATH}/`));
app.get("/", (_req, res) => res.redirect(`${APP_PATH}/`));

// DB
sequelize
  .authenticate()
  .then(() => {
    console.log("Database connected");

    // จดรายชื่อรถของปีปัจจุบันเป็นระยะ ให้แดชบอร์ดปีที่ผ่านไปแล้วคงที่ (services/yearSnapshot.js)
    require("./services/yearSnapshot").startYearSnapshot();

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log(
        fs.existsSync(distIndex)
          ? `หน้าเว็บที่ build แล้ว: http://<IP เครื่องนี้>:${PORT}${APP_PATH}/`
          : "ยังไม่มีหน้าเว็บที่ build ไว้ (frontend/dist) ถ้าจะเปิดเว็บผ่านหลังบ้าน ให้รัน npm run build ในโฟลเดอร์ frontend",
      );
    });
  })
  .catch((err) => {
    console.error("DB Connection failed:", err);
  });
