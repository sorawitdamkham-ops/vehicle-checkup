<script>
import OrgDropdown from "../components/OrgDropdown.vue";
import api from "@/services/api";
import { getPlanYears } from "@/utils/yearOptions";

export default {
  name: "CreateForm",

  components: {
    OrgDropdown,
  },

  data() {
    return {
      isModalOpen: false,
      selectedOrg: null,
      years: [],
      filteredData: [],
      totalMachineCount: null,
    };
  },

  async created() {
    await this.fetchYears();

    if (this.selectedYear) {
      await this.fetchData();
    }
  },

  // computed คือพื้นที่เอาไว้ "คำนวณ"
  computed: {
    selectedYear: {
      get() {
        return String(this.$store.getters.selectedYear || "");
      },
      set(value) {
        const year = String(value || "");

        this.$store.commit("setSelectedYear", year);

        this.$router.replace({
          query: {
            ...this.$route.query,
            year,
          },
        });

        this.fetchData();
      },
    },
  },

  methods: {
    async fetchYears() {
      this.years = await getPlanYears();

      const currentThaiYear = String(new Date().getFullYear() + 543);
      const yearFromQuery = this.$route.query.year
        ? String(this.$route.query.year)
        : "";

      if (yearFromQuery && this.years.includes(yearFromQuery)) {
        this.selectedYear = yearFromQuery;
        return;
      }

      if (!this.selectedYear) {
        this.selectedYear = this.years.includes(currentThaiYear)
          ? currentThaiYear
          : this.years[this.years.length - 1];
      }
    },

    async fetchData() {
      try {
        if (!this.selectedYear) return;

        this.totalMachineCount = null;

        const res = await api.get("/plan/data", {
          params: {
            year: this.selectedYear,
          },
        });

        this.filteredData = (res.data.data || []).sort((a, b) => {
          const orgA = a.organization?.name || "";
          const orgB = b.organization?.name || "";

          return orgA.localeCompare(orgB, "th");
        });

        this.totalMachineCount = res.data.totalMachineCount ?? 0;
      } catch (err) {
        console.error("Error fetching plan data:", err);
        this.filteredData = [];
        this.totalMachineCount = 0;
      }
    },

    toggleModal() {
      // กำหนดให้ตรงข้าม(true)เพื่อเปิด modal เพราะตอนแรกกำหนดเป็น false
      this.isModalOpen = !this.isModalOpen;
    },

    handleOrgSelected(org) {
      this.selectedOrg = org;
    },

    goToNextPage() {
      if (!this.selectedYear) {
        alert("กรุณาเลือกปีจากด้านบนก่อนสร้างแผน");
        return;
      }

      // เมื่อกดปุ่ม OK ให้ push ไปที่หน้ารายการเครื่องจักรของฝ่ายนั้นเท่านั้น(กรณีเลือกทั้งปีและฝ่าย)
      if (this.selectedOrg) {
        this.$router.push({
          name: "CreateFormSelect",
          query: {
            year: this.selectedYear,
            org: JSON.stringify(this.selectedOrg),
          },
        });
      } 
      // เมื่อกดปุ่ม OK ให้ push ไปที่หน้ารายการเครื่องจักร "ทั้งหมด"(กรณีเลือกแค่ปี)
      // !!! สำคัญมาก: จะแนบ "all" ไปกับ url ซึ่งมีผลกับหน้า CreateFormSelect.vue
      else {
        this.$router.push({
          name: "CreateFormSelect",
          query: {
            year: this.selectedYear,
            all: "true",
          },
        });
      }
    },

    goTocreateformedit(orgid, orgname) {
      this.$router.push({
        name: "CreateFormEdit",
        query: {
          year: this.selectedYear,
          org: orgid,
          orgname,
        },
      });
    },
  },
};
</script>

<style scoped>
.error {
  color: red;
  font-size: 12px;
}
</style>

