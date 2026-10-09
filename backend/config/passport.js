//ไฟล์นี้จะได้ใช้ตอนเป็น production จริงเท่านั้น เพราะมีการเช็คเงื่อนไข if (useOneLogin) ต้องเป็น true ถึงจะทำงาน
const passport = require("passport");
const axios = require("axios");
const { useOneLogin, useHrApi, hrTimeout, oidcRedirectUri } = require("./env");

if (useOneLogin) {
  const OneLoginStrategy = require("passport-openidconnect").Strategy;
  const baseUri = process.env.OIDC_BASE_URI;
  const issuerUri = `${baseUri}/oidc/2`;
  const adminUsercodes = (process.env.ADMIN_USERCODES || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  passport.use(
    new OneLoginStrategy(
      {
        issuer: issuerUri,
        clientID: process.env.OIDC_CLIENT_ID,
        clientSecret: process.env.OIDC_CLIENT_SECRET,
        authorizationURL: `${issuerUri}/auth`,
        userInfoURL: `${issuerUri}/me`,
        tokenURL: `${issuerUri}/token`,
        callbackURL: oidcRedirectUri,
        passReqToCallback: true,
      },

      async function (
        req,
        issuer,
        userId,
        profile,
        accessToken,
        refreshToken,
        params,
        cb,
      ) {
        try {
          // จะได้ usercode มาจาก OneLogin เลย
          const usercode = profile?._json?.preferred_username;
          const displayName =
            profile.displayName || profile?._json?.name || "Unknown";
          const role = adminUsercodes.includes(usercode) ? "admin" : "user";
          let division_id = "0000";
          let costctr = "0000";

          // HR API
          if (useHrApi) {
            try {
              // เอา 00 ต่อด้วย usercode(รหัสพนักงานใน db อาจเป็นแบบนี้)
              const paddedUsercode = "00" + usercode;
              // ยิงไปหา HR API เองเพื่อดึงข้อมูลบุคลกร หลังจากล็อกอินด้วย OneLogin
              // ไม่เกี่ยวอะไรกับ module Person(chk_apiservice.js)
              const personApiUrl = `${process.env.API_BASE_URL}?filter[PersonCode]=${encodeURIComponent(
                paddedUsercode,
              )}`;
              const personRes = await axios.get(personApiUrl, {
                headers: {
                  Authorization: `Bearer ${process.env.API_TOKEN}`,
                },
                timeout: hrTimeout,
              });

              const personData = personRes.data?.data?.[0] || {};

              division_id =
                personData.main_org_division_thai_short_name || "0000";

              const rawCostCenter = personData.main_org_cost_center_code || "";

              if (rawCostCenter.length >= 4) {
                costctr = rawCostCenter.slice(0, 4) + "000";
              }
            } catch (hrErr) {
              console.warn("HR API unreachable:", hrErr.code || hrErr.message);
              division_id = "0000";
            }
          }

          const userSession = {
            userId,
            usercode,
            displayName,
            division: division_id,
            costctr,
            orgid: costctr,
            role,
            accessToken,
            idToken: params["id_token"],
          };

          // คืนค่าข้อมูลของบุคลกรที่ได้มาจากการยิง HR API
          return cb(null, userSession);
        } catch (err) {
          console.error("Login strategy error:", err.message);
          return cb(err, null);
        }
      },
    ),
  );

  passport.serializeUser((user, done) => done(null, user));
  passport.deserializeUser((obj, done) => done(null, obj));
}

module.exports = passport;
