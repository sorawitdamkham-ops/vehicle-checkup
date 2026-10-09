import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import store from "./store";
import "./assets/tailwind.css";
import api from "@/services/api";

async function checkSilentAuth() {
  try {
    const response = await api.get("/auth/check");

    const userData = response.data;

    if (userData) {
      store.commit("setUser", userData);
    } else {
      store.commit("clearUser");
    }
  } catch (error) {
    console.error("Error checking authentication:", error);
    store.commit("clearUser");
  }
}

checkSilentAuth().finally(() => {
  createApp(App).use(store).use(router).mount("#app");
});
