<script>
import { mapGetters } from "vuex";
import Swal from "@/utils/swal";
import api from "@/services/api";
import { nameInitial } from "@/utils/nameInitial";
import { confirmLeave } from "@/utils/leaveGuard";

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
      ];
    },

    // กำหนด allowedMenus ให้เป็น array สามารถวนลูปเพื่อสร้างปุ่มเมนูได้
    allowedMenus() {
      if (!this.userRole) return [];
      // นำแต่ละเมนูยัดเข้า array ถูกจำแนกโดย role
      // ทั้งสอง role จะมีอาร์เรย์ allowedMenus ไม่เหมือนกัน
      return this.menus.filter((menu) => menu.roles.includes(this.userRole));
    },

    // ตัวอักษรในวงกลมโปรไฟล์ (ตัวแรกของชื่อจริง ไม่นับคำนำหน้า) หาไม่ได้ = "" จะแสดงไอคอนคนแทน
    profileInitial() {
      return nameInitial(this.currentUser?.name);
    },
    roleText() {
      return this.userRole === "superadmin" ? "ผู้ดูแลระบบ" : "ผู้ใช้งาน";
    },

    // ลิงก์ฟอร์มแจ้งปัญหา (Microsoft Forms) จาก VUE_APP_FEEDBACK_URL ใน frontend/.env (2026-12-15)
    // ใส่ลิงก์ = ปุ่ม "แจ้งปัญหา" ขึ้น / ลบออก = ปุ่มหาย (แก้แล้วต้อง build ใหม่ หรือรีสตาร์ท npm run serve)
    // รับเฉพาะ http(s) กันค่าที่พิมพ์ผิดไปเป็นลิงก์แปลก ๆ
    feedbackUrl() {
      const url = String(process.env.VUE_APP_FEEDBACK_URL || "").trim();
      return /^https?:\/\//i.test(url) ? url : "";
    },
  },

  watch: {
    // เปลี่ยนหน้าแล้วอัปเดตตัวเลข เช่น เพิ่งลงนามเสร็จจำนวนต้องลดลง
    // และปิดเมนูมือถือ เผื่อเปลี่ยนหน้าด้วยปุ่มย้อนกลับของเบราว์เซอร์ตอนเมนูเปิดอยู่
    $route: ["loadSignCount", "closeMenus"],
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
      this.isProfileMenuOpen = false; // เปิดทีละอัน ไม่ให้ซ้อนกัน
    },

    toggleProfileMenu() {
      this.isProfileMenuOpen = !this.isProfileMenuOpen;
      this.isMobileMenuOpen = false;
    },

    closeMenus() {
      this.isMobileMenuOpen = false;
      this.isProfileMenuOpen = false;
    },

    async logout() {
      this.closeMenus();
      // หน้าที่มีสิ่งที่แก้ค้างอยู่ได้ถามก่อน (ถ้าเลือกไปกดบันทึก จะไม่ออกจากระบบ)
      if (!(await confirmLeave())) return;
      const result = await Swal.fire({
        title: "ออกจากระบบ?",
        text: "ต้องการออกจากระบบ หรือไม่",
        icon: "question",
        showCancelButton: true,
        confirmButtonText: "ออกจากระบบ",
        cancelButtonText: "ยกเลิก",
      });
      if (!result.isConfirmed) return;

      await this.$store.dispatch("logout");
      this.$router.push("/login");
    },
  },
};
</script>

