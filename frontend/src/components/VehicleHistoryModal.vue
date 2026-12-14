<!-- หน้าต่าง "ประวัติการตรวจ" ของยานพาหนะ 1 คัน ทุกปี (2026-12-14) ดูอย่างเดียว
     เปิดจาก 2 ที่: หน้าต่างรายละเอียดรถในแดชบอร์ด (ทุกคน รวมคนที่ไม่ได้เข้าสู่ระบบ)
                  และหน้ารายละเอียดในหน้าจัดการยานพาหนะ (superadmin)
     เห็นได้ทุกฝ่าย ตามกฎ "ดูได้ทุกฝ่าย ทำได้แค่ฝ่ายตัวเอง"
     ปีละแถว ปีล่าสุดขึ้นก่อน รูปถ่ายดูจาก PDF ของแต่ละปี (ตกลงกับผู้ใช้ แนวทาง ก.)
     แสดงเฉพาะงานที่อนุมัติครบและปิดงานแล้ว (ผู้ใช้ตัดสิน 2026-12-14) ทุกแถวจึงมีคะแนน ผล และ PDF ครบ
     ไม่มีคอลัมน์สถานะ เพราะเป็นเสร็จสิ้นทุกแถว
     กติกาข้อมูลอยู่ที่ backend/services/vehicleHistory.js

     ซ้อนบนหน้าต่างอื่นได้ จึงใช้ z-[60] สูงกว่าหน้าต่างทั่วไป (z-50)
     มือถือ/แท็บเล็ต (ต่ำกว่า 1024px): การ์ดปีละใบ / จอ PC: ตาราง -->
<script>
import api from "@/services/api";
import OrgUnitCell from "@/components/OrgUnitCell.vue";
import { generatePdf } from "@/utils/pdfGenerator";
import { RESULT_COLORS } from "@/utils/statusPalette";
import { plateText, scoreText, thaiDate } from "@/utils/dashboardFormat";

const KM = new Intl.NumberFormat("th-TH");

export default {
  name: "VehicleHistoryModal",
  components: { OrgUnitCell },
  props: {
    vehicleId: { type: [Number, String], required: true },
  },
  emits: ["close"],
  data() {
    return {
      loading: true,
      error: "",
      vehicle: null,
      rows: [],
      pdfBusyId: null, // รอบตรวจที่กำลังสร้าง PDF ระหว่างนี้ปุ่ม PDF ทุกแถวกดไม่ได้
      pdfError: "",
    };
  },
  computed: {
    // ต่อข้อความใน script เพราะ template ตัดช่องว่างหน้า <template v-if> ทิ้ง คำจะติดกัน
    title() {
      return this.vehicle ? `ประวัติการตรวจ ${plateText(this.vehicle)}` : "ประวัติการตรวจ";
    },
    subtitle() {
      if (!this.vehicle) return "";
      const model = [this.vehicle.brand, this.vehicle.model].filter(Boolean).join(" ");
      return [`เลข กฟผ. ${this.vehicle.asset_no || "-"}`, model].filter(Boolean).join(" · ");
    },
  },
  created() {
    this.load();
  },
  mounted() {
    window.addEventListener("keydown", this.onKey);
    this.$refs.closeBtn?.focus();
  },
  beforeUnmount() {
    window.removeEventListener("keydown", this.onKey);
  },
  methods: {
    plateText,
    scoreText,
    thaiDate,
    onKey(e) {
      if (e.key === "Escape") this.$emit("close");
    },
    mileText(mile) {
      return mile === null || mile === undefined ? "-" : `${KM.format(mile)} กม.`;
    },
    resultStyle(row) {
      if (row.is_unfit === null) return {};
      return { color: row.is_unfit ? RESULT_COLORS.fail : RESULT_COLORS.pass };
    },
    async load() {
      this.loading = true;
      this.error = "";
      try {
        const res = await api.get(`/dashboard/vehicle/${this.vehicleId}/history`);
        this.vehicle = res.data.vehicle;
        this.rows = res.data.rows || [];
      } catch (e) {
        this.error = e.response?.data?.message || "โหลดประวัติการตรวจไม่สำเร็จ";
      } finally {
        this.loading = false;
      }
    },
    async openPdf(row) {
      if (this.pdfBusyId) return;
      this.pdfBusyId = row.inspection_id;
      this.pdfError = "";
      try {
        const { previewed } = await generatePdf(row.inspection_id);
        if (!previewed) {
          this.pdfError = "เบราว์เซอร์บล็อกการเปิดแท็บใหม่ จึงบันทึกไฟล์ลงเครื่องให้แทน ถ้าต้องการดูพรีวิว ให้อนุญาตป๊อปอัปของเว็บนี้";
        }
      } catch (e) {
        this.pdfError = e.message || "สร้าง PDF ไม่สำเร็จ";
      } finally {
        this.pdfBusyId = null;
      }
    },
  },
};
</script>

