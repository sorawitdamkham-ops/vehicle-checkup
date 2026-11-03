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
  <!-- พื้นหลังใช้ฟ้าอ่อนจากจานสีของระบบ แทนเทากลาง ๆ ที่ไม่ได้มาจากไหน -->
  <div class="min-h-screen bg-mist">
    <div class="container mx-auto p-4">
      <!-- overflow-hidden เพื่อให้มุมโค้งตัดแถบทองด้านบนให้พอดี
           แถบทองนี้เป็นสัญลักษณ์เดียวกับหัวกล่องล็อกอิน ใช้ผูกหน้าต่าง ๆ เข้าด้วยกัน -->
      <div class="bg-white border border-line rounded-xl shadow-sm my-6 relative overflow-hidden">
        <div class="h-1"></div>

        <div class="p-4">
          <div class="flex justify-end items-center mb-4 gap-2">
            <h2 class="text-xl font-semibold text-navy">เลือกปี</h2>
            <select
              v-model="selectedYear"
              class="bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
            >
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
  </div>
</template>


