<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="text-left">
        <router-link to="/create-form" class="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-lg">
          Back
        </router-link>
      </div>

      <div class="bg-white shadow-md rounded my-6 p-4">
        <h1 class="text-green-800 text-3xl font-bold mb-2">
          แก้ไขรายการยานพาหนะหน่วยงาน {{ receivedOrgName }} ปี {{ receivedYear }}
        </h1>

        <input v-model="searchKeyword" type="text" placeholder="ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ, รุ่น)"
          class="border rounded text-center py-2 px-4 mb-4" />

        <div class="overflow-x-auto">
          <table class="min-w-full bg-white">
            <thead class="bg-orange-300 text-white">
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
                <td colspan="7" class="text-center py-4 text-gray-500">
                  ไม่พบข้อมูล
                </td>
              </tr>

              <tr v-for="(item, index) in filteredVehicles" :key="item.id" class="even:bg-gray-100">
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

    <div class="flex justify-center gap-2">
      <button @click="deleteSelected"
        class="bg-red-500 text-white px-4 py-2 hover:bg-red-600 focus:outline-none rounded-lg">
        ลบยานพาหนะ
      </button>

      <router-link to="/create-form"
        class="bg-green-500 text-white px-4 py-2 hover:bg-green-600 focus:outline-none rounded-lg">
        ยืนยัน
      </router-link>
    </div>
  </div>
</template>

<script>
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
        const response = await api.get("/plan/data/machine", {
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

    async deleteSelected() {
      try {
        const selectedVehicles = this.vehicles.filter(
          (item) => item.selected,
        );

        const planIds = selectedVehicles.map((item) => item.id);

        if (planIds.length === 0) {
          alert("กรุณาเลือกยานพาหนะที่ต้องการลบ");
          return;
        }

        const response = await api.delete("/plan/delete-machines", {
          params: {
            id: planIds,
          },
        });

        if (response.status === 200) {
          this.vehicles = this.vehicles.filter((item) => !item.selected);
          alert("ดำเนินการลบข้อมูลแล้ว");
        }
      } catch (error) {
        console.error("Error deleting vehicles:", error);
        alert("ไม่สามายานพาหนะลบข้อมูลได้");
      }
    },
  },
};
</script>

<style scoped></style>
