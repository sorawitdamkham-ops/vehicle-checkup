<template>
  <div class="min-h-screen bg-mist">
    <div class="container mx-auto p-4">
      <div class="text-left">
        <router-link to="/create-form"
          class="inline-block bg-white border border-line text-navy hover:bg-mist font-medium py-2 px-4 rounded-lg transition-colors">
          &larr; ย้อนกลับ
        </router-link>
      </div>

      <div class="bg-white border border-line rounded-xl shadow-sm my-6 overflow-hidden">
        <div class="h-1"></div>
        <div class="p-4 space-y-4">
          <h1 class="text-navy text-3xl font-bold mb-2">
            แก้ไขรายการยานพาหนะหน่วยงาน {{ receivedOrgName }} ปี {{ receivedYear }}
          </h1>

          <input v-model="searchKeyword" type="text" placeholder="ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)"
            class="bg-mist border border-line text-navy text-center rounded-lg py-2 px-4 w-64 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />

          <div class="overflow-x-auto">
            <table class="min-w-full bg-white">
              <thead class="bg-blue-200 text-navy border-b-2">
                <tr>
                  <th class="text-center py-2">เลือก</th>
                  <th class="text-center py-2">ลำดับ</th>
                  <th class="text-center py-2">ทะเบียน</th>
                  <th class="text-center py-2">ยี่ห้อ</th>
                  <th class="text-center py-2">รุ่น</th>
                  <th class="text-center py-2">อายุการใช้งาน (ปี)</th>
                  <th class="text-center py-2">ตรวจปีล่าสุด</th>
                </tr>
              </thead>

              <tbody>
                <tr v-if="filteredVehicles.length === 0">
                  <td colspan="7" class="text-center py-4 text-slate-500">
                    ไม่พบข้อมูล
                  </td>
                </tr>

                <tr v-for="(item, index) in filteredVehicles" :key="item.id"
                  class="even:bg-mist/40 hover:bg-mist transition-colors">
                  <td class="text-center py-2">
                    <input type="checkbox" v-model="item.selected" />
                  </td>

                  <td class="text-center py-2">{{ index + 1 }}</td>

                  <td class="text-center py-2">
                    {{ item.detail?.plate_no || "-" }}
                  </td>

                  <td class="text-center py-2">
                    {{ item.detail?.brand || "-" }}
                  </td>

                  <td class="text-center py-2">
                    {{ item.detail?.model || "-" }}
                  </td>

                  <td class="text-center py-2">
                    {{ getVehicleAge(item.detail?.first_use_date) }}
                  </td>

                  <td class="text-center py-2">
                    {{ item.lastCheckYear || "-" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <div class="flex justify-center gap-2">
      <button @click="deleteSelected"
        class="bg-white border border-red-300 text-red-700 hover:bg-red-50 font-medium px-4 py-2 focus:outline-none rounded-lg transition-colors">
        ลบยานพาหนะ
      </button>

      <router-link to="/create-form"
        class="inline-block bg-navy hover:bg-navy-deep text-white font-medium px-4 py-2 focus:outline-none rounded-lg transition-colors">
        ยืนยัน
      </router-link>
    </div>
  </div>
</template>

<script>
import Swal from "sweetalert2";
import api from "@/services/api";

export default {
  name: "CreateFormEdit",

  data() {
    return {
      vehicles: [],
      searchKeyword: "",
      currentThaiYear: new Date().getFullYear() + 543,
    };
  },

  created() {
    this.fetchData();
  },

  computed: {
    receivedOrg() {
      return this.$route.query.org;
    },

    receivedOrgName() {
      return this.$route.query.orgname;
    },

    receivedYear() {
      return this.$route.query.year;
    },

    filteredVehicles() {
      const keyword = this.searchKeyword.toLowerCase().trim();

      return this.vehicles
        .filter((item) => {
          const plateNo = item.detail?.plate_no?.toLowerCase() || "";
          const brand = item.detail?.brand?.toLowerCase() || "";
          const model = item.detail?.model?.toLowerCase() || "";

          return (
            plateNo.includes(keyword) ||
            brand.includes(keyword) ||
            model.includes(keyword)
          );
        })
        .sort((a, b) => {
          const plateA = a.detail?.plate_no || "";
          const plateB = b.detail?.plate_no || "";
          return plateA.localeCompare(plateB, "th");
        });
    },
  },

  methods: {
    async fetchData() {
      try {
        const response = await api.get("/plan/data/vehicles", {
          params: {
            year: this.receivedYear,
            orgid: this.receivedOrg,
          },
        });

        this.vehicles = response.data.map((item) => ({
          ...item,
          selected: false,
        }));
      } catch (error) {
        console.error("Error fetching vehicles:", error);
        alert("ดึงข้อมูลยานพาหนะไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    },

    // คำนวณอายุการใช้งานจาก first_use_date (format: YYYY-MM-DD ค.ศ.)
    getVehicleAge(firstUseDate) {
      if (!firstUseDate) return "-";

      const date = new Date(firstUseDate);
      if (Number.isNaN(date.getTime())) return "-";

      // แปลง ค.ศ. เป็น พ.ศ. แล้วหาผลต่าง
      const useYear = date.getFullYear() + 543;
      const age = this.currentThaiYear - useYear;

      return age >= 100 || age < 0 ? "-" : age;
    },

    // ข้อความแจ้งผลของการลบแผน ใช้ sweetalert2 ทั้งหมด ไม่ใช้ alert() ของเบราว์เซอร์
    notify(icon, title, text = "") {
      return Swal.fire({ icon, title, text, confirmButtonText: "ตกลง" });
    },

    async deleteSelected() {
      try {
        const selectedVehicles = this.vehicles.filter(
          (item) => item.selected,
        );

        const planIds = selectedVehicles.map((item) => item.id);

        if (planIds.length === 0) {
          this.notify("warning", "กรุณาเลือกยานพาหนะที่ต้องการลบ");
          return;
        }

        // ดูแผนของฝ่ายอื่นได้ แต่ลบได้เฉพาะแผนในฝ่ายตัวเอง (superadmin ได้ทุกฝ่าย)
        // เทียบ orgid ปัจจุบันของรถทุกคันที่เลือก กฎเดียวกับหลังบ้าน (services/orgAccess.js)
        const user = this.$store.state.user;
        const otherOrg = user?.role !== "superadmin" &&
          selectedVehicles.some((item) => String(item.detail?.orgid || "") !== String(user?.orgid || ""));
        if (otherOrg) {
          this.notify("error", "ลบแผนไม่ได้", "ไม่สามารถลบแผนตรวจสภาพยานพาหนะที่อยู่หน่วยงานภายในฝ่ายอื่นได้");
          return;
        }

        const response = await api.delete("/plan/delete-selected", {
          params: {
            id: planIds,
          },
        });

        if (response.status === 200) {
          this.vehicles = this.vehicles.filter((item) => !item.selected);
          this.notify("success", "ลบแผนเรียบร้อย", `ลบยานพาหนะออกจากแผนแล้ว จำนวน ${planIds.length} รายการ`);
        }
      } catch (error) {
        console.error("Error deleting vehicles:", error);
        if (error.response?.status === 403) {
          this.notify("error", "ลบแผนไม่ได้",
            error.response.data?.message || "ไม่สามารถลบแผนตรวจสภาพยานพาหนะที่อยู่หน่วยงานภายในฝ่ายอื่นได้");
        } else {
          this.notify("error", "ลบแผนไม่สำเร็จ", "เกิดข้อผิดพลาดในการลบข้อมูล");
        }
      }
    },
  },
};
</script>

<style scoped></style>
