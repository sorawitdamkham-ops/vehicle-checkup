const DEV_USER = require("../config/devUser");

const authMiddleware = (req, res, next) => {
  // Development
  if (process.env.NODE_ENV === "development") {
    req.user = DEV_USER;
    // คือการบอกให้ไปต่อได้
    return next();
  }

  // Production
  // isAuthenticated() มาจาก passport
  if (req.isAuthenticated && req.isAuthenticated()) {
    return next();
  }

  return res.status(401).json({ message: "Unauthorized" });
};

module.exports = {
  authMiddleware,
};
