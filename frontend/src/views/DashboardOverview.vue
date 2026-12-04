<!-- แดชบอร์ด 9.1 ทั้ง กฟผ. (หน้าหลัก path /admin แทน AdminPage เดิม)
     โครงเดียวกับ 9.2: กล่องหัว กราฟวงกลม กราฟแท่ง การ์ด กล่องผ่าน/ไม่ผ่าน ตาราง
     ต่างกันที่กราฟแท่งแยกตาม "สายงาน" และตารางเป็นรายหน่วยงาน (1 แถว = 1 หน่วยงานที่มีรถ)
     เข้า 9.2 ได้ 2 ทาง: ช่อง "ดูหน่วยงาน" บนสุด หรือปุ่ม "ดูแดชบอร์ด" ในตาราง
     กดการ์ดหรือกล่องผ่าน/ไม่ผ่าน = กรองตารางหน่วยงานให้เหลือหน่วยงานที่มีรถกลุ่มนั้น
     แล้วเพิ่มคอลัมน์จำนวนของกลุ่มนั้น เรียงจากมากไปน้อย
     ตัวเลขทั้งหมดคิดที่ backend (services/dashboardStats.js) -->
<script>
import api from "@/services/api";
import { getPlanYears } from "@/utils/yearOptions";
import { statusColor, RESULT_COLORS } from "@/utils/statusPalette";
import { snapshotNote } from "@/utils/dashboardFormat";
import StatusDoughnut from "@/components/dashboard/StatusDoughnut.vue";
import StatusBars from "@/components/dashboard/StatusBars.vue";
import StatusCards from "@/components/dashboard/StatusCards.vue";
import ResultSummary from "@/components/dashboard/ResultSummary.vue";
import TablePager from "@/components/dashboard/TablePager.vue";
import OrgPicker from "@/components/dashboard/OrgPicker.vue";

import { loadPageSize, savePageSize, rowsPerPage } from "@/utils/pageSizePref";

