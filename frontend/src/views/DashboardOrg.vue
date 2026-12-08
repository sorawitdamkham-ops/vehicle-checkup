<!-- แดชบอร์ด 9.2 รายหน่วยงาน
     ขอบเขต: รถที่สังกัดหน่วยงานนี้โดยตรง + รถในกอง/แผนกที่อยู่ใต้หน่วยงานนี้
     (หน่วยงานเป็นฝ่ายหรือ ผช. ก็ได้ ผช. ไม่รวมฝ่ายในสังกัด)
     ตัวเลขทั้งหมดคิดที่ backend (services/dashboardStats.js) หน้านี้แค่จัดแสดง กรอง และแบ่งหน้า
     ดูได้ทั้ง admin และ superadmin ทุกหน่วยงาน -->
<script>
import api from "@/services/api";
import { getPlanYears } from "@/utils/yearOptions";
import { statusColor, RESULT_COLORS } from "@/utils/statusPalette";
import { ageText, plateText, scoreText, byPlate, snapshotNote } from "@/utils/dashboardFormat";
import StatusDoughnut from "@/components/dashboard/StatusDoughnut.vue";
import StatusBars from "@/components/dashboard/StatusBars.vue";
import StatusCards from "@/components/dashboard/StatusCards.vue";
import ResultSummary from "@/components/dashboard/ResultSummary.vue";
import TablePager from "@/components/dashboard/TablePager.vue";
import OrgPicker from "@/components/dashboard/OrgPicker.vue";
import VehicleDetailModal from "@/components/dashboard/VehicleDetailModal.vue";

import { loadPageSize, savePageSize, rowsPerPage } from "@/utils/pageSizePref";

