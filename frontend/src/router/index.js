import { createRouter, createWebHistory } from "vue-router";
import store from "../store";
import AdminPage from "../views/AdminPage.vue";
import CheckAuth from "../views/CheckAuth.vue";
import CreateForm from "../views/CreateForm.vue";
import CreateFormEdit from "../views/CreateFormEdit.vue";
import CreateFormSelect from "../views/CreateFormSelect.vue";
import LoginPage from "../views/LoginPage.vue";
import Report from "../views/Report.vue";
import SaveData from "../views/SaveData.vue";
import SaveDataCheckup from "../views/SaveDataCheckup.vue";
import SaveDataCondition from "../views/SaveDataCondition.vue";
import SaveDataDetail from "../views/SaveDataDetail.vue";
import SaveDataHistory from "../views/SaveDataHistory.vue";
import SaveDataImage from "../views/SaveDataImage.vue";
import ManageHome from "../views/ManageHome.vue";
import OrgManage from "../views/OrgManage.vue";
import ImportData from "../views/ImportData.vue";
import UserManage from "../views/UserManage.vue";
import VehicleManage from "../views/VehicleManage.vue";
import VehicleSignList from "../views/VehicleSignList.vue";
import VehicleSign from "../views/VehicleSign.vue";
import VehicleScoring from "../views/VehicleScoring.vue";

// ── helper: หน้าหลักของทุก role ──────────────────────
// เหลือ 2 role (superadmin, admin) ซึ่งใช้หน้าหลักเดียวกัน
function homePathFor() {
  return "/admin";
}

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),

  routes: [
    {
      path: "/",
      redirect: () => {
        const user = store.state.user;
        return user ? homePathFor(user.role) : "/checkauth";
      },
    },
    {
      path: "/admin",
      component: AdminPage,
      meta: {
        requiresAuth: true,
        roles: ["superadmin", "admin"],       // ← อนุญาตทั้ง superadmin + admin
        title: "Home - Checkup Online",
        useYear: true,
      },
    },
    {
      path: "/checkauth",
      component: CheckAuth,
    },
    {
      path: "/create-form",
      name: "CreateForm",
      component: CreateForm,
      meta: {
        title: "Plan - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
        useYear: true,
      },
    },
    {
      path: "/create-form-edit",
      name: "CreateFormEdit",
      component: CreateFormEdit,
      meta: {
        title: "Plan - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      path: "/create-form-select",
      name: "CreateFormSelect",
      component: CreateFormSelect,
      meta: {
        title: "Plan - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      path: "/login",
      component: LoginPage,
      meta: {
        hideHeaderFooter: true,
        title: "Login - Checkup Online",
      },
    },
    {
      path: "/report",
      name: "Report",
      component: Report,
      meta: {
        title: "Report - Checkup Online",
        requiresAuth: true,
        useYear: true,
      },
    },
    {
      path: "/save-data",
      name: "SaveData",
      component: SaveData,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
        useYear: true,
      },
    },
    {
      path: "/save-data-checkup",
      name: "SaveDataCheckup",
      component: SaveDataCheckup,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      path: "/save-data-condition",
      name: "SaveDataCondition",
      component: SaveDataCondition,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      path: "/save-data-detail",
      name: "SaveDataDetail",
      component: SaveDataDetail,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      path: "/save-data-history",
      name: "SaveDataHistory",
      component: SaveDataHistory,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      path: "/save-data-image",
      name: "SaveDataImage",
      component: SaveDataImage,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      // หน้ารายการลงนามของสคีมายานพาหนะ (แทน Sign.vue เดิมของระบบเครื่องจักรกล)
      path: "/sign",
      name: "Sign",
      component: VehicleSignList,
      meta: {
        title: "Sign - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      path: "/sign-detail",
      name: "VehicleSign",
      component: VehicleSign,
      meta: {
        title: "Sign - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      path: "/vehicle-scoring",
      name: "VehicleScoring",
      component: VehicleScoring,
      meta: {
        // เป็นหน้าบันทึกผลตรวจจริงของสคีมายานพาหนะแล้ว (มาจากปุ่ม "เริ่มตรวจ" ในหน้า SaveData)
        // จึงต้อง login และแสดง Header/Footer เหมือนหน้าอื่นในชุดบันทึกข้อมูล
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin", "admin"],
      },
    },
    {
      // หน้ารวมเมนูจัดการข้อมูล
      path: "/manage",
      name: "ManageHome",
      component: ManageHome,
      meta: {
        title: "จัดการข้อมูล - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin"],
      },
    },
    {
      // นำเข้าข้อมูลจากไฟล์ Excel (รถ และต่อไปคือรายชื่อผู้ใช้งาน)
      path: "/manage/import",
      name: "ImportData",
      component: ImportData,
      meta: {
        title: "นำเข้าข้อมูล - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin"],
      },
    },
    {
      // จัดการข้อมูลหน่วยงาน (ฝ่าย/กอง/แผนก)
      path: "/manage/org",
      name: "OrgManage",
      component: OrgManage,
      meta: {
        title: "จัดการหน่วยงาน - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin"],
      },
    },
    {
      // จัดการข้อมูลยานพาหนะ
      path: "/manage/vehicle",
      name: "VehicleManage",
      component: VehicleManage,
      meta: {
        title: "จัดการยานพาหนะ - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin"],
      },
    },
    {
      // จัดการข้อมูลผู้ใช้งาน
      path: "/manage/user",
      name: "UserManage",
      component: UserManage,
      meta: {
        title: "จัดการผู้ใช้งาน - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin"],
      },
    },
    {
      path: "/:pathMatch(.*)*",
      redirect: "/login",
    },
  ],
});

router.beforeEach((to, from, next) => {
  const requiresAuth = to.matched.some((r) => r.meta.requiresAuth);
  const user = store.state.user;

  // ── ถ้าต้องเปลี่ยนรหัสก่อน → บังคับไปหน้า login (แสดงฟอร์มเปลี่ยนรหัส)
  if (user && user.must_change_password && to.path !== "/login") {
    return next("/login");
  }

  // ── หน้า login: ถ้า login แล้ว → เด้งไปหน้าหลัก
  if (to.path === "/login") {
    if (user && !user.must_change_password) {
      const target = homePathFor(user.role);
      return to.path !== target ? next(target) : next();
    }
    return next();
  }

  // ── หน้าที่ต้อง login แต่ยังไม่ได้ login
  if (requiresAuth && !user) {
    return next("/login");
  }

  // ── ตรวจ role (ใช้ meta.roles แทน meta.role เดิม)
  if (user && to.meta.roles && !to.meta.roles.includes(user.role)) {
    const defaultPath = homePathFor(user.role);
    if (to.path === defaultPath) {
      return next();
    }
    return next(defaultPath);
  }

  // ── backward compat: ถ้ายังมี meta.role (ตัวเดิมที่ยังไม่ได้แก้)
  if (user && to.meta.role && to.meta.role !== user.role) {
    // superadmin ผ่านเข้าหน้า admin ได้
    if (!(to.meta.role === "admin" && user.role === "superadmin")) {
      const defaultPath = homePathFor(user.role);
      if (to.path === defaultPath) return next();
      return next(defaultPath);
    }
  }

  // ── จัดการ Year ──
  if (to.query.year) {
    store.commit("setSelectedYear", to.query.year);
  }

  if (to.meta.useYear && !to.query.year && store.getters.selectedYear) {
    return next({
      path: to.path,
      query: { ...to.query, year: store.getters.selectedYear },
      replace: true,
    });
  }

  next();
});

export default router;
