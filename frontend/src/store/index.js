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
    login({ commit }, user) {
      localStorage.setItem("user", JSON.stringify(user));
      commit("setUser", user);
    },
    logout({ commit }) {
      localStorage.removeItem("user");
      commit("clearUser");
    },
    async fetchUserSession({ commit }) {
      try {
        const response = await api.get(`/auth/check`);

        const userData = response.data;

        commit("setUser", userData);
      } catch (error) {
        console.error("Error fetching user session:", error);
        commit("clearUser");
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
