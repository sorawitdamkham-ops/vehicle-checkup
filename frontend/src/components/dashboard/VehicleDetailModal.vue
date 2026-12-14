<!-- หน้าต่างรายละเอียดรถจากแดชบอร์ด 9.2 ดูอย่างเดียว ไม่มีทางแก้ข้อมูล
     ผัง: ทะเบียน -> แถบสรุป (สถานะ + ผลการตรวจ) -> การ์ดข้อมูลรถ -> การ์ดการตรวจสภาพ
          (รวมผู้ลงนาม/ผู้อนุมัติเป็นขั้นตอน ✔ ทำแล้ว / ○ ยังรอ) -> ปุ่ม PDF กึ่งกลาง
     ข้อมูลรถมาจากแถวในตาราง (โหลดมากับแดชบอร์ดแล้ว)
     ผู้ลงนาม/ผู้อนุมัติโหลดเพิ่มเฉพาะเมื่อมีผลตรวจ
     ปุ่ม PDF ใช้ตัวสร้างรายงานเดิม แสดงเมื่อมีผลตรวจแล้วเท่านั้น
     ปุ่ม "ประวัติการตรวจทุกปี" เปิด VehicleHistoryModal ซ้อนบนหน้าต่างนี้ (ทุกคนเห็น รวมคนที่ไม่ได้เข้าสู่ระบบ) -->
<script>
import api from "@/services/api";
import VehicleHistoryModal from "@/components/VehicleHistoryModal.vue";
import { generatePdf } from "@/utils/pdfGenerator";
import { statusColor, RESULT_COLORS } from "@/utils/statusPalette";
import { roleLabel, rowStatus, displayRows } from "@/utils/signerRoles";
import { ageText, plateText, scoreText, thaiDate } from "@/utils/dashboardFormat";

// สถานะที่มีการส่งผลแล้ว (บันทึกผลขึ้นไป) จึงมีผู้ลงนามให้ดู
const HAS_RESULT = new Set([3, 4, 5, 6, 7]);

