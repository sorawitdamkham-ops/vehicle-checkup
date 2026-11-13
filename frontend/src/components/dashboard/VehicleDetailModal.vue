<!-- หน้าต่างรายละเอียดรถจากแดชบอร์ด 9.2 ดูอย่างเดียว ไม่มีทางแก้ข้อมูล
     ข้อมูลรถมาจากแถวในตาราง (โหลดมากับแดชบอร์ดแล้ว)
     ผู้ลงนาม/ผู้อนุมัติโหลดเพิ่มเฉพาะเมื่อมีผลตรวจ
     ปุ่ม PDF ใช้ตัวสร้างรายงานเดิม แสดงเมื่อมีผลตรวจแล้วเท่านั้น -->
<script>
import api from "@/services/api";
import { generatePdf } from "@/utils/pdfGenerator";
import { statusColor, RESULT_COLORS } from "@/utils/statusPalette";
import { roleLabel, rowStatus, displayRows } from "@/utils/signerRoles";
import { ageText, plateText, scoreText, thaiDate } from "@/utils/dashboardFormat";

// สถานะที่มีการส่งผลแล้ว (บันทึกผลขึ้นไป) จึงมีผู้ลงนามให้ดู
const HAS_RESULT = new Set([3, 4, 5, 6, 7]);

