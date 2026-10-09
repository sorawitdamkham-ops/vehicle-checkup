<script>
import { mapGetters } from "vuex";

export default {
  data() {
    return {
      isMobileMenuOpen: false,
      isProfileMenuOpen: false,
    };
  },

  computed: {
    // map กับเมนู
    ...mapGetters(["currentUser", "isAuthenticated", "userRole"]),

    menus() {
      return [
        // กำหนดว่าแต่ละหน้าให้กำหนด label เป็นอะไร และ role ใดที่สามารถเข้าถึงได้บ้าง
        { path: "/admin", label: "หน้าหลัก", roles: ["admin"] },
        { path: "/user", label: "หน้าหลัก", roles: ["user"] },
        { path: "/create-form", label: "สร้างแบบฟอร์ม", roles: ["admin"] },
        { path: "/save-data", label: "บันทึกข้อมูล", roles: ["admin"] },
        { path: "/sign", label: "ลงนาม", roles: ["admin", "user"] },
        { path: "/report", label: "รายงาน", roles: ["admin", "user"] },
      ];
    },

    // กำหนด allowedMenus ให้เป็น array สามารถวนลูปเพื่อสร้างปุ่มเมนูได้
    allowedMenus() {
      if (!this.userRole) return [];
      // นำแต่ละเมนูยัดเข้า array ถูกจำแนกโดย role
      // ทั้งสอง role จะมีอาร์เรย์ allowedMenus ไม่เหมือนกัน
      return this.menus.filter((menu) => menu.roles.includes(this.userRole));
    },
  },

  methods: {
    toggleMobileMenu() {
      // ทำให้ isMobileMenuOpen เป็น true เมื่อแสดงเมนูสำหรับมือถือ
      this.isMobileMenuOpen = !this.isMobileMenuOpen;
    },

    toggleProfileMenu() {
      this.isProfileMenuOpen = !this.isProfileMenuOpen;
    },

    closeMobile() {
      this.isMobileMenuOpen = false;
    },

    logout() {
      if (confirm("ต้องการออกจากระบบ หรือไม่")) {
        this.$store.dispatch("logout");

        window.location.replace(process.env.VUE_APP_API_BASE_URL + "/logout");
      }
    },
  },

  // watch: {
  //   userRole(newRole) {
  //     console.log("Role changed:", newRole);
  //   },
  // },
};
</script>

<template>
  <div>
    <!-- NAVBAR -->
    <nav class="bg-gray-800 sticky top-0 z-50 shadow-lg">
      <div
        class="container mx-auto px-4 py-3 flex justify-between items-center"
      >
        <router-link to="/" class="text-white text-lg font-semibold">
          ระบบตรวจสภาพเครื่องจักรกล ออนไลน์
        </router-link>

        <button
          @click="toggleMobileMenu"
          class="text-white lg:hidden focus:outline-none"
        >
          ☰
        </button>

        <!-- Desktop Menu -->
        <div
          v-if="isAuthenticated && userRole"
          :key="userRole"
          class="hidden lg:flex items-center space-x-4"
        >
        <!--สร้างตัวแปร menu เพื่อวนลูปสร้างปุ่มใน allowedMenus-->
          <router-link
            v-for="menu in allowedMenus"
            :key="menu.path"
            :to="menu.path"
            class="text-white hover:text-gray-300"
          >
            {{ menu.label }}
          </router-link>

          <div class="relative ml-4">
            <!--ทำให้ isProfileMenuOpen เป็น true เพื่อแสดงปุ่มล็อกเอาท์-->
            <button
              @click="toggleProfileMenu"
              class="flex items-center text-white"
            >
              {{ currentUser?.displayName }}
              <span class="ml-1">▼</span>
            </button>

            <div
              v-if="isProfileMenuOpen"
              class="absolute right-0 mt-2 w-40 bg-white text-gray-700 rounded shadow-lg"
            >
              <button
                @click="logout"
                class="block w-full text-left px-4 py-2 hover:bg-gray-100"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>

    <!-- MOBILE MENU(กรณี isMobileMenuOpen เป็น true หลังจากกดปุ่ม Hamburger) -->
    <div
      v-if="isMobileMenuOpen && isAuthenticated && userRole"
      :key="'mobile-' + userRole"
      class="lg:hidden bg-gray-800 text-white p-4 space-y-2"
    >
    <!--วนลูปเพื่อสร้างปุ่มเมนูเหมือนเดิม-->
      <router-link
        v-for="menu in allowedMenus"
        :key="menu.path"
        :to="menu.path"
        class="block"
        @click="closeMobile"
      >
        {{ menu.label }}
      </router-link>

      <button @click="logout">ออกจากระบบ</button>
    </div>
  </div>
</template>