export default {
  name: "DashboardOrg",
  components: {
    StatusDoughnut,
    StatusBars,
    StatusCards,
    ResultSummary,
    TablePager,
    OrgPicker,
    VehicleDetailModal,
  },
  data() {
    return {
      years: [],
      data: null,
      orgOptions: [],
      loading: false,
      error: "",
      notFound: false,
      // ตัวกรองตาราง
      activeStatus: null, // เลขสถานะ 0-7 หรือ null = ทั้งหมด
      activeResult: null, // 'pass' | 'fail' | null
      search: "",
      page: 1,
      pageSize: loadPageSize(), // แถวต่อหน้าที่เลือก 0 = ทั้งหมด (จำไว้ในเครื่อง)
      detail: null, // แถวรถที่เปิดหน้าต่างรายละเอียดอยู่
      resultColors: RESULT_COLORS,
    };
  },
  computed: {
    orgid() {
      return String(this.$route.params.orgid || "").toUpperCase();
    },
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
    org() {
      return this.data ? this.data.org : null;
    },
    orgTitle() {
      if (!this.org) return "";
      return this.org.abbr ? `${this.org.abbr} ${this.org.name}` : this.org.name;
    },
    pathText() {
      return this.org ? this.org.path.map((p) => p.abbr || p.name).join(" ") : "";
    },
    // ชื่อกลุ่มสถานะ (5 กลุ่มบนการ์ดและกราฟ) ตามเลขกลุ่ม
    statusNames() {
      const map = {};
      (this.data?.statuses || []).forEach((s) => {
        map[s.id] = s.name;
      });
      return map;
    },
    // ชื่อสถานะจริงของรถแต่ละคัน (ตาราง/การ์ดรถ/หน้าต่างรายละเอียด) ยังบอกละเอียดครบ 7 สถานะ
    realStatusNames() {
      return this.data?.status_names || {};
    },
    barRows() {
      if (!this.data) return [];
      const orgName = this.org.abbr || this.org.name;
      return this.data.units.map((u) => ({
        label: u.direct ? `${orgName} โดยตรง` : u.abbr || u.name,
        title: u.direct ? `สังกัด ${orgName} โดยตรง` : `${u.unit_type || ""} ${u.name}`.trim(),
        counts: u.counts,
        total: u.total,
      }));
    },
    filterLabel() {
      if (this.activeResult === "pass") return "ผ่านเกณฑ์";
      if (this.activeResult === "fail") return "ไม่ผ่านเกณฑ์";
      if (this.activeStatus !== null) return this.statusNames[this.activeStatus];
      return "ทั้งหมด";
    },
    filteredRows() {
      if (!this.data) return [];
      const q = this.search.trim().toLowerCase();
      return this.data.vehicles
        .filter((v) => {
          // กดการ์ดกลุ่ม = เห็นรถทุกสถานะในกลุ่มนั้น
          if (this.activeStatus !== null && v.status_group !== this.activeStatus) return false;
          if (this.activeResult === "pass" && v.is_unfit !== false) return false;
          if (this.activeResult === "fail" && v.is_unfit !== true) return false;
          if (!q) return true;
          return [v.plate_no, v.plate_province, v.asset_no]
            .some((x) => String(x || "").toLowerCase().includes(q));
        })
        .sort(byPlate);
    },
    // จำนวนแถวที่ตัดจริง ("ทั้งหมด" = ทุกแถวที่กรองแล้ว)
    perPage() {
      return rowsPerPage(this.pageSize, this.filteredRows.length);
    },
    pageCount() {
      return Math.max(1, Math.ceil(this.filteredRows.length / this.perPage));
    },
    pagedRows() {
      const start = (this.page - 1) * this.perPage;
      return this.filteredRows.slice(start, start + this.perPage);
    },
  },
  watch: {
    // เปลี่ยนหน่วยงานหรือปี = โหลดใหม่และล้างตัวกรอง
    orgid() {
      this.resetFilters();
      this.load();
    },
    selectedYear(value, old) {
      if (!value || value === old) return;
      this.resetFilters();
      this.load();
      this.loadOrgOptions();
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
      // ตั้งปีแล้ว watch ของ selectedYear จะโหลดให้เอง ไม่ต้องโหลดซ้ำตรงนี้
      this.selectedYear = this.years.includes(thisYear) ? thisYear : this.years[this.years.length - 1];
      return;
    }
    this.load();
    this.loadOrgOptions();
  },
  methods: {
    statusColor,
    ageText,
    plateText,
    scoreText,
    snapshotNote,

    async load() {
      if (!this.selectedYear || !this.orgid) return;
      this.loading = true;
      this.error = "";
      this.notFound = false;
      try {
        const res = await api.get(`/dashboard/org/${encodeURIComponent(this.orgid)}`, {
          params: { year: this.selectedYear },
        });
        this.data = res.data;
      } catch (e) {
        this.data = null;
        if (e.response?.status === 404) this.notFound = true;
        else this.error = e.response?.data?.message || "โหลดข้อมูลแดชบอร์ดไม่สำเร็จ";
      } finally {
        this.loading = false;
      }
    },

    async loadOrgOptions() {
      if (!this.selectedYear) return;
      try {
        const res = await api.get("/dashboard/orgs", { params: { year: this.selectedYear } });
        this.orgOptions = res.data.items || [];
      } catch {
        // ช่องเลือกหน่วยงานใช้ไม่ได้ แต่หน้าหลักยังแสดงต่อได้
        this.orgOptions = [];
      }
    },

    resetFilters() {
      this.activeStatus = null;
      this.activeResult = null;
      this.search = "";
      this.page = 1;
      this.detail = null;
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

    goOrg(orgid) {
      this.$router.push({ name: "DashboardOrg", params: { orgid }, query: { year: this.selectedYear } });
    },

    seq(index) {
      return (this.page - 1) * this.perPage + index + 1;
    },

    scoreStyle(v) {
      if (v.is_unfit === null) return {};
      return { color: v.is_unfit ? RESULT_COLORS.fail : RESULT_COLORS.pass };
    },
  },
};
</script>

<template>
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อ 16px เท่าหน้าอื่น จอ PC คงขนาดเดิม -->
  <div class="min-h-screen bg-mist text-[13px] lg:text-base">
    <div class="container mx-auto p-4 space-y-4">
      <!-- แถบนำทาง -->
      <nav class="text-sm text-slate-600 pt-2 text-left" aria-label="ตำแหน่งหน้า">
        <!-- ผู้ชมที่ไม่ได้เข้าสู่ระบบ กลับไปทางเข้าสาธารณะ /dashboard (หน้าเดียวกับ /admin) -->
        <router-link :to="{ path: $store.state.user ? '/admin' : '/dashboard', query: { year: selectedYear } }"
          class="text-navy hover:text-gold underline-offset-2 hover:underline text-xs lg:text-lg">ทั้ง กฟผ.</router-link>
        <span class="mx-1.5 text-slate-400 text-xs lg:text-lg">›</span>
        <span class="text-xs lg:text-lg">{{ org ? org.abbr || org.name : orgid }}</span>
      </nav>

      <!-- กล่องหัว -->
      <!-- ห้ามใส่ overflow-hidden ที่กล่องนี้ รายการของช่อง "ดูหน่วยงาน" ต้องยื่นทับกล่องกราฟได้
           จึงให้แถบทองโค้งตามมุมเองแทน และยกกล่องหัวขึ้นชั้นบน (relative z-20) -->
      <header class="relative z-20 bg-white border border-line rounded-xl shadow-sm">
        <div class="h-1 bg-gold rounded-t-xl"></div>
        <div class="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end gap-4">
          <div class="min-w-0 flex-1 text-left">
            <p v-if="pathText" class="text-xs lg:text-sm text-slate-500">{{ pathText }}</p>
            <h1 class="text-base lg:text-2xl font-bold text-navy leading-snug">
              {{ org ? orgTitle : orgid }}
              <span v-if="org" class="text-xs lg:text-base font-normal text-slate-500">({{ org.orgid }})</span>
              <span v-if="org && org.level === 'ผช.'"
                class="align-middle ml-1 text-xs font-medium px-2 py-0.5 rounded bg-mist text-navy border border-line">ระดับ ผช.</span>
            </h1>
            <p v-if="org && org.level === 'ผช.'" class="mt-1 text-xs lg:text-sm text-slate-600">
              นับเฉพาะรถที่สังกัด {{ org.abbr || org.name }} โดยตรง และกอง/แผนกที่ขึ้นตรงกับ {{ org.abbr || org.name }}
              ไม่รวมฝ่ายในสังกัด
            </p>
            <p class="mt-1 text-xs lg:text-sm text-slate-500">การตรวจสภาพประจำปี {{ selectedYear }}</p>
            <!-- ปีที่ผ่านไปแล้ว: ตัวเลขและอายุรถคงที่ ณ สิ้นปีนั้น -->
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
            <OrgPicker :options="orgOptions" :current="orgid" input-id="dash-org-picker" @pick="goOrg" />
          </div>
        </div>
      </header>

      <p v-if="loading && !data" class="text-center text-slate-500 py-10">กำลังโหลดข้อมูล...</p>

      <div v-else-if="notFound" class="bg-white border border-line rounded-xl p-8 text-center text-slate-600">
        ไม่พบหน่วยงานรหัส {{ orgid }} ลองเลือกหน่วยงานจากช่อง "ดูหน่วยงาน" ด้านบน
      </div>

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
            <h2 class="text-sm font-semibold text-navy mb-3">จำนวนรถตามสถานะ แยกตามกอง/แผนก</h2>
            <StatusBars :statuses="data.statuses" :rows="barRows" />
          </section>
        </div>

        <!-- การ์ดสถานะ (กดเพื่อกรองตาราง) -->
        <StatusCards :statuses="data.statuses" :counts="data.counts" :total="data.total" clickable
          :active="activeStatus" :other-filter="activeResult !== null" @select="pickStatus" />

        <!-- ผลการตรวจของรถที่เสร็จสิ้นแล้ว (กดเพื่อกรองตาราง) -->
        <ResultSummary :result="data.result" clickable :active="activeResult" @select="pickResult" />

        <!-- ตารางรถ -->
        <section class="bg-white border border-line rounded-xl p-4 space-y-3">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 class="text-sm lg:text-lg font-semibold text-navy text-left">
              ข้อมูลรถ - <span class="text-gold-deep">{{ filterLabel }}</span>
              <span class="text-xs lg:text-sm font-normal text-slate-500"> ({{ filteredRows.length }} คัน)</span>
            </h2>
            <div class="flex items-center gap-2 w-full sm:w-auto">
              <button v-if="activeStatus !== null || activeResult !== null" type="button"
                @click="pickStatus(null)"
                class="shrink-0 text-xs lg:text-sm px-3 py-1.5 lg:py-2 rounded-lg border border-line text-navy hover:bg-mist whitespace-nowrap">
                ล้างตัวกรอง
              </button>
              <label for="dash-search" class="sr-only">ค้นหาทะเบียนหรือเลข กฟผ.</label>
              <input id="dash-search" v-model="search" type="text" placeholder="ค้นหาทะเบียนหรือเลข กฟผ."
                class="w-full sm:w-64 text-[13px] lg:text-base bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
            </div>
          </div>

          <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดรถแบบสั้น (แนวเดียวกับ 9.1 บนมือถือดูคร่าวๆ) ──
               ทะเบียน + ป้ายสถานะ / เลข กฟผ. ยี่ห้อ/รุ่น ผลการตรวจ / ปุ่มรายละเอียด
               อายุการใช้งานกับสถานะการใช้งานดูได้ในหน้าต่างรายละเอียด -->
          <div class="md:hidden">
            <p v-if="!pagedRows.length" class="py-6 text-center text-slate-500">ไม่พบรถตามเงื่อนไขนี้</p>
            <ul v-else class="space-y-3">
              <li v-for="v in pagedRows" :key="'card-' + v.vehicle_id"
                class="border border-line rounded-xl bg-white text-left overflow-hidden">
                <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                  <p class="min-w-0 text-sm font-semibold text-navy leading-snug">
                    {{ v.plate_no || "-" }}
                    <span class="text-xs font-normal text-slate-500">{{ v.plate_province }}</span>
                  </p>
                  <span class="shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs text-navy whitespace-nowrap"
                    :style="{ backgroundColor: statusColor(v.status_group) + '1f', borderColor: statusColor(v.status_group) + '66' }">
                    <span class="w-2 h-2 rounded-full" :style="{ backgroundColor: statusColor(v.status_group) }"></span>
                    {{ realStatusNames[v.statusid] }}
                  </span>
                </div>

                <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                  <span class="text-xs text-slate-500">เลข กฟผ. :</span>
                  <span class="text-navy">{{ v.asset_no || "-" }}</span>
                  <span class="text-xs text-slate-500">ยี่ห้อ/รุ่น :</span>
                  <span class="text-navy">{{ [v.brand, v.model].filter(Boolean).join(" ") || "-" }}</span>
                  <span class="text-xs text-slate-500">ผลการตรวจ :</span>
                  <span class="font-semibold tabular-nums" :style="scoreStyle(v)">{{ scoreText(v) }}</span>
                </div>

                <div class="border-t border-line px-3 py-2.5">
                  <button type="button" @click="detail = v"
                    class="w-full min-h-[36px] rounded-lg border border-navy text-navy font-medium hover:bg-mist transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
                    รายละเอียด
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
                  <th class="py-2 px-2 text-center">ทะเบียนรถ</th>
                  <th class="py-2 px-2 text-center">เลข กฟผ.</th>
                  <th class="py-2 px-2 text-center">ยี่ห้อ</th>
                  <th class="py-2 px-2 text-center">อายุการใช้งาน</th>
                  <th class="py-2 px-2 text-center">ผลการตรวจ</th>
                  <th class="py-2 px-2 text-center">สถานะ</th>
                  <th class="py-2 px-2 text-center">สถานะการใช้งาน</th>
                  <th class="py-2 px-2 text-center">รายละเอียด</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="!pagedRows.length">
                  <td colspan="9" class="py-6 text-center text-slate-500">ไม่พบรถตามเงื่อนไขนี้</td>
                </tr>
                <tr v-for="(v, i) in pagedRows" :key="v.vehicle_id"
                  class="border-t border-line hover:bg-mist/60 transition-colors">
                  <td class="py-2 px-2 text-center tabular-nums text-slate-500">{{ seq(i) }}</td>
                  <td class="py-2 px-2 whitespace-nowrap">
                    <span class="text-navy font-medium">{{ v.plate_no || "-" }}</span>
                    <span class="text-slate-500">{{ v.plate_province }}</span>
                  </td>
                  <td class="py-2 px-2 whitespace-nowrap">{{ v.asset_no || "-" }}</td>
                  <td class="py-2 px-2">{{ [v.brand, v.model].filter(Boolean).join(" ") || "-" }}</td>
                  <td class="py-2 px-2 whitespace-nowrap">{{ ageText(v.age) }}</td>
                  <td class="py-2 px-2 text-center whitespace-nowrap tabular-nums font-medium" :style="scoreStyle(v)">
                    {{ scoreText(v) }}
                  </td>
                  <td class="py-2 px-2 whitespace-nowrap">
                    <span class="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle"
                      :style="{ backgroundColor: statusColor(v.status_group) }"></span>{{ realStatusNames[v.statusid] }}
                  </td>
                  <td class="py-2 px-2 whitespace-nowrap"
                    :class="v.vehicle_status === 1 ? 'text-slate-700' : 'text-slate-500'">
                    {{ v.vehicle_status_label }}
                  </td>
                  <td class="py-2 px-2 text-center">
                    <button type="button" @click="detail = v"
                      class="px-3 py-1 rounded-lg border border-navy text-navy hover:bg-navy hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold">
                      รายละเอียด
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <TablePager v-model:page="page" :page-count="pageCount" :total-rows="filteredRows.length"
            :page-size="perPage" v-model:size-choice="pageSize" />
        </section>
      </template>
    </div>

    <VehicleDetailModal v-if="detail" :vehicle="detail" :org="org" :year="selectedYear"
      :status-name="realStatusNames[detail.statusid] || '-'" @close="detail = null" />
  </div>
</template>