export default {
  name: "DashboardOverview",
  components: {
    StatusDoughnut,
    StatusBars,
    StatusCards,
    ResultSummary,
    TablePager,
    OrgPicker,
  },
  data() {
    return {
      years: [],
      data: null,
      loading: false,
      error: "",
      search: "",
      activeStatus: null, // เลขสถานะ 0-7 หรือ null = ทั้งหมด
      activeResult: null, // 'pass' | 'fail' | null
      page: 1,
      pageSize: loadPageSize(), // แถวต่อหน้าที่เลือก 0 = ทั้งหมด (จำไว้ในเครื่อง)
      resultColors: RESULT_COLORS,
    };
  },
  computed: {
    selectedYear: {
      get() {
        return String(this.$store.getters.selectedYear || "");
      },
      set(value) {
        const year = String(value || "");
        this.$store.commit("setSelectedYear", year);
        this.$router.replace({ query: { ...this.$route.query, year } });
      },
    },
    barRows() {
      if (!this.data) return [];
      return this.data.lines.map((l) => ({
        label: l.abbr || l.name,
        title: l.costctr ? `${l.abbr ? l.abbr + " " : ""}${l.name}` : "ไม่ระบุสายงาน (รหัสหน่วยงานไม่ใช่รูปแบบ 7 ตัว)",
        counts: l.counts,
        total: l.total,
      }));
    },
    // รายการช่อง "ดูหน่วยงาน" ใช้แถวของตารางหน่วยงานได้เลย (เป็นชุดเดียวกับ /dashboard/orgs)
    orgOptions() {
      return this.data ? this.data.orgs : [];
    },
    // ลำดับสถานะที่ใช้วาดแถบสัดส่วนในตาราง (ตามลำดับเลขสถานะ)
    statusOrder() {
      return this.data ? this.data.statuses : [];
    },
    filtering() {
      return this.activeStatus !== null || this.activeResult !== null;
    },
    filterLabel() {
      if (this.activeResult === "pass") return "ผ่านเกณฑ์";
      if (this.activeResult === "fail") return "ไม่ผ่านเกณฑ์";
      if (this.activeStatus !== null) {
        const s = this.statusOrder.find((x) => x.id === this.activeStatus);
        return s ? s.name : "";
      }
      return "";
    },
    filteredOrgs() {
      if (!this.data) return [];
      const q = this.search.trim().toLowerCase();
      let list = this.data.orgs;
      if (q) {
        list = list.filter((o) =>
          [o.abbr, o.name, o.orgid, o.line?.abbr].some((x) => String(x || "").toLowerCase().includes(q)));
      }
      if (!this.filtering) return list;
      // เหลือหน่วยงานที่มีรถกลุ่มนี้ เรียงจากมากไปน้อย (เท่ากันเรียงตามรหัสเดิม)
      return list
        .filter((o) => this.filterCount(o) > 0)
        .slice()
        .sort((a, b) => this.filterCount(b) - this.filterCount(a) || a.orgid.localeCompare(b.orgid));
    },
    // จำนวนแถวที่ตัดจริง ("ทั้งหมด" = ทุกแถวที่กรองแล้ว)
    perPage() {
      return rowsPerPage(this.pageSize, this.filteredOrgs.length);
    },
    pageCount() {
      return Math.max(1, Math.ceil(this.filteredOrgs.length / this.perPage));
    },
    pagedOrgs() {
      const start = (this.page - 1) * this.perPage;
      return this.filteredOrgs.slice(start, start + this.perPage);
    },
  },
  watch: {
    selectedYear(value, old) {
      if (!value || value === old) return;
      this.search = "";
      this.activeStatus = null;
      this.activeResult = null;
      this.page = 1;
      this.load();
    },
    search() {
      this.page = 1;
    },
    // เปลี่ยนจำนวนแถวต่อหน้า: จำไว้ และกลับไปหน้า 1 (หน้าเดิมอาจไม่มีแล้ว)
    pageSize(value) {
      savePageSize(value);
      this.page = 1;
    },
  },
  async created() {
    this.years = await getPlanYears();
    if (!this.selectedYear || !this.years.includes(this.selectedYear)) {
      const thisYear = String(new Date().getFullYear() + 543);
      // ตั้งปีแล้ว watch ของ selectedYear จะโหลดให้เอง
      this.selectedYear = this.years.includes(thisYear) ? thisYear : this.years[this.years.length - 1];
      return;
    }
    this.load();
  },
  methods: {
    statusColor,
    snapshotNote,

    async load() {
      if (!this.selectedYear) return;
      this.loading = true;
      this.error = "";
      try {
        const res = await api.get("/dashboard/overview", { params: { year: this.selectedYear } });
        this.data = res.data;
      } catch (e) {
        this.data = null;
        this.error = e.response?.data?.message || "โหลดข้อมูลแดชบอร์ดไม่สำเร็จ";
      } finally {
        this.loading = false;
      }
    },

    // กดการ์ดเดิมซ้ำ = เลิกกรอง
    pickStatus(id) {
      this.activeStatus = id !== null && id === this.activeStatus ? null : id;
      this.activeResult = null;
      this.page = 1;
    },

    pickResult(key) {
      this.activeResult = key;
      this.activeStatus = null;
      this.page = 1;
    },

    // จำนวนรถของกลุ่มที่กำลังกรองในหน่วยงานนี้
    filterCount(o) {
      if (this.activeResult) return o.result[this.activeResult] || 0;
      if (this.activeStatus !== null) return Number(o.counts[this.activeStatus] || 0);
      return 0;
    },

    goOrg(orgid) {
      this.$router.push({ name: "DashboardOrg", params: { orgid }, query: { year: this.selectedYear } });
    },

    seq(index) {
      return (this.page - 1) * this.perPage + index + 1;
    },

    // ส่วนของแถบสัดส่วนในแถว (เฉพาะสถานะที่มีรถ)
    segments(o) {
      return this.statusOrder
        .map((s) => ({ id: s.id, name: s.name, n: Number(o.counts[s.id] || 0) }))
        .filter((s) => s.n > 0);
    },
    segmentsTitle(o) {
      return this.segments(o).map((s) => `${s.name} ${s.n}`).join(" · ");
    },
  },
};
</script>