export default {
  name: "VehicleDetailModal",
  components: { VehicleHistoryModal },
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
      showHistory: false,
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
    // มีผลส่งแล้ว (บันทึกผลขึ้นไป) จึงมีขั้นตอนผู้ลงนามให้แสดง
    hasResult() {
      return Boolean(this.v.inspection_id) && HAS_RESULT.has(this.v.statusid);
    },
    // ผู้ลงนาม/ผู้อนุมัติเป็นขั้นตอนเรียงกัน ผู้อนุมัติใส่ลำดับ จะได้รู้ว่าขาดคนที่เท่าไร
    steps() {
      let approver = 0;
      return this.signerRows.map((s) => {
        const isApprover = s.role === "approve" || s.placeholder;
        if (isApprover) approver += 1;
        return {
          label: isApprover ? `ผู้อนุมัติคนที่ ${approver}` : roleLabel(s),
          name: s.placeholder ? "—" : s.name || s.usercode,
          done: !!s.signed,
          status: rowStatus(s) + (s.signed && s.approve_date ? ` ${thaiDate(s.approve_date)}` : ""),
        };
      });
    },
    // ข้อความในแถบสรุปเมื่อยังไม่มีคะแนน
    scoreHint() {
      if (this.v.score !== null && this.v.score !== undefined) return "";
      if (this.v.statusid === 0) return "ยังไม่มีแผนการตรวจในปีนี้";
      return "คะแนนแสดงเมื่ออนุมัติครบแล้ว";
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
      // หน้าต่างประวัติซ้อนอยู่ Esc ปิดแค่หน้าต่างประวัติ (หน้าต่างนั้นปิดตัวเอง)
      if (e.key === "Escape" && !this.showHistory) this.$emit("close");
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
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px): กล่องลอยกลางจอ เว้นขอบรอบด้าน 16px สูงไม่เกิน 85% ของจอที่มองเห็นจริง
       (dvh ไม่นับแถบเครื่องมือ Safari) หัวกับปุ่ม PDF อยู่กับที่ เนื้อหาตรงกลางเลื่อนในหน้าต่างเอง
       ตัวอักษร 13px ป้าย 12px / จอ PC เหมือนเดิม (หน้าต่างกลางจอ เลื่อนทั้งฉาก) -->
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/50 p-4 overflow-y-auto text-[13px] lg:text-base"
    @mousedown.self="$emit('close')">
    <div role="dialog" aria-modal="true" aria-labelledby="vehicle-detail-title"
      class="w-full max-w-2xl bg-white rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[85dvh] lg:max-h-none lg:my-8">
      <div class="h-1 bg-gold shrink-0"></div>

      <div class="shrink-0 px-4 pt-3 pb-2.5 lg:px-6 lg:pt-6 lg:pb-0 border-b lg:border-0 border-line">
        <div class="flex items-start justify-between gap-3 lg:gap-4 text-left">
          <div class="min-w-0">
            <h2 id="vehicle-detail-title" class="text-base lg:text-xl font-semibold text-navy">{{ plateText(v) }}</h2>
            <p class="text-xs lg:text-sm text-slate-500">เลข กฟผ. {{ v.asset_no || "-" }}</p>
          </div>
          <button ref="closeBtn" type="button" @click="$emit('close')"
            class="shrink-0 px-2.5 py-1 lg:px-3 lg:py-1.5 text-xs lg:text-base rounded-lg border border-line text-navy hover:bg-mist focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
            &#x2715; ปิด
          </button>
        </div>
      </div>

      <div class="flex-1 min-h-0 overflow-y-auto px-4 py-3 lg:px-6 lg:py-5 space-y-3 lg:space-y-5">
        <!-- แถบสรุป: สิ่งที่คนเปิดหน้าต่างนี้อยากรู้ก่อน -->
        <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg bg-mist border border-line px-3 py-2 lg:px-4 lg:py-3 text-left">
          <p class="flex items-center gap-2 font-medium text-navy">
            <span class="w-3 h-3 rounded-full shrink-0" :style="{ backgroundColor: statusColor(v.status_group ?? v.statusid) }"></span>
            {{ statusName }}
          </p>
          <p v-if="!scoreHint" class="font-semibold"
            :style="v.is_unfit === null ? {} : { color: v.is_unfit ? resultColors.fail : resultColors.pass }">
            {{ scoreText(v) }}
          </p>
          <p v-else class="text-xs lg:text-sm text-slate-500">{{ scoreHint }}</p>
        </div>

        <!-- ข้อมูลรถ -->
        <section class="border border-line rounded-lg overflow-hidden text-left">
          <h3 class="bg-mist border-b border-line px-3 py-1.5 lg:px-4 lg:py-2 text-[13px] lg:text-sm font-semibold text-navy">ข้อมูลยานพาหนะ</h3>
          <!-- คอลัมน์เดียว ลาเบลกว้างเท่ากันทุกแถว ข้อมูลจึงเริ่มที่แนวเดียวกัน -->
          <div class="grid grid-cols-[6.5rem_1fr] lg:grid-cols-[8.5rem_1fr] gap-x-3 gap-y-1 lg:gap-y-2 px-3 py-2.5 lg:px-4 lg:py-3 lg:text-sm">
            <span class="dlabel text-slate-500">ยี่ห้อ / รุ่น</span>
            <span class="text-navy">{{ [v.brand, v.model].filter(Boolean).join(" ") || "-" }}</span>
            <span class="dlabel text-slate-500">สี</span>
            <span class="text-navy">{{ v.color || "-" }}</span>
            <span class="dlabel text-slate-500">หน่วยงานเจ้าของ</span>
            <span class="text-navy">{{ unitText }}</span>
            <span class="dlabel text-slate-500">อายุการใช้งาน</span>
            <span class="text-navy">
              {{ ageText(v.age) }}
              <span v-if="v.first_use_date" class="text-slate-500">(เริ่มใช้ {{ thaiDate(v.first_use_date) }})</span>
            </span>
            <span class="dlabel text-slate-500">สถานะการใช้งาน</span>
            <span class="text-navy">{{ v.vehicle_status_label }}</span>
          </div>
        </section>

        <!-- การตรวจสภาพของปีที่เลือก + ขั้นตอนลงนาม/อนุมัติ -->
        <section class="border border-line rounded-lg overflow-hidden text-left">
          <h3 class="bg-mist border-b border-line px-3 py-1.5 lg:px-4 lg:py-2 text-[13px] lg:text-sm font-semibold text-navy">การตรวจสภาพปี {{ year }}</h3>
          <div class="px-3 py-2.5 lg:px-4 lg:py-3 lg:text-sm space-y-2">
            <div class="grid grid-cols-[6.5rem_1fr] lg:grid-cols-[8.5rem_1fr] gap-x-3">
              <span class="dlabel text-slate-500">วันที่ตรวจ</span>
              <span class="text-navy">{{ v.inspection_date ? thaiDate(v.inspection_date) : "-" }}</span>
            </div>

            <p v-if="signError" class="text-red-700">{{ signError }}</p>
            <p v-else-if="!hasResult" class="text-slate-500">ยังไม่ได้ส่งผลการตรวจ จึงยังไม่มีผู้ลงนาม</p>
            <p v-else-if="!signInfo" class="text-slate-500">กำลังโหลดผู้ลงนาม...</p>
            <p v-else-if="!steps.length" class="text-slate-500">ยังไม่ได้ระบุผู้ลงนาม</p>
            <!-- ตารางมีเส้น 3 คอลัมน์ ชื่อและสถานะจัดกึ่งกลาง อ่านทีละแถวได้ง่าย -->
            <template v-else>
            <!-- มือถือ: ทีละคน บรรทัดบน = ✔/○ บทบาท + สถานะชิดขวา บรรทัดล่าง = ชื่อ -->
            <ul class="lg:hidden border border-line rounded-lg divide-y divide-line">
              <li v-for="(st, i) in steps" :key="'m' + i" class="px-3 py-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs text-slate-600">
                    <span class="inline-block w-4 font-semibold" :class="st.done ? 'text-green-700' : 'text-slate-400'"
                      :aria-label="st.done ? 'ทำแล้ว' : 'ยังรอ'">{{ st.done ? "✔" : "○" }}</span>{{ st.label }}
                  </span>
                  <span class="shrink-0 text-xs whitespace-nowrap" :class="st.done ? 'text-green-700' : 'text-slate-500'">
                    {{ st.status }}
                  </span>
                </div>
                <p class="pl-4 text-navy">{{ st.name }}</p>
              </li>
            </ul>
            <table class="hidden lg:table w-full border border-line text-sm">
              <thead class="bg-mist text-navy">
                <tr>
                  <th class="border border-line px-3 py-1.5 text-left font-medium">บทบาท</th>
                  <th class="border border-line px-3 py-1.5 text-center font-medium">ชื่อ</th>
                  <th class="border border-line px-3 py-1.5 text-center font-medium">สถานะ</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(st, i) in steps" :key="i">
                  <td class="border border-line px-3 py-2 text-left text-slate-600">
                    <span class="inline-block w-4 font-semibold" :class="st.done ? 'text-green-700' : 'text-slate-400'"
                      :aria-label="st.done ? 'ทำแล้ว' : 'ยังรอ'">{{ st.done ? "✔" : "○" }}</span>
                    {{ st.label }}
                  </td>
                  <td class="border border-line px-3 py-2 text-center text-navy">{{ st.name }}</td>
                  <td class="border border-line px-3 py-2 text-center text-xs whitespace-nowrap"
                    :class="st.done ? 'text-green-700' : 'text-slate-500'">{{ st.status }}</td>
                </tr>
              </tbody>
            </table>
            </template>
          </div>
        </section>
      </div>

      <!-- ปุ่มของหน้าต่าง วางกึ่งกลาง (มือถือเต็มแถวซ้อนกัน อยู่ล่างหน้าต่างตลอด / PC วางคู่กัน)
           PDF ของปีที่เลือก = ปุ่มหลักสีกรมท่า / ประวัติทุกปี = ปุ่มรองขาวขอบกรมท่า -->
      <div class="shrink-0 border-t lg:border-0 border-line px-4 py-3 lg:px-6 lg:pt-1 lg:pb-6">
        <div class="flex flex-col items-center gap-2">
          <span v-if="!canPdf" class="text-xs lg:text-sm text-slate-500">ยังไม่มีผลตรวจในปีนี้ จึงยังไม่มีรายงาน PDF</span>
          <div class="w-full flex flex-col lg:flex-row lg:justify-center gap-2">
            <button v-if="canPdf" type="button" :disabled="pdfBusy" @click="openPdf"
              class="w-full lg:w-auto min-h-[36px] bg-navy hover:bg-navy-deep disabled:opacity-50 text-white rounded-lg px-6 py-2 text-[13px] lg:text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
              {{ pdfBusy ? "กำลังสร้าง PDF..." : "ดูรายงาน PDF" }}
            </button>
            <button type="button" @click="showHistory = true"
              class="w-full lg:w-auto min-h-[36px] bg-white border border-navy text-navy hover:bg-mist rounded-lg px-6 py-2 text-[13px] lg:text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
              ประวัติการตรวจทุกปี
            </button>
          </div>
          <p v-if="pdfError" class="text-xs lg:text-sm text-orange-700 text-center">{{ pdfError }}</p>
        </div>
      </div>
    </div>

    <VehicleHistoryModal v-if="showHistory" :vehicle-id="v.vehicle_id" @close="showHistory = false" />
  </div>
</template>

<style scoped>
/* มือถือ/แท็บเล็ต: ป้ายในหน้าต่างเล็กลง (12px) และลงท้ายด้วย " :" แบบเดียวกับการ์ดหน้าอื่น / PC เหมือนเดิม */
@media (max-width: 1023px) {
  .dlabel {
    font-size: 12px;
  }
  .dlabel::after {
    content: " :";
  }
}
</style>
