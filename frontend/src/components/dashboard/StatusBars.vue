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

// ฟอนต์ที่มีตัวไทยในตัว (iPhone/Mac: Thonburi, Windows: Leelawadee UI/Tahoma, Android: Noto Sans Thai)
// ถ้าใช้ค่าเริ่มต้นของ Chart.js (Helvetica/Arial ไม่มีตัวไทย) เบราว์เซอร์ต้องยืมฟอนต์ไทยมาแทน
// แล้ว Safari บน iPhone วัดความกว้างตัวไทยบน canvas แคบกว่าจริง ชื่อสายงานจึงล้นจมใต้แท่ง
const THAI_FONT = "Thonburi, 'Leelawadee UI', Tahoma, 'Noto Sans Thai', sans-serif";

const ROW_HEIGHT = 34;
const AXIS_SPACE = 40;
// ช่วงที่แคบกว่านี้ (สัดส่วนของแท่งยาวสุด) ไม่ใส่ตัวเลข
const MIN_LABEL_SHARE = 0.06;

// ตัวเลขรวมท้ายแท่ง ("145 คัน") วาดนอกแท่ง จึงต้องเว้นที่ทางขวาให้พอ ไม่งั้นโดนตัด (เดิมเว้นตายตัว 36px ไม่พอ)
// วัดความกว้างจริงด้วยฟอนต์ชุดเดียวกับที่วาด / ถ้าฟอนต์ไทยยังโหลดไม่เสร็จจะวัดได้แคบไปนิด จึงเผื่อไว้
const TOTAL_FONT = { weight: "600", size: 12 };
const TOTAL_OFFSET = 4; // ระยะจากปลายแท่งถึงตัวเลข (ค่า offset ของ datalabels ด้านล่าง)
const TOTAL_SPARE = 10;
let measureCtx = null;
function textWidth(text) {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  measureCtx.font = `${TOTAL_FONT.weight} ${TOTAL_FONT.size}px ${THAI_FONT}`;
  return measureCtx.measureText(text).width;
}
const totalLabel = (n) => `${n} คัน`;

export default {
  name: "StatusBars",
  components: { Bar },
  props: {
    statuses: { type: Array, required: true }, // [{ id, name }]
    // [{ label: ข้อความใต้แกน, title: ชื่อเต็มใน tooltip, counts: {statusid: n}, total }]
    rows: { type: Array, required: true },
  },
  computed: {
    totalLabelSpace() {
      const widest = Math.max(0, ...this.rows.map((r) => textWidth(totalLabel(r.total))));
      return Math.ceil(widest) + TOTAL_OFFSET + TOTAL_SPARE;
    },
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
        // เว้นขวาไว้ให้ตัวเลขรวมท้ายแท่ง กว้างเท่าข้อความที่ยาวที่สุดในกราฟนี้
        layout: { padding: { right: this.totalLabelSpace } },
        font: { family: THAI_FONT },
        scales: {
          x: {
            stacked: true,
            beginAtZero: true,
            ticks: { precision: 0, color: "#64748b", font: { family: THAI_FONT } },
            grid: { color: "#e6ecf4" },
            border: { display: false },
          },
          y: {
            stacked: true,
            // crossAlign "far" = ชื่อชิดซ้าย เริ่มวาดจากขอบซ้ายของพื้นที่แกน
            // ถึงเบราว์เซอร์จะวัดความกว้างเพี้ยน ตัวหนังสือก็ไม่ล้นเข้าไปใต้แท่ง (ชิดขวาเดิมพึ่งค่าที่วัดได้)
            ticks: { color: "#0b2a5b", font: { size: 12, family: THAI_FONT }, crossAlign: "far" },
            grid: { display: false },
          },
        },
        plugins: {
          legend: { display: false },
          title: { display: false },
          tooltip: {
            filter: (item) => item.parsed.x > 0,
            titleFont: { family: THAI_FONT },
            bodyFont: { family: THAI_FONT },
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
                font: { weight: "600", size: 11, family: THAI_FONT },
                formatter: (v) => v,
              },
              // จำนวนรวมท้ายแท่ง วางไว้กับชุดสุดท้ายชุดเดียว
              total: {
                display: (ctx) => ctx.datasetIndex === lastIndex,
                anchor: "end",
                align: "end",
                offset: TOTAL_OFFSET,
                color: "#0b2a5b",
                font: { ...TOTAL_FONT, family: THAI_FONT },
                formatter: (v, ctx) => totalLabel(rows[ctx.dataIndex].total),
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
    <p v-else class="text-sm text-slate-500 text-center py-8">ไม่มียานพาหนะในปีนี้</p>

    <ul v-if="usedStatuses.length" class="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-600">
      <li v-for="s in usedStatuses" :key="s.id" class="inline-flex items-center gap-1.5">
        <span class="w-3 h-3 rounded-sm" :style="{ backgroundColor: statusColor(s.id) }"></span>
        {{ s.name }}
      </li>
    </ul>
  </div>
</template>
