<!-- CheckAuth.vue — ตรวจ session กับ backend แล้ว redirect ไปหน้าที่เหมาะสม -->
<script>
import api from "@/services/api";
import store from "@/store";

export default {
  name: "CheckAuth",

  async mounted() {
    try {
      const response = await api.get("/auth/check");
      const user = response.data;

      store.commit("setUser", user);

      // ถ้าต้องเปลี่ยนรหัส → ไปหน้า login (ซึ่งจะแสดงฟอร์มเปลี่ยนรหัส)
      if (user.must_change_password) {
        this.$router.replace("/login");
        return;
      }

      // เหลือ 2 role ซึ่งใช้หน้าหลักเดียวกัน
      this.$router.replace("/admin");
    } catch (error) {
      store.commit("clearUser");
      this.$router.replace("/login");
    }
  },
};
</script>
