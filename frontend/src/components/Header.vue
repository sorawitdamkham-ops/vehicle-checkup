<script>
import { mapGetters } from "vuex";
import api from "@/services/api";

export default {
  data() {
    return {
      isMobileMenuOpen: false,
      isProfileMenuOpen: false,
      // จำนวนงานที่รอเราลงนามหรืออนุมัติ แสดงเป็นตัวเลขข้างเมนู "ลงนาม"
      signCount: 0,
    };
  },

  computed: {
    // map กับเมนู
    ...mapGetters(["currentUser", "isAuthenticated", "userRole"]),

    menus() {
      return [
        // กำหนดว่าแต่ละหน้าให้กำหนด label เป็นอะไร และ role ใดที่สามารถเข้าถึงได้บ้าง
        { path: "/admin", label: "หน้าหลัก", roles: ["superadmin", "admin"] },
        { path: "/create-form", label: "สร้างแบบฟอร์ม", roles: ["superadmin", "admin"] },
        { path: "/save-data", label: "บันทึกข้อมูล", roles: ["superadmin", "admin"] },
        { path: "/sign", label: "ลงนาม", roles: ["superadmin", "admin"] },
        { path: "/report", label: "รายงาน", roles: ["superadmin", "admin"] },
        { path: "/manage", label: "จัดการข้อมูล", roles: ["superadmin"] },
        { path: "/criteria", label: "เกณฑ์คะแนน", roles: ["superadmin"] },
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

  watch: {
    // เปลี่ยนหน้าแล้วอัปเดตตัวเลข เช่น เพิ่งลงนามเสร็จจำนวนต้องลดลง
    $route: "loadSignCount",
  },

  mounted() {
    this.loadSignCount();
  },

  methods: {
    // เมนูไหนกำลังถูกใช้งานอยู่ ใช้ค้างสีเหลืองไว้ให้รู้ว่าตอนนี้อยู่หน้าไหน
    //
    // ไม่ใช้คลาส router-link-active ที่ vue-router ใส่ให้เอง เพราะมันตรงกับ
    // เส้นทางนั้นเป๊ะ ๆ พอเข้าหน้าย่อยอย่าง /save-data-history
    // เมนู "บันทึกข้อมูล" จะดับไป ทั้งที่ผู้ใช้ยังอยู่ในกลุ่มงานเดิม
    //
    // จึงนับว่าเป็นเมนูเดียวกันเมื่อเส้นทางตรงกัน หรือเป็นหน้าย่อยของมัน
    //   /save-data   -> /save-data-history
    //   /create-form -> /create-form-select, /create-form-edit
    //   /sign        -> /sign-detail
    //   /manage      -> /manage/org, /manage/import
    //
    // ต้องเช็กตัวคั่นถัดไปว่าเป็น - หรือ / ด้วย ไม่ใช้ startsWith เฉย ๆ
    // ไม่งั้นเส้นทางที่บังเอิญขึ้นต้นเหมือนกันจะติดสีไปด้วยทั้งที่คนละเมนู
    isMenuActive(path) {
      const current = this.$route.path;
      if (current === path) return true;
      if (!current.startsWith(path)) return false;
      const next = current.charAt(path.length);
      return next === "-" || next === "/";
    },

    menuClass(path) {
      return this.isMenuActive(path)
        ? "text-gold font-semibold"
        : "text-white hover:text-gray-400";
    },

    async loadSignCount() {
      if (!this.isAuthenticated) {
        this.signCount = 0;
        return;
      }

      try {
        const res = await api.get("/vehicle-inspection/pending-signatures");
        // to_approve มีเฉพาะ superadmin (งานที่ลงนามแล้ว รอเราอนุมัติ)
        const { my_turn = 0, to_approve = 0 } = res.data.counts || {};
        this.signCount = my_turn + to_approve;
      } catch {
        // ไม่ให้ตัวเลขแจ้งเตือนทำให้ทั้งหน้าพัง
        this.signCount = 0;
      }
    },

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

    async logout() {
      if (confirm("ต้องการออกจากระบบ หรือไม่")) {
        await this.$store.dispatch("logout");
        this.$router.push("/login");
      }
    },
  },
};
</script>

<template>
  <div>
    <!-- NAVBAR -->
    <nav class="bg-navy border-b-4 border-gold sticky top-0 z-50 shadow-lg">
      <div
        class="container mx-auto px-4 py-3 flex justify-between items-center"
      >
        <router-link to="/" class="text-white text-lg font-semibold hover:text-gold transition-colors">
          ระบบตรวจสภาพยานพาหนะ ออนไลน์
        </router-link>

        <button
          @click="toggleMobileMenu"
          class="text-white hover:text-gold lg:hidden focus:outline-none text-2xl leading-none"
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
            class="transition-colors"
            :class="menuClass(menu.path)"
          >
            {{ menu.label }}
            <span v-if="menu.path === '/sign' && signCount"
              class="ml-1 bg-red-500 text-white text-xs rounded-full px-2 py-0.5">
              {{ signCount }}
            </span>
          </router-link>

          <div class="relative ml-4">
            <!--ทำให้ isProfileMenuOpen เป็น true เพื่อแสดงปุ่มล็อกเอาท์-->
            <button
              @click="toggleProfileMenu"
              class="flex items-center text-white hover:text-gold transition-colors"
            >
              {{ currentUser?.name }}
              <span class="ml-1">▼</span>
            </button>

            <div
              v-if="isProfileMenuOpen"
              class="absolute right-0 mt-2 w-40 bg-white text-navy border border-line rounded-lg shadow-lg overflow-hidden"
            >
              <button
                @click="logout"
                class="block w-full text-left px-4 py-2 hover:bg-mist transition-colors"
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
      class="lg:hidden bg-navy border-b-4 border-gold text-white p-4 space-y-2"
    >
    <!--วนลูปเพื่อสร้างปุ่มเมนูเหมือนเดิม-->
      <router-link
        v-for="menu in allowedMenus"
        :key="menu.path"
        :to="menu.path"
        class="block transition-colors"
        :class="menuClass(menu.path)"
        @click="closeMobile"
      >
        {{ menu.label }}
        <span v-if="menu.path === '/sign' && signCount"
          class="ml-1 bg-red-500 text-white text-xs rounded-full px-2 py-0.5">
          {{ signCount }}
        </span>
      </router-link>

      <button @click="logout" class="text-white hover:text-gold transition-colors">ออกจากระบบ</button>
    </div>
  </div>
</template>


