<!-- กราฟวงกลมสัดส่วนสถานะ (แดชบอร์ด 9.1 / 9.2)
     ซ่อนสถานะที่เป็น 0 แบบระบบเก่า ตัวเลขรวมอยู่กลางวง
     ในชิ้นแสดงจำนวนคันเมื่อชิ้นใหญ่พอ ชี้เมาส์ดูจำนวนและเปอร์เซ็นต์ได้ทุกชิ้น -->
<script>
import { Chart as ChartJS, ArcElement, Tooltip } from "chart.js";
import { Doughnut } from "vue-chartjs";
import ChartDataLabels from "chartjs-plugin-datalabels";
import { statusColor, statusLabelColor } from "@/utils/statusPalette";

ChartJS.register(ArcElement, Tooltip, ChartDataLabels);

// ชิ้นเล็กกว่านี้ไม่ใส่ตัวเลข เพราะตัวเลขจะล้นออกนอกชิ้น
const MIN_LABEL_SHARE = 0.05;

export default {
  name: "StatusDoughnut",
  components: { Doughnut },
  props: {
    statuses: { type: Array, required: true }, // [{ id, name }]
    counts: { type: Object, required: true }, // { statusid: จำนวน }
    total: { type: Number, required: true },
  },
  computed: {
    slices() {
      return this.statuses
        .map((s) => ({ ...s, n: Number(this.counts[s.id] || 0) }))
        .filter((s) => s.n > 0);
    },
    chartData() {
      return {
        labels: this.slices.map((s) => s.name),
        datasets: [
          {
            data: this.slices.map((s) => s.n),
            backgroundColor: this.slices.map((s) => statusColor(s.id)),
            borderColor: "#ffffff",
            borderWidth: 2,
            hoverOffset: 6,
          },
        ],
      };
    },
    chartOptions() {
      const total = this.total;
      const slices = this.slices;
      return {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "58%",
        animation: { duration: 300 },
        plugins: {
          legend: { display: false },
          title: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const pct = total ? ((ctx.parsed / total) * 100).toFixed(1) : 0;
                return ` ${ctx.label} ${ctx.parsed} คัน (${pct}%)`;
              },
            },
          },
          datalabels: {
            display: (ctx) => total > 0 && ctx.dataset.data[ctx.dataIndex] / total >= MIN_LABEL_SHARE,
            color: (ctx) => statusLabelColor(slices[ctx.dataIndex].id),
            font: { weight: "600", size: 12 },
            formatter: (value) => `${value}`,
          },
        },
      };
    },
  },
  methods: {
    statusColor,
  },
};
</script>

<template>
  <div class="flex flex-col items-center gap-3">
    <div class="relative w-full max-w-[260px] aspect-square">
      <Doughnut v-if="slices.length" :data="chartData" :options="chartOptions" />
      <div v-else class="absolute inset-0 rounded-full border-[28px] border-line"></div>
      <!-- ตัวเลขรวมกลางวง -->
      <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span class="text-xl lg:text-3xl font-semibold text-navy leading-none">{{ total }}</span>
        <span class="text-xs text-slate-500 mt-1">คันทั้งหมด</span>
      </div>
    </div>

    <!-- คำอธิบายสีเฉพาะสถานะที่มีรถ (การ์ดด้านล่างแสดงครบทุกสถานะอยู่แล้ว) -->
    <ul class="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-600">
      <li v-for="s in slices" :key="s.id" class="inline-flex items-center gap-1.5">
        <span class="w-3 h-3 rounded-sm" :style="{ backgroundColor: statusColor(s.id) }"></span>
        {{ s.name }}
      </li>
    </ul>
  </div>
</template>
