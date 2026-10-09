<script>
import BarChartComponent from "@/components/BarChart.vue";
import BarChartORGComponent from "@/components/BarChartByOrg.vue";
import { getPlanYears } from "@/utils/yearOptions";

export default {
  name: "AdminPage",

  components: {
    BarChartComponent,
    BarChartORGComponent,
  },

  data() {
    return {
      years: [],
    };
  },

  async created() {
    await this.fetchYears();
  },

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
        <!-- year: คือการส่ง prop ไปให้ component(ชื่อต้องตรงกับที่กำหนดในไฟล์ component ด้วยนะ) -->
          <BarChartComponent :year="selectedYear" />
        </div>

        <div class="chart-section">
          <!-- year: คือการส่ง prop ไปให้ component(ชื่อต้องตรงกับที่กำหนดในไฟล์ component ด้วยนะ)-->
          <BarChartORGComponent :year="selectedYear" />
        </div>
      </div>
    </div>
  </div>
</template>


