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
import Sign from "../views/Sign.vue";
import SignAssign from "../views/SignAssign.vue";
import UserPage from "../views/UserPage.vue";

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),

  routes: [
    {
      path: "/",
      redirect: () => {
        const user = store.state.user;

        if (user) {
          return user.role === "admin" ? "/admin" : "/user";
        }

        return "/checkauth";
      },
    },
    {
      path: "/admin",
      component: AdminPage,
      meta: {
        requiresAuth: true,
        role: "admin",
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
        role: "admin",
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
        role: "admin",
      },
    },
    {
      path: "/create-form-select",
      name: "CreateFormSelect",
      component: CreateFormSelect,
      meta: {
        title: "Plan - Checkup Online",
        requiresAuth: true,
        role: "admin",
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
        role: "admin",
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
        role: "admin",
      },
    },
    {
      path: "/save-data-condition",
      name: "SaveDataCondition",
      component: SaveDataCondition,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        role: "admin",
      },
    },
    {
      path: "/save-data-detail",
      name: "SaveDataDetail",
      component: SaveDataDetail,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        role: "admin",
      },
    },
    {
      path: "/save-data-history",
      name: "SaveDataHistory",
      component: SaveDataHistory,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        role: "admin",
      },
    },
    {
      path: "/save-data-image",
      name: "SaveDataImage",
      component: SaveDataImage,
      meta: {
        title: "Checkup - Checkup Online",
        requiresAuth: true,
        role: "admin",
      },
    },
    {
      path: "/sign",
      name: "Sign",
      component: Sign,
      meta: {
        title: "Sign - Checkup Online",
        requiresAuth: true,
        useYear: true,
      },
    },
    {
      path: "/sign-assign",
      name: "SignAssign",
      component: SignAssign,
      meta: {
        title: "Assign - Checkup Online",
        requiresAuth: true,
      },
    },
    {
      path: "/user",
      component: UserPage,
      meta: {
        requiresAuth: true,
        role: "user",
        title: "Home - Checkup Online",
      },
    },
    {
      path: "/:pathMatch(.*)*",
      redirect: "/login",
    },
  ],
});

router.beforeEach((to, from, next) => {
  const requiresAuth = to.matched.some((record) => record.meta.requiresAuth);
  const user = store.state.user;

  // ถ้าพยายามจะเข้าหน้า /login แต่ Login แล้ว
  if (to.path === "/login") {
    if (user) {
      const targetPath = user.role === "admin" ? "/admin" : "/user";
      // เช็กก่อนว่าถ้าจุดหมายที่จะไปไม่ใช่หน้าเดิม ถึงค่อยเปลี่ยนหน้า (ป้องกัน loop)
      return to.path !== targetPath ? next(targetPath) : next();
    }
    return next();
  }

  // ถ้าหน้านั้นต้อง Auth แต่ยังไม่ได้ Login
  if (requiresAuth && !user) {
    return next("/login");
  }

  // ถ้า Login แล้ว แต่ Role ไม่ตรงกับหน้าที่จะไป
  if (user && to.meta.role && to.meta.role !== user.role) {
    const defaultPath = user.role === "admin" ? "/admin" : "/user";
    
    // ป้องกัน Infinite Loop: 
    // เช็กว่าถ้าเป้าหมายที่จะ Redirect ไป ดันเป็นหน้าเดิม ให้หยุดแล้วปล่อยผ่าน หรือพาไปหน้าอื่น
    if (to.path === defaultPath) {
      return next(); 
    }
    return next(defaultPath);
  }

  // บันทึก Year ลง Store หากมีการส่งมาทาง URL
  if (to.query.year) {
    store.commit("setSelectedYear", to.query.year);
  }

  // จัดการ Query Parameter 'year'
  if (to.meta.useYear && !to.query.year && store.getters.selectedYear) {
    // ใช้ path และ name ในการดึงเป้าหมายแทนการคลี่ ...to เพื่อความปลอดภัย
    return next({
      path: to.path,
      query: {
        ...to.query,
        year: store.getters.selectedYear,
      },
      replace: true,
    });
  }

  // ปล่อยผ่านตามปกติ
  next();
});

export default router;