<template>
  <div class="fixed inset-0 z-[60] flex items-center justify-center bg-navy-deep/50 p-4 overflow-y-auto text-[13px] lg:text-base"
    @mousedown.self="$emit('close')">
    <div role="dialog" aria-modal="true" aria-labelledby="vehicle-history-title"
      class="w-full max-w-4xl bg-white rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[85dvh] lg:max-h-none lg:my-8">
      <div class="h-1 bg-gold shrink-0"></div>

      <div class="shrink-0 px-4 pt-3 pb-2.5 lg:px-6 lg:pt-6 lg:pb-3 border-b lg:border-0 border-line">
        <div class="flex items-start justify-between gap-3 lg:gap-4 text-left">
          <div class="min-w-0">
            <h2 id="vehicle-history-title" class="text-base lg:text-xl font-semibold text-navy">
              {{ title }}
            </h2>
            <p v-if="subtitle" class="text-xs lg:text-sm text-slate-500">{{ subtitle }}</p>
          </div>
          <button ref="closeBtn" type="button" @click="$emit('close')"
            class="shrink-0 px-2.5 py-1 lg:px-3 lg:py-1.5 text-xs lg:text-base rounded-lg border border-line text-navy hover:bg-mist focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
            &#x2715; ปิด
          </button>
        </div>
      </div>

      <div class="flex-1 min-h-0 overflow-y-auto px-4 py-3 lg:px-6 lg:pt-0 lg:pb-6 text-left">
        <p v-if="loading" class="py-6 text-center text-slate-500">กำลังโหลดข้อมูล...</p>
        <p v-else-if="error" class="py-6 text-center text-red-700">{{ error }}</p>
        <p v-else-if="!rows.length" class="py-6 text-center text-slate-500">ยังไม่มีผลการตรวจที่อนุมัติครบและปิดงาน</p>

        <template v-else>
          <p v-if="pdfError" class="mb-3 text-xs lg:text-sm text-orange-700">{{ pdfError }}</p>

          <!-- มือถือ/แท็บเล็ต: การ์ดปีละใบ หัว = ปี + ผลการตรวจ / เนื้อหา = ป้าย : ค่า / ปุ่ม PDF เต็มความกว้าง -->
          <ul class="lg:hidden space-y-3">
            <li v-for="row in rows" :key="row.year" class="border border-line rounded-lg overflow-hidden">
              <div class="flex items-center justify-between gap-2 bg-mist border-b border-line px-3 py-2">
                <span class="font-semibold text-navy">ปี {{ row.year }}</span>
                <span class="font-semibold text-navy whitespace-nowrap" :style="resultStyle(row)">{{ scoreText(row) }}</span>
              </div>
              <div class="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1 px-3 py-2.5">
                <span class="text-xs text-slate-500">หน่วยงานเจ้าของ :</span>
                <OrgUnitCell class="text-navy" :owner="row.owner" inline />
                <span class="text-xs text-slate-500">วันที่ตรวจ :</span>
                <span class="text-navy">{{ thaiDate(row.inspection_date) }}</span>
                <span class="text-xs text-slate-500">เลขไมล์ :</span>
                <span class="text-navy">{{ mileText(row.mile) }}</span>
              </div>
              <div class="px-3 pb-3">
                <button type="button" :disabled="!!pdfBusyId" @click="openPdf(row)"
                  class="w-full min-h-[36px] bg-navy hover:bg-navy-deep disabled:opacity-50 text-white rounded-lg px-4 py-1.5 text-[13px] font-medium">
                  {{ pdfBusyId === row.inspection_id ? "กำลังสร้าง PDF..." : "ดูรายงาน PDF" }}
                </button>
              </div>
            </li>
          </ul>

          <!-- จอ PC: ตาราง -->
          <table class="hidden lg:table w-full border border-line text-sm">
            <thead class="bg-blue-200 text-navy">
              <tr>
                <th class="px-3 py-2 text-center">ปี</th>
                <th class="px-3 py-2 text-center">หน่วยงานเจ้าของ</th>
                <th class="px-3 py-2 text-center">วันที่ตรวจ</th>
                <th class="px-3 py-2 text-center">เลขไมล์</th>
                <th class="px-3 py-2 text-center">ผลการตรวจ</th>
                <th class="px-3 py-2 text-center">รายงาน</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.year" class="border-t border-line">
                <td class="px-3 py-2 text-center font-semibold text-navy">{{ row.year }}</td>
                <td class="px-3 py-2 text-center"><OrgUnitCell :owner="row.owner" /></td>
                <td class="px-3 py-2 text-center whitespace-nowrap">{{ thaiDate(row.inspection_date) }}</td>
                <td class="px-3 py-2 text-center whitespace-nowrap">{{ mileText(row.mile) }}</td>
                <td class="px-3 py-2 text-center font-semibold whitespace-nowrap" :style="resultStyle(row)">{{ scoreText(row) }}</td>
                <td class="px-3 py-2 text-center">
                  <button type="button" :disabled="!!pdfBusyId" @click="openPdf(row)"
                    class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap">
                    {{ pdfBusyId === row.inspection_id ? "กำลังสร้าง..." : "PDF" }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>

          <p class="mt-3 text-xs text-slate-500">รูปถ่ายดูได้ในรายงาน PDF ของแต่ละปี</p>
        </template>

        <!-- บอกทุกครั้ง รวมตอนที่ยังไม่มีผล จะได้รู้ว่างานที่ยังไม่ปิดไม่ได้หายไป -->
        <p v-if="!loading && !error" class="mt-1 text-xs text-slate-500" :class="{ 'text-center': !rows.length }">
          แสดงเฉพาะผลการตรวจที่อนุมัติครบและปิดงานแล้ว
        </p>
      </div>
    </div>
  </div>
</template>