<template>
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อ 16px เท่าหน้าอื่น จอ PC คงขนาดเดิม -->
  <div class="min-h-screen bg-mist text-[13px] lg:text-base">
    <div class="container mx-auto p-4 space-y-4">
      <!-- กล่องหัว
           ห้ามใส่ overflow-hidden ที่กล่องนี้ รายการของช่อง "ดูหน่วยงาน" ต้องยื่นทับกล่องกราฟได้ -->
      <header class="relative z-20 mt-2 bg-white border border-line rounded-xl shadow-sm">
        <div class="h-1 bg-gold rounded-t-xl"></div>
        <div class="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end gap-4">
          <div class="min-w-0 flex-1 text-left">
            <p class="text-xs lg:text-sm text-slate-500">แดชบอร์ดการตรวจสภาพยานพาหนะ</p>
            <h1 class="text-base lg:text-2xl font-bold text-navy leading-snug">ทั้ง กฟผ.</h1>
            <p class="mt-1 text-xs lg:text-sm text-slate-500">การตรวจสภาพประจำปี {{ selectedYear }}</p>
            <!-- ปีที่ผ่านไปแล้ว: ตัวเลขคงที่ตามรายชื่อรถที่จดไว้ของปีนั้น -->
            <p v-if="data && snapshotNote(data.snapshot, data.year)" data-testid="snapshot-note"
              class="mt-1 inline-block text-xs lg:text-sm text-navy bg-mist border border-line rounded px-2 py-0.5">
              {{ snapshotNote(data.snapshot, data.year) }}
            </p>
          </div>

          <div class="flex flex-col sm:flex-row gap-2 lg:w-[34rem] shrink-0">
            <div class="flex items-center gap-2 shrink-0">
              <label for="dash-year" class="text-xs lg:text-sm text-navy font-medium">ปี</label>
              <select id="dash-year" v-model="selectedYear"
                class="text-[13px] lg:text-base bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
              </select>
            </div>
            <OrgPicker :options="orgOptions" input-id="dash-org-picker" @pick="goOrg" />
          </div>
        </div>
      </header>

      <p v-if="loading && !data" class="text-center text-slate-500 py-10">กำลังโหลดข้อมูล...</p>

      <div v-else-if="error" class="bg-white border border-line rounded-xl p-8 text-center">
        <p class="text-red-700">{{ error }}</p>
        <button type="button" @click="load"
          class="mt-3 px-4 py-2 rounded-lg bg-navy text-white hover:bg-navy-deep">ลองใหม่</button>
      </div>

      <template v-else-if="data">
        <!-- กราฟ -->
        <div class="grid gap-4 lg:grid-cols-5" :class="loading ? 'opacity-60' : ''">
          <section class="lg:col-span-2 bg-white border border-line rounded-xl p-4">
            <h2 class="text-sm font-semibold text-navy mb-3">สัดส่วนสถานะการตรวจ</h2>
            <StatusDoughnut :statuses="data.statuses" :counts="data.counts" :total="data.total" />
          </section>
          <section class="lg:col-span-3 bg-white border border-line rounded-xl p-4 min-w-0">
            <h2 class="text-sm font-semibold text-navy mb-3">จำนวนรถตามสถานะ แยกตามสายงาน</h2>
            <StatusBars :statuses="data.statuses" :rows="barRows" />
          </section>
        </div>

        <!-- การ์ดสถานะ (กดเพื่อกรองตารางหน่วยงาน) -->
        <StatusCards :statuses="data.statuses" :counts="data.counts" :total="data.total" clickable
          :active="activeStatus" :other-filter="activeResult !== null" @select="pickStatus" />

        <!-- ผลการตรวจของรถที่เสร็จสิ้นแล้ว (กดเพื่อกรองตารางหน่วยงาน) -->
        <ResultSummary :result="data.result" clickable :active="activeResult" @select="pickResult" />

        <!-- ตารางหน่วยงาน -->
        <section class="bg-white border border-line rounded-xl p-4 space-y-3">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 class="text-sm lg:text-lg font-semibold text-navy text-left">
              หน่วยงานที่มีรถ<template v-if="filtering"> - <span class="text-gold-deep">{{ filterLabel }}</span></template>
              <span class="text-xs lg:text-sm font-normal text-slate-500">  ({{ filteredOrgs.length }} หน่วยงาน)</span>
            </h2>
            <div class="flex items-center gap-2 w-full sm:w-auto">
              <button v-if="filtering" type="button" @click="pickStatus(null)"
                class="shrink-0 text-xs lg:text-sm px-3 py-1.5 lg:py-2 rounded-lg border border-line text-navy hover:bg-mist whitespace-nowrap">
                ล้างตัวกรอง
              </button>
              <label for="dash-org-search" class="sr-only">ค้นหาหน่วยงาน</label>
              <input id="dash-org-search" v-model="search" type="text" placeholder="ค้นหาหน่วยงาน สายงาน หรือรหัส"
                class="w-full sm:w-72 text-[13px] lg:text-base bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
            </div>
          </div>

          <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดหน่วยงานแบบสั้น ──
               แดชบอร์ดใช้ดูที่คอมเป็นหลัก บนมือถือแค่ดูภาพรวม จึงตัดแถบสัดส่วนสถานะออก
               เหลือ สายงาน / รถทั้งหมด / เสร็จสิ้น / ผ่าน·ไม่ผ่าน
               ตอนกดการ์ดสถานะเพื่อกรอง จะมีบรรทัดสีทองบอกจำนวนรถของสถานะนั้นเพิ่มขึ้นมา -->
          <div class="md:hidden">
            <p v-if="!pagedOrgs.length" class="py-6 text-center text-slate-500">ไม่พบหน่วยงาน</p>
            <ul v-else class="space-y-3">
              <li v-for="o in pagedOrgs" :key="'card-' + o.orgid"
                class="border border-line rounded-xl bg-white text-left overflow-hidden">
                <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                  <p class="min-w-0 leading-snug">
                    <span class="text-sm font-semibold text-navy">{{ o.abbr || o.orgid }}</span>
                    <span v-if="o.level === 'ผช.'"
                      class="ml-1 text-xs px-1.5 rounded bg-mist text-navy border border-line">ผช.</span>
                    <span class="ml-1 text-xs text-slate-500">({{ o.orgid }})</span>
                  </p>
                  <span class="shrink-0 rounded-full border border-line bg-mist px-2 py-0.5 text-xs text-navy whitespace-nowrap">
                    เสร็จ {{ o.result.done_percent }}%
                  </span>
                </div>

                <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                  <span class="text-xs text-slate-500">สายงาน :</span>
                  <span class="text-navy">{{ o.line?.abbr || "-" }}</span>
                  <template v-if="filtering">
                    <span class="text-xs text-gold-deep font-medium">{{ filterLabel }} :</span>
                    <span class="text-navy font-semibold"><span class="bg-gold/20 rounded px-1">{{ filterCount(o) }}</span> คัน</span>
                  </template>
                  <span class="text-xs text-slate-500">รถทั้งหมด :</span>
                  <span class="text-navy">{{ o.total }} คัน</span>
                  <span class="text-xs text-slate-500">เสร็จสิ้น :</span>
                  <span class="text-navy">{{ o.result.done }} คัน</span>
                  <span class="text-xs text-slate-500">ผลการตรวจ :</span>
                  <span class="text-navy">
                    ผ่าน <b :style="o.result.pass ? { color: resultColors.pass } : {}">{{ o.result.pass }}</b>
                    <span class="text-slate-400"> · </span>
                    ไม่ผ่าน <b :style="o.result.fail ? { color: resultColors.fail } : {}">{{ o.result.fail }}</b>
                  </span>
                </div>

                <div class="border-t border-line px-3 py-2.5">
                  <button type="button" @click="goOrg(o.orgid)"
                    class="w-full min-h-[36px] rounded-lg border border-navy text-navy font-medium hover:bg-mist transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
                    ดูแดชบอร์ดหน่วยงาน
                  </button>
                </div>
              </li>
            </ul>
          </div>

          <!-- แท็บเล็ตขึ้นไป (768px+) ใช้ตารางเหมือนเดิม -->
          <div class="hidden md:block overflow-x-auto">
            <table class="min-w-[1000px] w-full text-sm">
              <thead class="bg-mist text-navy">
                <tr>
                  <th class="py-2 px-2 text-center w-14">ลำดับ</th>
                  <th class="py-2 px-2 text-center">หน่วยงาน</th>
                  <th class="py-2 px-2 text-center">สายงาน</th>
                  <th class="py-2 px-2 text-center">รถ (คัน)</th>
                  <th v-if="filtering" class="py-2 px-2 text-right bg-gold/20 whitespace-nowrap">{{ filterLabel }}</th>
                  <th class="py-2 px-2 text-center w-48">สัดส่วนสถานะ</th>
                  <th class="py-2 px-2 text-center">เสร็จสิ้น</th>
                  <th class="py-2 px-2 text-center">ผ่าน</th>
                  <th class="py-2 px-2 text-center">ไม่ผ่าน</th>
                  <th class="py-2 px-2 text-center">% เสร็จ</th>
                  <th class="py-2 px-2 text-center">แดชบอร์ด</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="!pagedOrgs.length">
                  <td :colspan="filtering ? 11 : 10" class="py-6 text-center text-slate-500">ไม่พบหน่วยงาน</td>
                </tr>
                <tr v-for="(o, i) in pagedOrgs" :key="o.orgid"
                  class="border-t border-line hover:bg-mist/60 transition-colors">
                  <td class="py-2 px-2 text-center tabular-nums text-slate-500">{{ seq(i) }}</td>
                  <td class="py-2 px-2">
                    <span class="text-navy font-medium">{{ o.abbr || o.orgid }}</span>
                    <span v-if="o.level === 'ผช.'"
                      class="ml-1 text-xs px-1.5 rounded bg-mist text-navy border border-line">ผช.</span>
                    <div class="text-slate-500 text-xs">({{ o.orgid }})</div>
                  </td>
                  <td class="py-2 px-2 whitespace-nowrap">{{ o.line?.abbr || "-" }}</td>
                  <td class="py-2 px-2 text-center tabular-nums font-medium text-navy">{{ o.total }}</td>
                  <td v-if="filtering" class="py-2 px-2 text-center tabular-nums font-semibold text-navy bg-gold/10">
                    {{ filterCount(o) }}
                  </td>
                  <td class="py-2 px-2">
                    <!-- แถบสัดส่วนสถานะของหน่วยงาน ชี้เมาส์ดูตัวเลข -->
                    <div class="flex h-2.5 gap-[2px] rounded-full overflow-hidden bg-mist" :title="segmentsTitle(o)"
                      role="img" :aria-label="segmentsTitle(o)">
                      <div v-for="s in segments(o)" :key="s.id"
                        :style="{ flexGrow: s.n, backgroundColor: statusColor(s.id) }"></div>
                    </div>
                  </td>
                  <td class="py-2 px-2 text-center tabular-nums">{{ o.result.done }}</td>
                  <td class="py-2 px-2 text-center tabular-nums" :style="o.result.pass ? { color: resultColors.pass } : {}">
                    {{ o.result.pass }}
                  </td>
                  <td class="py-2 px-2 text-center tabular-nums" :style="o.result.fail ? { color: resultColors.fail } : {}">
                    {{ o.result.fail }}
                  </td>
                  <td class="py-2 px-2 text-center tabular-nums">{{ o.result.done_percent }}%</td>
                  <td class="py-2 px-2 text-center">
                    <button type="button" @click="goOrg(o.orgid)"
                      class="px-3 py-1 rounded-lg border border-navy text-navy hover:bg-navy hover:text-white transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
                      ดูแดชบอร์ด
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <TablePager v-model:page="page" :page-count="pageCount" :total-rows="filteredOrgs.length"
            :page-size="perPage" v-model:size-choice="pageSize" />
        </section>
      </template>
    </div>
  </div>
</template>
