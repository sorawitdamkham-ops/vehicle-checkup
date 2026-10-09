<script>
import api from "@/services/api";
// จริงๆคือ BarChartByDept แต่ใช้ชื่อ BarChartComponent แทน
import BarChartComponent from "@/components/BarChartByDept.vue";
import { getPlanYears } from "@/utils/yearOptions";

export default {
  name: "UserPage",

  components: {
    BarChartComponent,
  },

  data() {
    return {
      years: [],
      departmentName: "",
      loading: true,
      errorMessage: "",
    };
  },

  computed: {
    currentUser() {
      return this.$store.state.user;
    },

    selectedYear: {
      get() {
        return String(this.$store.getters.selectedYear || "");
      },

      set(value) {
        const year = String(value || "");

        this.$store.commit("setSelectedYear", year);

        this.$router
          .replace({
            query: {
              ...this.$route.query,
              year,
            },
          })
          .catch(() => {});
      },
    },
  },

  async created() {
    await this.initializePage();
  },

  methods: {
    async initializePage() {
      try {
        this.loading = true;
        this.errorMessage = "";

        await Promise.all([this.fetchYears(), this.fetchDepartment()]);
      } catch (error) {
        console.error("Error initializing user page:", error);

        this.errorMessage = "ไม่สามารถโหลดข้อมูลได้";
      } finally {
        this.loading = false;
      }
    },

    async fetchDepartment() {
      try {
        const orgid = this.currentUser?.orgid;

        if (!orgid) {
          throw new Error("ไม่พบรหัสหน่วยงานของผู้ใช้งาน");
        }

        const response = await api.get(
          `/org/by-costctr/${encodeURIComponent(orgid)}`,
        );

        this.departmentName =
          response.data?.name || response.data?.longtext || orgid;

        this.departmentOrgid = response.data?.costctr || orgid;
      } catch (error) {
        console.error(
          "Error fetching organization data:",
          error.response?.data || error,
        );

        this.departmentName = "";
        this.departmentOrgid = "";

        this.errorMessage =
          error.response?.data?.message ||
          error.message ||
          "ไม่พบข้อมูลหน่วยงาน";
      }
    },

    async fetchYears() {
      try {
        const result = await getPlanYears();

        this.years = Array.isArray(result)
          ? result.map((year) => String(year))
          : [];

        const currentThaiYear = String(new Date().getFullYear() + 543);

        const yearFromQuery = this.$route.query.year
          ? String(this.$route.query.year)
          : "";

        if (yearFromQuery && this.years.includes(yearFromQuery)) {
          this.selectedYear = yearFromQuery;
          return;
        }

        if (!this.selectedYear && this.years.length > 0) {
          this.selectedYear = this.years.includes(currentThaiYear)
            ? currentThaiYear
            : this.years[this.years.length - 1];
        }
      } catch (error) {
        console.error("Error fetching years:", error);

        this.years = [];

        throw error;
      }
    },
  },
};
</script>

<style scoped>
.chart-section {
  text-align: center;
  margin-top: 0;
}
</style>

<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="bg-white shadow-md rounded my-6 p-4 relative">
        <div class="flex justify-end items-center mb-4">
          <h2 class="text-xl font-semibold mr-2">เลือกปี</h2>

          <select v-model="selectedYear" class="border p-2 rounded">
            <option v-for="year in years" :key="year" :value="year">
              {{ year }}
            </option>
          </select>
        </div>

        <div class="chart-section">
          <BarChartComponent
            v-if="currentUser?.orgid && departmentName && selectedYear"
            :year="selectedYear"
            :orgid="currentUser.orgid"
            :org-name="departmentName"
          />

          <div v-else-if="loading" class="text-center text-gray-500 py-6">
            กำลังโหลดข้อมูล...
          </div>

          <div v-else class="text-center text-red-500 py-6">
            {{ errorMessage || "ไม่พบข้อมูลหน่วยงาน" }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>


