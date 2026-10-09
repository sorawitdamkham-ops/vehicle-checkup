const axios = require("axios");
const passport = require("passport");
const DEV_USER = require("../config/devUser");
const {
  useOneLogin,
  frontendBaseUrl,
  oidcRedirectUri,
} = require("../config/env");

exports.checkAuth = async (req, res) => {
  if (useOneLogin) {
    if (!req.isAuthenticated()) {
      return res.status(401).json({
        error: "Not authenticated",
      });
    }

    try {
      const accessToken = req.user.accessToken;

      await axios.get(`${process.env.OIDC_BASE_URI}/oidc/2/me`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        timeout: 5000,
      });

      const { accessToken: _, idToken, ...safeUser } = req.user;

      return res.json(safeUser);
    } catch (err) {
      console.error(
        "❌ OneLogin /me validation failed:",
        err.response?.status,
        err.message,
      );
      
      return res.status(401).json({
        error: "Session expired",
      });
    }
  }

  return res.json(DEV_USER);
};

exports.login = (req, res, next) => {
  if (useOneLogin) {
    return passport.authenticate("openidconnect", {
      callbackURL: oidcRedirectUri,
      prompt: "login",
    })(req, res, next);
  }

  return res.redirect(`${frontendBaseUrl}/checkauth`);
};

exports.callback = (req, res, next) => {
  if (!useOneLogin) {
    return res.redirect(`${frontendBaseUrl}/checkauth`);
  }

  passport.authenticate("openidconnect", { callback: true }, (err, user) => {
    if (err) {
      console.error("Passport callback error:", err);
      return res.redirect(`${frontendBaseUrl}/login`);
    }

    if (!user) {
      console.error("Passport callback: user not found");
      return res.redirect(`${frontendBaseUrl}/login`);
    }

    req.logIn(user, (loginErr) => {
      if (loginErr) {
        console.error("req.logIn error:", loginErr);
        return next(loginErr);
      }

      req.session.save((saveErr) => {
        if (saveErr) {
          console.error("Session save error:", saveErr);
          return next(saveErr);
        }

        return res.redirect(`${frontendBaseUrl}/checkauth`);
      });
    });
  })(req, res, next);
};

exports.logout = (req, res) => {
  const idToken = req.user?.idToken;

  const logoutUri =
    useOneLogin && idToken
      ? `${process.env.OIDC_BASE_URI}/oidc/2/logout?id_token_hint=${idToken}&post_logout_redirect_uri=${encodeURIComponent(
          `${frontendBaseUrl}/login`,
        )}`
      : `${frontendBaseUrl}/login`;

  req.logout?.(() => {
    req.session.destroy(() => {
      res.clearCookie(process.env.SESSION_NAME || "connect.sid");
      return res.redirect(logoutUri);
    });
  });
};
