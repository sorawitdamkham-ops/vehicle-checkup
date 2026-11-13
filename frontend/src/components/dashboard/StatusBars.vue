<!-- กราฟแท่งแนวนอนซ้อนสีตามสถานะ (แดชบอร์ด 9.1 แยกตามสายงาน / 9.2 แยกตามกอง/แผนก)
     1 แท่ง = 1 แถวใน rows ซ้อนสีตามสถานะ เว้นช่องขาว 2px ระหว่างสี
     ตัวเลขในแท่งใส่เฉพาะช่วงที่กว้างพอ ท้ายแท่งมีจำนวนรวม ชี้เมาส์ดูได้ทุกช่วง -->
<script>
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar } from "vue-chartjs";
import ChartDataLabels from "chartjs-plugin-datalabels";
import { statusColor, statusLabelColor } from "@/utils/statusPalette";

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, ChartDataLabels);

const ROW_HEIGHT = 34;
const AXIS_SPACE = 40;
// ช่วงที่แคบกว่านี้ (สัดส่วนของแท่งยาวสุด) ไม่ใส่ตัวเลข
const MIN_LABEL_SHARE = 0.06;

export default {
  name: "StatusBars",
  components: { Bar },
  props: {
    statuses: { type: Array, required: true }, // [{ id, name }]
    // [{ label: ข้อความใต้แกน, title: ชื่อเต็มใน tooltip, counts: {statusid: n}, total }]
    rows: { type: Array, required: true },
  },
  computed: {
    maxTotal() {
      return Math.max(1, ...this.rows.map((r) => r.total));
    },
    // เฉพาะสถานะที่มีรถอย่างน้อย 1 คันในกราฟนี้ ไม่งั้น tooltip จะมีแต่ 0
    usedStatuses() {
      return this.statuses.filter((s) => this.rows.some((r) => Number(r.counts[s.id] || 0) > 0));
    },
    height() {
      return this.rows.length * ROW_HEIGHT + AXIS_SPACE;
    },
    chartData() {
      return {
        labels: this.rows.map((r) => r.label),
        datasets: this.usedStatuses.map((s) => ({
          label: s.name,
          statusId: s.id,
          data: this.rows.map((r) => Number(r.counts[s.id] || 0)),
          backgroundColor: statusColor(s.id),
          borderColor: "#ffffff",
          borderWidth: { top: 0, bottom: 0, left: 0, right: 2 },
          borderSkipped: false,
          barThickness: 22,
        })),
      };
    },
    chartOptions() {
      const rows = this.rows;
      const max = this.maxTotal;
      const lastIndex = this.usedStatuses.length - 1;
      return {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        // เว้นขวาไว้ให้ตัวเลขรวมท้ายแท่ง
        layout: { padding: { right: 36 } },
        scales: {
          x: {
            stacked: true,
            beginAtZero: true,
            ticks: { precision: 0, color: "#64748b" },
            grid: { color: "#e6ecf4" },
            border: { display: false },
          },
          y: {
            stacked: true,
            ticks: { color: "#0b2a5b", font: { size: 12 } },
            grid: { display: false },
          },
        },
        plugins: {
          legend: { display: false },
          title: { display: false },
          tooltip: {
            filter: (item) => item.parsed.x > 0,
            callbacks: {
              title: (items) => (items.length ? rows[items[0].dataIndex].title : ""),
              label: (ctx) => ` ${ctx.dataset.label} ${ctx.parsed.x} คัน`,
            },
          },
          datalabels: {
            labels: {
              // ตัวเลขในช่วงสี
              inside: {
                display: (ctx) => ctx.dataset.data[ctx.dataIndex] / max >= MIN_LABEL_SHARE,
                color: (ctx) => statusLabelColor(ctx.dataset.statusId),
                font: { weight: "600", size: 11 },
                formatter: (v) => v,
              },
              // จำนวนรวมท้ายแท่ง วางไว้กับชุดสุดท้ายชุดเดียว
              total: {
                display: (ctx) => ctx.datasetIndex === lastIndex,
                anchor: "end",
                align: "end",
                offset: 4,
                color: "#0b2a5b",
                font: { weight: "600", size: 12 },
                formatter: (v, ctx) => `${rows[ctx.dataIndex].total} คัน`,
              },
            },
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
  <div>
    <div v-if="rows.length" :style="{ height: height + 'px' }" class="w-full">
      <Bar :data="chartData" :options="chartOptions" />
    </div>
    <p v-else class="text-sm text-slate-500 text-center py-8">ไม่มีรถในปีนี้</p>

    <ul v-if="usedStatuses.length" class="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-600">
      <li v-for="s in usedStatuses" :key="s.id" class="inline-flex items-center gap-1.5">
        <span class="w-3 h-3 rounded-sm" :style="{ backgroundColor: statusColor(s.id) }"></span>
        {{ s.name }}
      </li>
    </ul>
  </div>
</template>