<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="bg-white shadow-md rounded my-6 p-4">
        <div class="flex justify-end items-center mb-4">
          <h2 class="text-xl font-semibold mr-2">เลือกปี</h2>
          <select v-model="selectedYear" class="border p-2 rounded">
            <option v-for="year in years" :key="year" :value="year">
              {{ year }}
            </option>
          </select>
        </div>

        <h1 class="text-green-800 text-3xl font-bold mb-2">
          แผนการตรวจสภาพเครื่องจักรกล
          <span v-if="selectedYear">ปี {{ selectedYear }}</span>
        </h1>

        <!-- แสดงหัวข้อแบบมีเงื่อนไข แสดงรายการกับไม่แสดงรายการ(เพราะไม่มีรายการ) -->
        <h2 v-if="totalMachineCount !== null && totalMachineCount > 0" class="text-orange-500 text-2xl mb-4">
          {{ totalMachineCount }} รายการ
        </h2>

        <h2 v-else-if="totalMachineCount === 0" class="text-gray-500 text-2xl mb-4">
          ไม่พบข้อมูล
        </h2>

        <button @click="toggleModal" class="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 mb-4 rounded-lg">
          สร้างแบบฟอร์มใบตรวจสภาพเครื่องจักรกล
        </button>

        <!-- จะแสดงส่วน modal ต่อไปนี้เมื่อ isModalOpen=true -->
        <div v-if="isModalOpen" class="fixed inset-0 bg-gray-600 bg-opacity-50 flex justify-center items-center">
          <div class="bg-white rounded-lg shadow-lg max-w-lg w-full p-4">
            <h2 class="text-xl font-semibold mb-4">สร้างแผนการตรวจสภาพ</h2>

            <div class="mb-3 flex items-center gap-2">
              <p>ปีที่ตรวจสภาพ :</p>
              <span class="font-semibold text-blue-800">
                {{ selectedYear || "-" }}
              </span>
            </div>

            <div class="mb-4 flex items-center gap-2">
              <p>หน่วยงานเจ้าของเครื่องจักรกล :</p>
              <!-- แนบ emit ให้กับ component OrgDropdown -->
              <!-- กำหนดให้พารามิเตอร์ที่ส่งเข้า handleOrgSelected เป็นอันที่เลือกไปเลย -->
              <OrgDropdown @org-selected="handleOrgSelected" />
            </div>

            <div class="flex justify-end gap-2">
              <!--ทำให้ toggleModal กลับมาเป็น false อีกรอบ(คือสั่งปิด modal นั่นแหล่ะ)-->
              <button @click="toggleModal" class="bg-red-500 text-white px-4 py-2 rounded-lg">
                Cancel
              </button>

              <button @click="goToNextPage" class="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-lg">
                OK
              </button>
            </div>
          </div>
        </div>

        <!--filteredData คือตัวแปรที่รับข้อมูลมาหลักจากดึงข้อมูลผ่าน api-->
        <!--เช็คว่า filteredData มีข้อมูลหรือไม่(โดยการเช็ค length)-->
        <div v-if="filteredData.length" class="overflow-x-auto">
          <table class="min-w-full bg-white mt-4">
            <thead class="bg-orange-300 text-white">
              <tr>
                <th class="py-2">ลำดับ</th>
                <th class="py-2">ปี</th>
                <th class="py-2">หน่วยงาน</th>
                <th class="py-2">จำนวน</th>
                <th class="py-2">การดำเนินการ</th>
              </tr>
            </thead>

            <tbody>
              <tr v-for="(plan, index) in filteredData" :key="`${plan.year}-${plan.orgid}`" class="even:bg-gray-200">
                <td class="text-center py-2">{{ index + 1 }}</td>
                <td class="text-center py-2">{{ plan.year }}</td>
                <td class="text-center py-2">
                  {{ plan.organization?.name || "-" }}
                </td>
                <td class="text-center py-2">{{ plan.machineCount }}</td>
                <td class="text-center py-2">
                  <button @click="
                    goTocreateformedit(
                      plan.orgid,
                      plan.organization?.name || '-',
                    )
                    " class="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg">
                    ดูรายละเอียด
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!--กรณีไม่พบเครื่องจักรเลย-->
        <div v-else-if="totalMachineCount === 0" class="text-gray-500 mt-4">
          ไม่มีข้อมูลแผนในปี {{ selectedYear }}
        </div>
      </div>
    </div>
  </div>
</template>
