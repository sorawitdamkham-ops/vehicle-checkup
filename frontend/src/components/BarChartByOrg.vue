<!--แสดงเฉพาะ role "admin" เท่านั้น
กราฟแสดงข้อมูลแบบ "จำแนกฝ่าย"-->
<script>
import api from "@/services/api";
import { Bar } from "vue-chartjs";
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
} from "chart.js";

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
);

export default {
  name: "BarChartOrg",
  components: {
    Bar,
  },
  data() {
    return {
      chartData: null,
      chartOptions: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            suggestedMax: 10,
          },
        },
        plugins: {
          legend: {
            display: true,
            position: "bottom",
          },
          title: {
            display: true,
            text: `สรุปผลตรวจสภาพยานพาหนะ ประจำปี ${this.year} จำแนกฝ่าย`,
            color: "#0b2a5b",
            font: {
              size: 18,
            },
            padding: {
              top: 20,
              bottom: 30,
            },
          },
        },
      },
    };
  },
  props: {
    year: String,
  },

  created() {
    this.fetchData();
  },

  watch: {
    year(newYear) {
      this.chartOptions.plugins.title.text = `สรุปผลตรวจสภาพยานพาหนะ ประจำปี ${newYear} จำแนกตามฝ่าย`;
      this.fetchData();
    },
  },
  methods: {
    async fetchData() {
      try {
        // ยิงผ่าน route โดยตรงเลย (planRoute.js)
        const planResponse = await api.get(`/plan/data?year=${this.year}`);
        const plannedData = planResponse.data.data;

        // ยิงผ่าน route โดยตรงเลย (planRoute.js)
        const actualResponse = await api.get(
          `/plan/status?statusid=6&year=${this.year}`,
        );
        const actualData = actualResponse.data.machines;

        // "item.organization.name" และ "item.vehicleCount"
        // ตัวแปร organization และ vehicleCount ถูกกำหนดที่ planController
        const plannedLabels = plannedData.map((item) => item.organization.name);
        const plannedCounts = plannedData.map((item) => item.vehicleCount);

        const actualCountsByOrg = {};
        actualData.forEach((item) => {
          const orgName = item.organization.name;
          if (actualCountsByOrg[orgName]) {
            actualCountsByOrg[orgName]++;
          } else {
            actualCountsByOrg[orgName] = 1;
          }
        });

        const actualCounts = plannedLabels.map(
          (label) => actualCountsByOrg[label] || 0,
        );

        this.chartData = {
          labels: plannedLabels,
          datasets: [
            {
              label: "จำนวนรายการตามแผน",
              backgroundColor: "#42A5F5",
              data: plannedCounts,
            },
            {
              label: "ผลดำเนินการ",
              backgroundColor: "#FF7043",
              data: actualCounts,
            },
          ],
        };
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    },
  },
};
</script>

<style scoped>
.chart-container {
  max-width: 100%;
  width: 80%;
  height: 400px;
  margin: 0 auto;
}

h2 {
  text-align: center;
  margin-bottom: 20px;
}
</style>


<template>
  <div class="chart-container">
    <Bar v-if="chartData" :data="chartData" :options="chartOptions" />
  </div>
</template>

