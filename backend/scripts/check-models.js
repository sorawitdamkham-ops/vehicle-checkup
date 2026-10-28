require("dotenv").config();
const m = require("../models");

let failed = 0;
async function check(name, fn) {
    try {
        const extra = await fn();
        console.log("  OK  ", name, extra ? `(${extra})` : "");
    } catch (e) {
        failed++;
        console.log("  FAIL", name, "->", e.message);
    }
}

async function main() {
    await m.sequelize.authenticate();
    console.log("เชื่อมต่อฐานข้อมูลได้\n");

    // 1) แต่ละ model อ่านได้ และนับแถว (ถ้าชื่อฟิลด์ใน model ไม่ตรงกับคอลัมน์จริง จะ error ตรงนี้)
    console.log("[1] อ่านทุก model");
    const models = {
        ChkStatus: m.ChkStatus, ChkOrganize: m.ChkOrganize, ChkForm: m.ChkForm, ChkUser: m.ChkUser,
        ChkVehicle: m.ChkVehicle, ChkCheckupplan: m.ChkCheckupplan, ChkInspection: m.ChkInspection,
        InspectionItem: m.InspectionItem, InspectionSubItem: m.InspectionSubItem,
        inspectiondetails: m.inspectiondetails, inspecsubdetails: m.inspecsubdetails,
        Inspector: m.Inspector, InspectionFile: m.InspectionFile,
        ChkScoreBand: m.ChkScoreBand, ChkInspectionReturn: m.ChkInspectionReturn,
        ChkOrgUnit: m.ChkOrgUnit, ChkUserYear: m.ChkUserYear, ChkOtp: m.ChkOtp,
    };
    for (const [name, model] of Object.entries(models)) {
        await check(name.padEnd(20), async () => {
            await model.findAll({ limit: 1 });
            return `${await model.count()} แถว`;
        });
    }

    // 2) ความสัมพันธ์ (alias เดิมที่ controller ใช้) ต้อง join ได้
    console.log("\n[2] ความสัมพันธ์");
    await check("plan -> organization/status/inspections/detail(vehicle)->form", () =>
        m.ChkCheckupplan.findAll({
            limit: 1,
            include: [
                { model: m.ChkOrganize, as: "organization" },
                { model: m.ChkStatus, as: "status" },
                { model: m.ChkInspection, as: "inspections" },
                { model: m.ChkVehicle, as: "detail", include: [{ model: m.ChkForm, as: "form" }] },
            ],
        })
    );
    await check("inspection -> result->items, inspector->user, returns, files", () =>
        m.ChkInspection.findAll({
            limit: 1,
            include: [
                { model: m.inspectiondetails, as: "result", include: [{ model: m.InspectionItem, as: "items" }] },
                { model: m.Inspector, as: "inspector", include: [{ model: m.ChkUser, as: "user" }] },
                { model: m.ChkInspectionReturn, as: "returns" },
                { model: m.InspectionFile, as: "files" },
            ],
        })
    );
    await check("detail -> items, SummaryScore, answers", () =>
        m.inspectiondetails.findAll({
            limit: 1,
            include: [
                { model: m.InspectionItem, as: "items" },
                { model: m.ChkInspection, as: "SummaryScore" },
                { model: m.inspecsubdetails, as: "answers" },
            ],
        })
    );
    await check("subitem -> subitems (ของเดิมที่ findsubitem ใช้)", () =>
        m.InspectionSubItem.findAll({ limit: 1, include: [{ model: m.inspecsubdetails, as: "subitems" }] })
    );
    await check("user -> organization(ฝ่าย), unit(แผนก), accessYears", () =>
        m.ChkUser.findAll({
            limit: 1,
            include: [
                { model: m.ChkOrganize, as: "organization" },
                { model: m.ChkOrgUnit, as: "unit", include: [{ model: m.ChkOrgUnit, as: "parent" }] },
                { model: m.ChkUserYear, as: "accessYears" },
            ],
        })
    );
    await check("orgunit -> organization, parent, children", () =>
        m.ChkOrgUnit.findAll({
            limit: 1,
            include: [
                { model: m.ChkOrganize, as: "organization" },
                { model: m.ChkOrgUnit, as: "parent" },
                { model: m.ChkOrgUnit, as: "children" },
            ],
        })
    );
    await check("vehicle -> form, organization(ฝ่าย), unit(กอง/แผนก)", () =>
        m.ChkVehicle.findAll({
            limit: 1,
            include: [
                { model: m.ChkForm, as: "form" },
                { model: m.ChkOrganize, as: "organization" },
                { model: m.ChkOrgUnit, as: "unit" },
            ],
        })
    );
    await check("form -> bands", () => m.ChkForm.findAll({ limit: 1, include: [{ model: m.ChkScoreBand, as: "bands" }] }));

    // 3) พฤติกรรมที่ตั้งใจไว้
    console.log("\n[3] พฤติกรรม");
    await check("ผู้ใช้: ซ่อน password_hash ตามปกติ", async () => {
        const u = await m.ChkUser.findOne({ where: { usercode: "100001" } });
        if (!u) throw new Error("ไม่พบผู้ใช้ 100001 (ได้รัน npm run seed แล้วหรือยัง)");
        if (u.password_hash !== undefined) throw new Error("password_hash หลุดออกมา");
        return `role = ${u.role}`;
    });
    await check("ผู้ใช้: scope withPassword ได้ bcrypt hash", async () => {
        const u = await m.ChkUser.scope("withPassword").findOne({ where: { usercode: "100001" } });
        if (!u || !String(u.password_hash).startsWith("$2")) throw new Error("ไม่ได้ hash");
    });
    await check("DECIMAL แปลงเป็นตัวเลข (unfit_threshold)", async () => {
        const f = await m.ChkForm.findByPk(4);
        if (typeof f.unfit_threshold !== "number") throw new Error(`ได้ ${typeof f.unfit_threshold}`);
        return `แบบ 4: ตรอ. ${f.tor_min_age_months} เดือน, เกณฑ์ ${f.unfit_threshold}`;
    });
    await check("วันที่ first_use_date เป็นข้อความ YYYY-MM-DD", async () => {
        const v = await m.ChkVehicle.findOne({ where: { first_use_date: { [m.sequelize.Sequelize.Op.ne]: null } } });
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.first_use_date)) throw new Error(String(v.first_use_date));
        return `${v.plate_no} ${v.first_use_date}`;
    });

    console.log(failed ? `\nไม่ผ่าน ${failed} รายการ` : "\nผ่านทั้งหมด");
    await m.sequelize.close();
    process.exit(failed ? 1 : 0);
}

main().catch((e) => {
    console.error("พัง:", e.message);
    process.exit(1);
});