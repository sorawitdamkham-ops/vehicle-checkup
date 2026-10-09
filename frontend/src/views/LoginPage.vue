<!-- เป็นหน้าที่ไม่มี UI -->
<!-- ต้อง import store มาด้วยเพราะต้องการตรวจสอบข้อมูลของบุคลากร -->
<script>
import store from "@/store";

export default {
  name: "LoginPage",

  // สั่งให้ทำลอจิกเหล่านี้หากหน้า LoginPage ถูกเปิดขึ้นมา(แม้ว่าจะไม่มี UI ก็ตาม)
  mounted() {
    
    // ตรวจสอบก่อนว่า store มีการเก็บข้อมูลของ user ไว้หรือยัง
    const user = store.state.user;

    // ถ้ามี ก็ไม่ต้อง redirect ไปที่ login แล้ว และตรวจสอบ role ต่อไป
    if (user) {
      sessionStorage.removeItem("login-redirect-attempted");
      this.$router.replace(user.role === "admin" ? "/admin" : "/user");
      return;
    }

    // หากหลุดเงื่อนไขด้านบน
    // กำหนดให้ attempted แทนสัญญาณการ "ไม่กลับไป" redirect ไปที่หน้า login
    const attempted = sessionStorage.getItem("login-redirect-attempted") === "true";

    // เตะไปที่หน้า login
    if (!attempted) {
      sessionStorage.setItem("login-redirect-attempted", "true");
      window.location.replace(process.env.VUE_APP_API_BASE_URL + "/login");
    }
  },
};
</script>
