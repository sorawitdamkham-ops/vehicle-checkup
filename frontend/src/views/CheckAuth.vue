<!-- หน้านี้ไม่มี UI มีเพียง logic ในการตรวจสอบ Authentication เท่านั้น-->
<script>
import api from "@/services/api";
import store from "@/store";

export default {
  name: "CheckAuth",

  async mounted() {
    try {
      const response = await api.get("/auth/check");
      const user = response.data;

      // เก็บข้อมูลบุคลากรที่ดึงมาได้ไว้ใน store(ทำให้สามารถเรียกใช้จากไฟล์อื่นได้โดยไม่ต้อง import)
      store.commit("setUser", user);

      // reset สถานะเพื่อป้องกันการติดในลูปเด้งไปที่หน้า login(เพราะเราได้ข้อมูลของ user มาแล้ว)
      sessionStorage.removeItem("login-redirect-attempted");

      // ตรวจสอบ role ผู้ใช้งาน(ทั้งสอง role บทบาทไม่เหมือนกัน)
      if (user.role === "admin") {
        this.$router.replace("/admin");
      } else {
        this.$router.replace("/user");
      }
    } catch (error) {
      store.commit("clearUser");
      this.$router.replace("/login");
    }
  },
};
</script>