export default {
  name: "VehicleDetailModal",
  props: {
    vehicle: { type: Object, required: true }, // แถวจาก /dashboard/org
    org: { type: Object, required: true },
    year: { type: [String, Number], required: true },
    statusName: { type: String, required: true },
  },
  emits: ["close"],
  data() {
    return {
      signInfo: null,
      signError: "",
      pdfBusy: false,
      pdfError: "",
      resultColors: RESULT_COLORS,
    };
  },
  computed: {
    v() {
      return this.vehicle;
    },
    unitText() {
      const orgName = this.org.abbr || this.org.name;
      if (!this.v.unit) return `${orgName} (สังกัดโดยตรง)`;
      return `${orgName} · ${this.v.unit.abbr || this.v.unit.name}`;
    },
    signerRows() {
      return displayRows(this.signInfo);
    },
    canPdf() {
      return Boolean(this.v.inspection_id);
    },
  },
  created() {
    if (this.v.inspection_id && HAS_RESULT.has(this.v.statusid)) this.loadSigners();
  },
  mounted() {
    window.addEventListener("keydown", this.onKey);
    this.$refs.closeBtn?.focus();
  },
  beforeUnmount() {
    window.removeEventListener("keydown", this.onKey);
  },
  methods: {
    statusColor,
    ageText,
    plateText,
    scoreText,
    thaiDate,
    roleLabel,
    rowStatus,
    onKey(e) {
      if (e.key === "Escape") this.$emit("close");
    },
    async loadSigners() {
      try {
        const res = await api.get(`/vehicle-inspection/${this.v.inspection_id}/signers`);
        this.signInfo = res.data;
      } catch (e) {
        this.signError = e.response?.data?.message || "โหลดข้อมูลผู้ลงนามไม่สำเร็จ";
      }
    },
    async openPdf() {
      this.pdfBusy = true;
      this.pdfError = "";
      try {
        const { previewed } = await generatePdf(this.v.inspection_id);
        if (!previewed) {
          this.pdfError = "เบราว์เซอร์บล็อกการเปิดแท็บใหม่ จึงบันทึกไฟล์ลงเครื่องให้แทน ถ้าต้องการดูพรีวิว ให้อนุญาตป๊อปอัปของเว็บนี้";
        }
      } catch (e) {
        this.pdfError = e.message || "สร้าง PDF ไม่สำเร็จ";
      } finally {
        this.pdfBusy = false;
      }
    },
  },
};
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-navy-deep/50 p-4 overflow-y-auto"
    @mousedown.self="$emit('close')">
    <div role="dialog" aria-modal="true" aria-labelledby="vehicle-detail-title"
      class="w-full max-w-2xl bg-white rounded-xl shadow-xl overflow-hidden my-8">
      <div class="h-1 bg-gold"></div>

      <div class="p-5 sm:p-6 space-y-5">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 id="vehicle-detail-title" class="text-xl font-semibold text-navy">{{ plateText(v) }}</h2>
            <p class="text-sm text-slate-500">เลข กฟผ. {{ v.asset_no || "-" }}</p>
          </div>
          <button ref="closeBtn" type="button" @click="$emit('close')"
            class="shrink-0 px-3 py-1.5 rounded-lg border border-line text-navy hover:bg-mist focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
            ปิด
          </button>
        </div>

        <!-- ข้อมูลรถ -->
        <section>
          <h3 class="text-sm font-semibold text-navy mb-2">ข้อมูลรถ</h3>
          <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <div><dt class="text-slate-500">ยี่ห้อ / รุ่น</dt><dd>{{ [v.brand, v.model].filter(Boolean).join(" ") || "-" }}</dd></div>
            <div><dt class="text-slate-500">หน่วยงาน</dt><dd>{{ unitText }}</dd></div>
            <div><dt class="text-slate-500">อายุการใช้งาน</dt><dd>{{ ageText(v.age) }}<span v-if="v.first_use_date" class="text-slate-500"> (เริ่มใช้ {{ thaiDate(v.first_use_date) }})</span></dd></div>
            <div><dt class="text-slate-500">สถานะการใช้งาน</dt><dd>{{ v.vehicle_status_label }}</dd></div>
          </dl>
        </section>

        <!-- ผลตรวจของปีที่เลือก -->
        <section>
          <h3 class="text-sm font-semibold text-navy mb-2">การตรวจสภาพปี {{ year }}</h3>
          <dl class="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2 text-sm">
            <div>
              <dt class="text-slate-500">สถานะ</dt>
              <dd class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: statusColor(v.statusid) }"></span>
                {{ statusName }}
              </dd>
            </div>
            <div><dt class="text-slate-500">วันที่ตรวจ</dt><dd>{{ v.inspection_date ? thaiDate(v.inspection_date) : "-" }}</dd></div>
            <div>
              <dt class="text-slate-500">ผลการตรวจ</dt>
              <dd :style="v.is_unfit === null ? {} : { color: v.is_unfit ? resultColors.fail : resultColors.pass }"
                class="font-medium">{{ scoreText(v) }}</dd>
            </div>
          </dl>
          <p v-if="v.statusid !== 6 && v.statusid !== 0" class="mt-2 text-xs text-slate-500">
            คะแนนแสดงเมื่อการตรวจเสร็จสิ้น (อนุมัติครบ) แล้วเท่านั้น
          </p>
        </section>

        <!-- ผู้ลงนามและผู้อนุมัติ -->
        <section v-if="signInfo || signError">
          <h3 class="text-sm font-semibold text-navy mb-2">ผู้ลงนามและผู้อนุมัติ</h3>
          <p v-if="signError" class="text-sm text-red-700">{{ signError }}</p>
          <p v-else-if="!signerRows.length" class="text-sm text-slate-500">ยังไม่ได้ระบุผู้ลงนาม</p>
          <ul v-else class="divide-y divide-line border border-line rounded-lg text-sm">
            <li v-for="(s, i) in signerRows" :key="i" class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div>
                <span class="text-navy">{{ s.placeholder ? "—" : s.name || s.usercode }}</span>
                <span class="text-slate-500"> · {{ roleLabel(s) }}</span>
              </div>
              <span class="text-xs" :class="s.signed ? 'text-green-700' : 'text-slate-500'">
                {{ rowStatus(s) }}<template v-if="s.signed && s.approve_date"> {{ thaiDate(s.approve_date) }}</template>
              </span>
            </li>
          </ul>
        </section>

        <div class="flex flex-wrap items-center gap-3 pt-2 border-t border-line">
          <button v-if="canPdf" type="button" :disabled="pdfBusy" @click="openPdf"
            class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
            {{ pdfBusy ? "กำลังสร้าง PDF..." : "ดูรายงาน PDF" }}
          </button>
          <span v-else class="text-sm text-slate-500">ยังไม่มีผลตรวจในปีนี้ จึงยังไม่มีรายงาน PDF</span>
          <p v-if="pdfError" class="w-full text-sm text-orange-700">{{ pdfError }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
