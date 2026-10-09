<!--แสดงใน role "user" เท่านั้น
แสดงกราฟข้อมูล "ภายในหน่วยงาน" เท่านั้น-->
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
  name: "BarChartByDept",

  components: {
    Bar,
  },

  props: {
    year: {
      type: String,
      default: "",
    },

    orgid: {
      type: String,
      default: "",
    },

    orgName: {
      type: String,
      default: "",
    },
  },

  data() {
    return {
      loading: true,
      errorMessage: "",

      totalMachineCount: 0,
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
    };
  },

  computed: {
    requestKey() {
      return `${this.year}|${this.orgid}`;
    },

    chartOptions() {
      return {
        responsive: true,
        maintainAspectRatio: false,

        scales: {
          y: {
            beginAtZero: true,
            suggestedMax: 25,

            ticks: {
              precision: 0,
            },
          },
        },

        plugins: {
          legend: {
            display: true,
            position: "bottom",
          },

          title: {
            display: true,

            text: `สรุปผลตรวจสภาพเครื่องจักรกล หน่วยงาน ${
              this.orgName || "-"
            } ประจำปี ${this.year || "-"}`,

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

            formatter(value) {
              return value === 0 ? null : value;
            },
          },
        },
      };
    },
  },

  watch: {
    requestKey: {
      immediate: true,

      handler() {
        if (this.year && this.orgid) {
          this.fetchData();
        } else {
          this.loading = false;
        }
      },
    },
  },

  methods: {
    async fetchData() {
      try {
        this.loading = true;
        this.errorMessage = "";

        const [planResponse, statusResponse] = await Promise.all([
          api.get("/plan/data", {
            params: {
              year: this.year,
              orgid: this.orgid,
            },
          }),

          api.get("/plan/status", {
            params: {
              statusid: 6,
              year: this.year,
              orgid: this.orgid,
            },
          }),
        ]);

        this.totalMachineCount =
          Number(planResponse.data?.totalMachineCount) || 0;

        this.countComplete = Number(statusResponse.data?.count) || 0;

        this.updateChartData();
      } catch (error) {
        console.error(
          "Error fetching chart data:",
          error.response?.data || error,
        );

        this.totalMachineCount = 0;
        this.countComplete = 0;

        this.updateChartData();

        this.errorMessage =
          error.response?.data?.message || "ไม่สามารถโหลดข้อมูลกราฟได้";
      } finally {
        this.loading = false;
      }
    },

    updateChartData() {
      this.chartData = {
        labels: ["จำนวนรายการตามแผน", "ผลดำเนินการ"],

        datasets: [
          {
            label: "จำนวนรายการตามแผน",
            backgroundColor: "#42A5F5",

            data: [this.totalMachineCount, 0],
          },

          {
            label: "ผลดำเนินการ",
            backgroundColor: "#FF7043",

            data: [0, this.countComplete],
          },
        ],
      };
    },
  },
};
</script>

<style scoped>
.chart-container {
  width: 80%;
  max-width: 100%;
  height: 400px;
  margin: 0 auto;
}
</style>


<template>
  <div class="chart-container">
    <div
      v-if="loading"
      class="flex items-center justify-center h-full text-gray-500"
    >
      กำลังโหลดข้อมูล...
    </div>

    <div
      v-else-if="errorMessage"
      class="flex items-center justify-center h-full text-red-500"
    >
      {{ errorMessage }}
    </div>

    <Bar v-else :data="chartData" :options="chartOptions" />
  </div>
</template>

