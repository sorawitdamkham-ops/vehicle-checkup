const Person = require("../models/chk_apiservice");
const DEV_USER = require("../config/devUser");

const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";
const ENV_PREFIX = isProduction ? "PROD" : "DEV";

function envValue(key, defaultValue = "") {
  return process.env[`${ENV_PREFIX}_${key}`] ?? defaultValue;
}

function envBool(key, defaultValue = false) {
  const value = envValue(key, String(defaultValue));
  return value === "true";
}

const useHrApi = envBool("USE_HR_API", false);

exports.getPersonByCode = async (req, res) => {
  const personCode = req.params.personCode;

  try {
    // Development
    if (!useHrApi) {
      return res.json({
        data: [
          {
            person_code: personCode.replace(/^00/, ""),
            person_thai_name: DEV_USER.displayName,
            position_key: "ผู้ทดสอบระบบ",
            work_location: [
              {
                location: {
                  phone_number: "0000",
                },
              },
            ],
          },
        ],
      });
    }

    // Production
    const personData = await Person.fetchByCode(personCode);

    if (!personData) {
      return res.status(404).json({
        error: "Person not found",
      });
    }

    return res.json(personData);
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: error.message,
    });
  }
};