<template>
  <!-- ค้างบนสุดของจอตอนเลื่อนหน้า (มือถือและ PC)
       sticky ต้องอยู่ที่กล่องนอกสุดนี้ ไม่ใช่ที่ <nav> เพราะ sticky ค้างได้แค่ในขอบเขตของกล่องแม่
       กล่องแม่ของ <nav> คือกล่องนี้ซึ่งสูงเท่า <nav> พอดี จึงไม่มีที่ให้ค้าง ส่วนกล่องแม่ของกล่องนี้คือทั้งหน้า
       ถ้าเปลี่ยนความสูงแถบหัว ให้แก้ scroll-padding-top ใน App.vue และ lg:top-24 ใน VehicleScoring.vue ด้วย
       (สูงสุด 94px ตอนจอกว้าง 1024-1279px ซึ่งชื่อระบบและเมนูตัดเป็น 2 บรรทัด) -->
  <div class="sticky top-0 z-50" @keydown.esc="closeMenus">
    <!-- NAVBAR -->
    <nav class="bg-navy border-b-4 border-gold shadow-lg">
      <div
        class="container mx-auto px-3 lg:px-4 py-0.5 lg:py-3 flex justify-between items-center gap-2"
      >
        <!-- ผู้ชมที่ไม่ได้เข้าสู่ระบบ กดชื่อระบบแล้วกลับแดชบอร์ดสาธารณะ (หน้า "/" จะพาไปหน้า login) -->
        <router-link :to="isAuthenticated ? '/' : '/dashboard'" class="min-w-0 truncate lg:whitespace-normal lg:overflow-visible text-white text-sm lg:text-lg font-semibold hover:text-gold transition-colors">
          ระบบตรวจสภาพยานพาหนะ<span class="hidden min-[400px]:inline"> ออนไลน์</span>
        </router-link>

        <div class="shrink-0 lg:shrink flex items-center gap-1.5 lg:gap-4">
          <!-- Desktop Menu -->
          <div
            v-if="isAuthenticated && userRole"
            :key="userRole"
            class="hidden lg:flex items-center space-x-4"
          >
          <!-- ปุ่มแจ้งปัญหา: พาออกไปฟอร์มของ Microsoft จึงเป็นปุ่มเปิดแท็บใหม่ ไม่ใช่เมนูแบบอื่น
               (เปิดแท็บเดิมแล้วงานที่กรอกค้างจะหาย) มีไอคอน ↗ บอกว่าออกนอกระบบ
               พื้นขาว ตัวกรมท่า ให้เด่นบนแถบกรมท่า และไม่ซ้ำกับสีทองที่ใช้บอกหน้าที่อยู่ / ปุ่มเข้าสู่ระบบ
               เห็นเฉพาะคนที่เข้าสู่ระบบ (อยู่ในกล่องเมนูที่มี v-if เดียวกัน) -->
            <a v-if="feedbackUrl" :href="feedbackUrl" target="_blank" rel="noopener noreferrer"
              aria-label="แจ้งปัญหาการใช้งาน (เปิดแท็บใหม่)"
              class="inline-flex items-center gap-1 rounded-full bg-white text-navy font-semibold px-3 py-1 hover:bg-mist focus:outline-none focus-visible:ring-2 focus-visible:ring-gold transition-colors whitespace-nowrap">
              แจ้งปัญหา
              <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2"
                stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
              </svg>
            </a>
          <!--สร้างตัวแปร menu เพื่อวนลูปสร้างปุ่มใน allowedMenus
              ชื่อเมนูห้ามตัดคำ (whitespace-nowrap) จอ 1024px ที่เมนูของ superadmin เบียดสุด ให้ชื่อระบบด้านซ้ายขึ้น 2 บรรทัดแทน-->
            <router-link
              v-for="menu in allowedMenus"
              :key="menu.path"
              :to="menu.path"
              class="transition-colors whitespace-nowrap"
              :class="menuClass(menu.path)"
            >
              {{ menu.label }}
              <span v-if="menu.path === '/sign' && signCount"
                class="ml-1 bg-red-500 text-white text-xs rounded-full px-2 py-0.5">
                {{ signCount }}
              </span>
            </router-link>
          </div>

          <button
            v-if="isAuthenticated && userRole"
            type="button"
            @click="toggleMobileMenu"
            :aria-expanded="isMobileMenuOpen"
            aria-controls="mobile-menu"
            :aria-label="isMobileMenuOpen ? 'ปิดเมนู' : 'เปิดเมนู'"
            class="shrink-0 w-10 h-10 text-white hover:text-gold lg:hidden focus:outline-none text-2xl leading-none"
          >
            {{ isMobileMenuOpen ? "✕" : "☰" }}
          </button>

          <!-- โปรไฟล์ (มือถือและ PC): วงกลมขาว ตัวอักษรกรมท่า = ตัวแรกของชื่อจริง กดแล้วเห็นชื่อเต็มกับปุ่มออกจากระบบ
               ใช้วงกลมแทนชื่อ เพราะกว้างเท่าเดิมไม่ว่าชื่อจะยาวแค่ไหน PC ชี้เมาส์แล้วขึ้นชื่อเต็ม -->
          <div v-if="isAuthenticated && userRole" class="relative shrink-0 lg:-my-1">
            <button
              type="button"
              @click="toggleProfileMenu"
              :title="currentUser?.name"
              :aria-expanded="isProfileMenuOpen"
              :aria-label="'โปรไฟล์ ' + (currentUser?.name || '')"
              class="w-8 h-8 lg:w-9 lg:h-9 flex items-center justify-center rounded-full bg-gold text-navy font-bold text-sm lg:text-base leading-none hover:ring-2 hover:ring-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold transition-shadow"
            >
              <span v-if="profileInitial">{{ profileInitial }}</span>
              <svg v-else viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"
                stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6" />
              </svg>
            </button>

            <!-- กล่องโปรไฟล์: กว้างเท่าเนื้อหา (ไม่เกิน 16rem) ชื่อยาวขึ้นบรรทัดใหม่ มีหัวลูกศรชี้ไปที่วงกลม -->
            <transition
              enter-active-class="transition duration-150 ease-out motion-reduce:transition-none"
              enter-from-class="opacity-0 -translate-y-1 scale-95"
              leave-active-class="transition duration-100 ease-in motion-reduce:transition-none"
              leave-to-class="opacity-0 -translate-y-1 scale-95"
            >
              <div
                v-if="isProfileMenuOpen"
                class="absolute right-0 top-full mt-4 origin-top-right w-max min-w-[11.5rem] max-w-[min(16rem,calc(100vw-2rem))] p-3 bg-white text-navy text-left rounded-2xl shadow-xl ring-1 ring-navy/10"
              >
                <span class="absolute -top-1.5 right-2.5 lg:right-3 w-3 h-3 rotate-45 bg-white ring-1 ring-navy/10 [clip-path:polygon(0_0,100%_0,0_100%)]" aria-hidden="true"></span>

                <div class="flex items-center gap-2.5">
                  <span class="shrink-0 w-10 h-10 flex items-center justify-center rounded-full bg-navy text-white font-bold leading-none" aria-hidden="true">
                    <span v-if="profileInitial">{{ profileInitial }}</span>
                    <svg v-else viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2"
                      stroke-linecap="round" stroke-linejoin="round">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6" />
                    </svg>
                  </span>
                  <div class="min-w-0">
                    <p class="text-sm font-semibold leading-snug break-words">{{ currentUser?.name || "-" }}</p>
                    <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span class="text-slate-500">{{ currentUser?.usercode }}</span>
                      <span class="rounded-full px-2 py-0.5 whitespace-nowrap"
                        :class="userRole === 'superadmin' ? 'bg-gold/20 text-navy' : 'bg-mist text-slate-600'">
                        {{ roleText }}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  @click="logout"
                  class="mt-3 w-full min-h-[36px] inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 text-white text-[13px] font-medium hover:bg-red-800 active:bg-red-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                >
                  <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2"
                    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" />
                  </svg>
                  ออกจากระบบ
                </button>
              </div>
            </transition>
          </div>

          <!-- ผู้ชมที่ไม่ได้เข้าสู่ระบบ (เปิดแดชบอร์ดจากลิงก์บนเว็บ อหท.) เห็นแค่ปุ่มนี้ปุ่มเดียว ไม่มีเมนูหน้าอื่น -->
          <router-link v-if="!isAuthenticated" to="/login"
            class="shrink-0 inline-flex items-center min-h-[36px] px-3 lg:px-4 rounded-lg bg-gold hover:bg-gold-deep text-navy text-sm lg:text-base font-semibold transition-colors">
            เข้าสู่ระบบ
          </router-link>
        </div>
      </div>
    </nav>

    <!-- ฉากหลัง แตะนอกเมนูหรือนอกกล่องโปรไฟล์เพื่อปิด (มืดลงเฉพาะตอนเปิดเมนู) -->
    <div v-if="isMobileMenuOpen || isProfileMenuOpen" class="menu-backdrop fixed inset-0 -z-10"
      :class="{ 'bg-navy-deep/40 lg:hidden': isMobileMenuOpen }" @click="closeMenus"></div>

    <!-- MOBILE MENU(กรณี isMobileMenuOpen เป็น true หลังจากกดปุ่ม Hamburger)
         ลอยทับเนื้อหาใต้แถบหัว (absolute) เปิดตอนเลื่อนอยู่กลางหน้า เนื้อหาจะได้ไม่กระโดด
         แต่ละเมนูเป็นแถวเต็มความกว้าง มีเส้นคั่นและลูกศร › ให้รู้ว่ากดได้ / เมนูที่อยู่ตอนนี้มีแถบทองด้านซ้าย -->
    <div
      v-if="isMobileMenuOpen && isAuthenticated && userRole"
      id="mobile-menu"
      :key="'mobile-' + userRole"
      class="lg:hidden absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain bg-navy border-b-4 border-gold text-white text-left text-sm shadow-lg divide-y divide-white/15"
    >
      <!-- ปุ่มแจ้งปัญหา (มือถือ): แถวแรกของเมนู เป็นปุ่มพื้นขาวเต็มความกว้าง เด่นกว่าแถวเมนูปกติ เปิดแท็บใหม่ -->
      <div v-if="feedbackUrl" class="px-4 py-3">
        <a :href="feedbackUrl" target="_blank" rel="noopener noreferrer" @click="closeMenus"
          aria-label="แจ้งปัญหาการใช้งาน (เปิดแท็บใหม่)"
          class="flex items-center justify-center gap-1.5 w-full min-h-[44px] rounded-lg bg-white text-navy font-semibold active:bg-mist focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
          แจ้งปัญหาการใช้งาน
          <svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" />
          </svg>
        </a>
      </div>

      <!--วนลูปเพื่อสร้างปุ่มเมนูเหมือนเดิม-->
      <router-link
        v-for="menu in allowedMenus"
        :key="menu.path"
        :to="menu.path"
        class="flex items-center justify-between gap-3 min-h-[44px] px-5 transition-colors active:bg-white/10"
        :class="[menuClass(menu.path), isMenuActive(menu.path) ? 'shadow-[inset_4px_0_0_#f5b700] bg-white/10' : '']"
        @click="closeMenus"
      >
        <span>
          {{ menu.label }}
          <span v-if="menu.path === '/sign' && signCount"
            class="ml-1 bg-red-500 text-white text-xs rounded-full px-2 py-0.5">
            {{ signCount }}
          </span>
        </span>
        <span class="text-lg leading-none opacity-60" aria-hidden="true">›</span>
      </router-link>
    </div>
  </div>
</template>


