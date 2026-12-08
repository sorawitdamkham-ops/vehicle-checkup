import { createRouter, createWebHistory } from "vue-router";
import store from "../store";
// หน้าหลักเดิม (AdminPage.vue กราฟแท่ง 2 อัน) ยังเก็บไฟล์ไว้ แต่ไม่ได้ผูกกับเส้นทางไหนแล้ว
// /admin แสดงแดชบอร์ด 9.1 แทน (ข้อ 9 ตามที่ผู้ใช้สั่ง)
import DashboardOverview from "../views/DashboardOverview.vue";
import CheckAuth from "../views/CheckAuth.vue";
import CreateForm from "../views/CreateForm.vue";
import CreateFormEdit from "../views/CreateFormEdit.vue";
import CreateFormSelect from "../views/CreateFormSelect.vue";
import LoginPage from "../views/LoginPage.vue";
import Report from "../views/Report.vue";
import SaveData from "../views/SaveData.vue";
import SaveDataHistory from "../views/SaveDataHistory.vue";
import ManageHome from "../views/ManageHome.vue";
import OrgManage from "../views/OrgManage.vue";
import ImportData from "../views/ImportData.vue";
import UserManage from "../views/UserManage.vue";
import VehicleManage from "../views/VehicleManage.vue";
import VehicleSignList from "../views/VehicleSignList.vue";
import VehicleSign from "../views/VehicleSign.vue";
import VehicleScoring from "../views/VehicleScoring.vue";
import DashboardOrg from "../views/DashboardOrg.vue";
import CriteriaManage from "../views/CriteriaManage.vue";

// ── helper: หน้าหลักของทุก role ──────────────────────
// เหลือ 2 role (superadmin, admin) ซึ่งใช้หน้าหลักเดียวกัน
function homePathFor() {
  return "/admin";
}

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  // แถบหัวค้างบนจอแล้ว กดเมนูได้ทั้งที่เลื่อนอยู่กลางหน้า จึงต้องเริ่มหน้าใหม่ที่ด้านบนเสมอ
  // ย้อนกลับ/ไปหน้าถัดไปของเบราว์เซอร์ = ตำแหน่งเดิม / เปลี่ยนแค่ query ในหน้าเดิม (เช่น เปลี่ยนปี) = ไม่เลื่อน
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.path === from.path) return false;
    return { top: 0 };
  },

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
      // ทางเข้าสาธารณะสำหรับลิงก์บนเว็บ อหท. (หน้าเดียวกัน) 2026-12-04
      alias: "/dashboard",
      name: "DashboardOverview",
      component: DashboardOverview,
      meta: {
        // แดชบอร์ดเปิดได้โดยไม่ต้องเข้าสู่ระบบ (ดูได้อย่างเดียว) หลังบ้านเปิดเฉพาะ GET ที่หน้านี้ใช้
        // ดู PUBLIC_READ_PATHS ใน backend/middlewares/authMiddleware.js
        title: "Home - Checkup Online",
        useYear: true,
      },
    },
    {
      // แดชบอร์ด 9.2 รายหน่วยงาน (ฝ่ายหรือ ผช.) ดูได้ทุกหน่วยงานทั้ง admin และ superadmin
      path: "/dashboard/org/:orgid",
      name: "DashboardOrg",
      component: DashboardOrg,
      meta: {
        // เปิดได้โดยไม่ต้องเข้าสู่ระบบ เหมือนแดชบอร์ดรวม
        title: "Dashboard - Checkup Online",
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
      // เกณฑ์คะแนนและรูปประกอบ (เฉพาะ superadmin หลังบ้านล็อกสิทธิ์ซ้ำที่ routes/criteriaRoutes.js)
      // อยู่ใต้ /manage เมนู "จัดการข้อมูล" ใน Header จึงขึ้นสีว่ากำลังอยู่ในหมวดนี้
      path: "/manage/criteria",
      name: "CriteriaManage",
      component: CriteriaManage,
      meta: {
        title: "เกณฑ์คะแนนและรูปประกอบ - Checkup Online",
        requiresAuth: true,
        roles: ["superadmin"],
      },
    },
    {
      // ที่อยู่เดิมตอนเมนูยังอยู่ใน Header เผื่อมีคนบันทึกลิงก์ไว้
      path: "/criteria",
      redirect: "/manage/criteria",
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

  // ── หน้า login: ถ้า login แล้ว → เด้งไปหน้าหลัก
  if (to.path === "/login") {
    if (user) {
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
