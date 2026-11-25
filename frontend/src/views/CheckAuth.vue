<!-- CheckAuth.vue — ตรวจ session กับ backend แล้ว redirect ไปหน้าที่เหมาะสม -->
<script>
import api from "@/services/api";
import store from "@/store";

export default {
  name: "CheckAuth",

  async mounted() {
    try {
      const response = await api.get("/auth/check");
      store.commit("setUser", response.data);

      // เหลือ 2 role ซึ่งใช้หน้าหลักเดียวกัน
      this.$router.replace("/admin");
    } catch (error) {
      store.commit("clearUser");
      this.$router.replace("/login");
    }
  },
};
</script>
