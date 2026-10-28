import { createStore } from "vuex";
import api from "@/services/api";

export default createStore({
  state: {
    selectedOrg: null,
    selectedYear: new Date().getFullYear() + 543 + "",
    user: JSON.parse(localStorage.getItem("user")) || null,
  },

  mutations: {
    setSelectedOrg(state, org) {
      state.selectedOrg = org;
    },
    setSelectedYear(state, year) {
      state.selectedYear = year;
    },
    setUser(state, user) {
      state.user = user;
      localStorage.setItem("user", JSON.stringify(user));
    },
    clearUser(state) {
      state.user = null;
      localStorage.removeItem("user");
    },
  },

  actions: {
    updateSelectedOrg({ commit }, org) {
      commit("setSelectedOrg", org);
    },
    updateSelectedYear({ commit }, year) {
      commit("setSelectedYear", year);
    },

    // ── ล็อกอินผ่าน API ──
    async login({ commit }, { usercode, password }) {
      const res = await api.post("/auth/login", { usercode, password });
      const user = res.data;
      commit("setUser", user);
      return user;
    },

    // ── ล็อกเอาท์ผ่าน API ──
    async logout({ commit }) {
      try {
        await api.post("/auth/logout");
      } catch {
        // ไม่ว่าจะ logout สำเร็จหรือไม่ก็ต้อง clear ฝั่ง client
      }
      commit("clearUser");
    },

    // ── ตรวจ session กับ backend ──
    async fetchUserSession({ commit }) {
      try {
        const response = await api.get("/auth/check");
        const userData = response.data;
        commit("setUser", userData);
        return userData;
      } catch (error) {
        console.error("Error fetching user session:", error);
        commit("clearUser");
        return null;
      }
    },
  },

  getters: {
    getSelectedOrg: (state) => state.selectedOrg,
    selectedYear: (state) => state.selectedYear,
    currentUser: (state) => state.user,
    isAuthenticated: (state) => !!state.user,
    userRole: (state) => state.user?.role || null,
  },
});
