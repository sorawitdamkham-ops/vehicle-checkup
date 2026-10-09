require("dotenv").config();

const express = require("express");
const path = require("path");
const bodyParser = require("body-parser");
const session = require("express-session");
const cors = require("cors");

const passport = require("./config/passport");

const sequelize = require("./config/database");

const { BASE, PORT, useOneLogin, frontendBaseUrl } = require("./config/env");

// Import routes
const chkOrganizeRoutes = require("./routes/organizeRoutes");
const machineRoutes = require("./routes/machineRoutes");
const planRoutes = require("./routes/planRoutes");
const inspectionRoute = require("./routes/inspectionRoutes");
const authRoutes = require("./routes/authRoutes");
const hrRoutes = require("./routes/personRoutes");
const inspectionFileRoutes = require("./routes/inspectionFileRoutes");

const { authMiddleware } = require("./middlewares/authMiddleware");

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
      secure: true,
      sameSite: "lax",
      path: "/",
    },
  }),
);

// Passport
if (useOneLogin) {
  app.use(passport.initialize());
  app.use(passport.session());
}

// API routes
// express จะทำงานจากบน-ล่าง route ไหนที่อยู่ต่ำกว่า authMiddleware ต้องผ่านการ login ก่อนถึงจะเข้าถึงได้
app.use(BASE, authRoutes);
app.use(BASE, authMiddleware);
app.use(BASE, chkOrganizeRoutes);
app.use(BASE, machineRoutes);
app.use(BASE, planRoutes);
app.use(BASE, inspectionRoute);
app.use(BASE, hrRoutes);
app.use(BASE, inspectionFileRoutes);

//  Uploads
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
