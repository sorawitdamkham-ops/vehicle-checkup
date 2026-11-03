<!--จะถูกผลักเข้าหน้านี้ตั้งแต่ที่ role เป็น admin แล้ว แสดงเฉพาะ role "admin" เท่านั้น
จะแสดงกราฟ "โดยรวม" ประจำปี-->
<script>
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
} from "chart.js";
import { Bar } from "vue-chartjs";
import ChartDataLabels from "chartjs-plugin-datalabels";
import api from "@/services/api";

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
  ChartDataLabels,
);

export default {
  name: "BarChartComponent",
  components: {
    Bar,
  },
  data() {
    return {
      filteredData: "",
      totalVehicleCount: 0,
      countComplete: 0,
      chartData: {
        labels: ["จำนวนรายการตามแผน", "ผลดำเนินการ"],
        datasets: [
          {
            label: "จำนวนรายการตามแผน",
            backgroundColor: "#42A5F5",
            data: [0, 0],
          },
          {
            label: "ผลดำเนินการ",
            backgroundColor: "#FF7043",
            data: [0, 0],
          },
        ],
      },

      chartOptions: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            suggestedMax: 25,
          },
        },
        plugins: {
          legend: {
            display: true,
            position: "bottom",
          },
          title: {
            display: true,
            text: `สรุปผลตรวจสภาพยานพาหนะ ประจำปี ${this.year}`,
            color: "#0b2a5b",
            font: {
              size: 18,
            },
            padding: {
              top: 20,
              bottom: 30,
            },
          },
          datalabels: {
            color: "#000",
            anchor: "end",
            align: "end",
            font: {
              weight: "bold",
              size: 14,
            },
            formatter: (value) => {
              return value === 0 ? null : value;
            },
          },
        },
      },
    };
  },

  // รับ prop "year" มาจาก parents component(พวกไฟล์ .vue)
  props: {
    year: String,
  },

  created() {
    this.fetchData();
  },

  watch: {
    year(newYear) {
      this.chartOptions.plugins.title.text = `สรุปผลตรวจสภาพยานพาหนะ ประจำปี ${newYear}`;
      this.fetchData();
    },
  },

  methods: {
    async fetchData() {
      try {
        // ยิงเข้า route ของ api ตรงๆเลย ไม่ได้ยิงผ่านฟังก์ชันการยิง api (ผ่าน planRoute.js)
        const response = await api.get(`/plan/data?year=${this.year}`);
        // ยิงผ่าน planRoute.js
        const response2 = await api.get(
          `/plan/status?statusid=6&year=${this.year}`,
        );

        this.totalVehicleCount = response.data.totalVehicleCount;
        this.countComplete = response2.data.count;
        this.updateChartData();
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    },
    // อัพเดทข้อมูลในกราฟเมื่อข้อมูลมีการเปลี่ยนแปลง
    updateChartData() {
      this.chartData = {
        ...this.chartData,
        datasets: [
          {
            ...this.chartData.datasets[0],
            data: [this.totalVehicleCount, 0],
          },
          {
            ...this.chartData.datasets[1],
            data: [0, this.countComplete],
          },
        ],
      };
    },
  },
};
</script>

<!--ตกแต่งผ่าน style ไม่ได้เขียนใน className โดยตรง-->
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
    <!--เนื่องจากกำหนดชื่อหัวข้อของกราฟหรือแท่งข้อมูลในส่วน script แล้วเรียบร้อย-->
    <Bar v-if="chartData" :data="chartData" :options="chartOptions" />
  </div>
</template>

