require("dotenv").config();

const express = require("express");
const path = require("path");
const bodyParser = require("body-parser");
const session = require("express-session");
const cors = require("cors");

const sequelize = require("./config/database");

require("./models"); // โหลด model ทั้งหมดและความสัมพันธ์

const { BASE, PORT, frontendBaseUrl } = require("./config/env");

// Import routes
const authRoutes = require("./routes/authRoutes");
const chkOrganizeRoutes = require("./routes/organizeRoutes");
const machineRoutes = require("./routes/machineRoutes");
const planRoutes = require("./routes/planRoutes");
const inspectionRoute = require("./routes/inspectionRoutes");
const inspectionFileRoutes = require("./routes/inspectionFileRoutes");
const vehicleCheckupRoutes = require("./routes/vehicleCheckupRoutes");
const userManageRoutes = require("./routes/userManageRoutes");
const reportRoutes = require("./routes/reportRoutes");
const importRoutes = require("./routes/importRoutes");

const { requireAuth, blockIfMustChangePassword } = require("./middlewares/authMiddleware");

const app = express();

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

// ── Middleware: ต้อง login + ถ้ายังไม่เปลี่ยนรหัสจะบล็อก ──
app.use(BASE, requireAuth);
app.use(BASE, blockIfMustChangePassword);

// ── Routes ที่ต้อง login แล้ว ────────────────────────────
app.use(BASE, vehicleCheckupRoutes);
app.use(BASE, userManageRoutes);
app.use(BASE, reportRoutes);
app.use(BASE, importRoutes);
app.use(BASE, chkOrganizeRoutes);
app.use(BASE, machineRoutes);
app.use(BASE, planRoutes);
app.use(BASE, inspectionRoute);
app.use(BASE, inspectionFileRoutes);

// Uploads
app.use(`${BASE}/uploads`, express.static(path.join(__dirname, "uploads")));

// Frontend
const frontendPath = path.join(__dirname, "..", "frontend");

app.use(express.static(frontendPath));

app.get("*", (req, res) => {
  res.sendFile(path.resolve(frontendPath, "index.html"));
});

// DB
sequelize
  .authenticate()
  .then(() => {
    console.log("Database connected");

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("DB Connection failed:", err);
  });
