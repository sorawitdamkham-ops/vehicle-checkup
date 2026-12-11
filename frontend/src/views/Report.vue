<!--หน้ารายงาน แสดงเฉพาะงานที่อนุมัติครบและปิดงานแล้ว-->

<script>
import api from "@/services/api";
import Swal from "@/utils/swal";
import { generatePdf } from "@/utils/pdfGenerator";
import { getPlanYears } from "@/utils/yearOptions";
import BusySpinner from "@/components/BusySpinner.vue";
import OrgUnitCell from "@/components/OrgUnitCell.vue";
import OrgSelect from "@/components/OrgSelect.vue";
import { RESULT_COLORS } from "@/utils/statusPalette";

export default {
  name: "Report",
  components: { BusySpinner, OrgSelect, OrgUnitCell },

  // กำหนดตัวแปรข้อมูลที่จะใช้ให้ computed จำไว้
  data() {
    return {
      vehicles: [],
      searchVehicles: "",
      currentPage: 1, // แบ่งหน้า หน้าละ 20 คัน (ใช้ทั้งการ์ดบนมือถือและตาราง)
      pageSize: 20,
      resultColors: RESULT_COLORS, // สีคะแนนผ่าน/ไม่ผ่าน ชุดเดียวกับหน้าอื่น
      years: [],
      loading: true,
      // รอบตรวจที่กำลังสร้าง PDF อยู่ (null = ไม่มี) ระหว่างนี้ปุ่ม PDF ทุกแถวกดไม่ได้
      // ไม่งั้นคนที่รอไม่ไหวกดซ้ำ จะได้แท็บ PDF หลายแท็บ
      pdfBusyId: null,

      // ส่วนออกรายงาน Excel (ปีใช้ตัวเลือกปีด้านบนร่วมกัน ไม่ทำซ้ำอีกช่อง)
      orgs: [],
      exportOrgid: "",
      exportVerdict: "",
      exporting: false,
      exportMessage: "",
    };
  },

  // ถูกเรียกใช้ครั้งเดียวตอนหน้าเว็บ render ครั้งแรก
  async created() {
    await this.fetchYears();
    await this.fetchOrgs();

    if (this.selectedYear) {
      await this.fetchVehicles();
    } else {
      this.loading = false;
    }
  },

  // computed จะทำการคำนวณใหม่ทุกครั้งที่ตัวแปรมีการเปลี่ยนแปลงข้อมูล ไม่ต้องเรียกใหม่ทุกครั้ง (ต่างจาก method)
  // กลับไปหน้า 1 เมื่อพิมพ์ค้นหาใหม่ หรือโหลดรายการใหม่ (เช่น เปลี่ยนปี)
  watch: {
    searchVehicles() {
      this.currentPage = 1;
    },
    vehicles() {
      this.currentPage = 1;
    },
  },

  computed: {
    // ── แบ่งหน้า ──
    totalPages() {
      return Math.ceil(this.filteredVehicles.length / this.pageSize) || 1;
    },

    // ลำดับแรกของหน้านี้ (เริ่ม 0) ใช้ต่อเลขลำดับในตารางให้นับต่อจากหน้าก่อน
    pageStart() {
      return (this.currentPage - 1) * this.pageSize;
    },

    pageEnd() {
      return Math.min(this.pageStart + this.pageSize, this.filteredVehicles.length);
    },

    paginatedVehicles() {
      return this.filteredVehicles.slice(this.pageStart, this.pageEnd);
    },

    // รายการฝ่ายให้ช่องค้นหา OrgSelect (ค้นได้จาก ตัวย่อ ชื่อเต็ม และรหัส)
    orgOptions() {
      return this.orgs.map((org) => ({
        value: org.costctr,
        abbr: org.abbr,
        name: org.name,
        code: org.costctr,
      }));
    },

    selectedYear: {
      get() {
        return String(this.$store.getters.selectedYear || "");
      },

      set(value) {
        const year = String(value || "");

        this.$store.commit("setSelectedYear", year);

        this.$router
          .replace({
            query: {
              ...this.$route.query,
              year,
            },
          })
          .catch(() => {});

        this.fetchVehicles();
      },
    },

    filteredVehicles() {
      const searchQuery = this.searchVehicles.toLowerCase().trim();

      return this.vehicles
        .filter((item) => {
          const plateNo = item.detail?.plate_no?.toLowerCase() || "";
          // ค้นได้ทั้งหน่วยงานจริงและฝ่าย ทั้งตัวย่อและชื่อเต็ม
          const owner = Object.values(item.owner || {}).join(" ").toLowerCase();

          const matchedSearch =
            plateNo.includes(searchQuery) || owner.includes(searchQuery);

          // แสดงเฉพาะสถานะ 6 "เสร็จสิ้น" (อนุมัติครบ 2 คน) ให้ตรงกับไฟล์ Excel
          // สถานะ 5 ตอนนี้คือ "อนุมัติแล้ว 1 คน" ยังไม่ใช่ผลทางการ
          return (
            Number(item.statusid) === 6 &&
            matchedSearch
          );
        })
        .sort((a, b) => {
          const plateA = a.detail?.plate_no || "";
          const plateB = b.detail?.plate_no || "";

          return plateA.localeCompare(plateB, "th", {
            numeric: true,
          });
        });
    },
  },

  // เอาไว้เขียนฟังก์ชันที่สามารถให้ทุกส่วนดึงไปใช้งานได้ รวมถึงถูกเรียกใช้จาก template
  methods: {
    // เปลี่ยนหน้าแล้วเลื่อนกลับขึ้นไปที่ช่องค้นหา (บนมือถือการ์ดยาว ไม่อย่างนั้นจะค้างอยู่ท้ายหน้า)
    goToPage(page) {
      if (page < 1 || page > this.totalPages) return;
      this.currentPage = page;
      this.$nextTick(() => this.$refs.listTop?.scrollIntoView({ behavior: "smooth", block: "start" }));
    },

    async fetchYears() {
      try {
        this.years = await getPlanYears();

        const currentThaiYear = String(new Date().getFullYear() + 543);

        const yearFromQuery = this.$route.query.year
          ? String(this.$route.query.year)
          : "";

        if (yearFromQuery && this.years.includes(yearFromQuery)) {
          this.selectedYear = yearFromQuery;
          return;
        }

        if (!this.selectedYear && this.years.length > 0) {
          this.selectedYear = this.years.includes(currentThaiYear)
            ? currentThaiYear
            : this.years[this.years.length - 1];
        }
      } catch (error) {
        console.error("Error fetching years:", error);
        this.years = [];
      }
    },

    async fetchOrgs() {
      try {
        const response = await api.get("/org");
        this.orgs = Array.isArray(response.data) ? response.data : [];
      } catch (error) {
        console.error("Error fetching organization data:", error);
        this.orgs = [];
      }
    },

    // ออกรายงาน Excel จาก backend แล้วบันทึกลงเครื่อง
    // ปีมาจากตัวเลือกปีด้านบน ส่วนฝ่ายกับผลเลือกได้ (ว่าง = ทั้งหมด)
    async exportExcel() {
      if (!this.selectedYear) {
        this.exportMessage = "กรุณาเลือกปีก่อนออกรายงาน";
        return;
      }

      this.exporting = true;
      this.exportMessage = "";

      try {
        const params = { year: this.selectedYear };
        if (this.exportOrgid) params.orgid = this.exportOrgid;
        if (this.exportVerdict) params.verdict = this.exportVerdict;

        const response = await api.get("/reports/inspections/excel", {
          params,
          responseType: "blob",
        });

        // ชื่อไฟล์เอาจาก header ที่ backend ตั้งมา ถ้าไม่มีก็ประกอบเอง
        const disposition = response.headers["content-disposition"] || "";
        const matched = disposition.match(/filename="?([^"]+)"?/);
        const fileName = matched
          ? matched[1]
          : `vehicle_inspection_report_${this.selectedYear}.xlsx`;

        const url = URL.createObjectURL(response.data);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } catch (error) {
        console.error("Error exporting excel:", error);
        // ขอแบบ blob ไว้ ตอน error ตัว body จึงเป็น blob ต้องอ่านเป็นข้อความก่อน
        let message = "ออกรายงานไม่สำเร็จ";
        const body = error.response?.data;
        if (body instanceof Blob) {
          try {
            message = JSON.parse(await body.text()).message || message;
          } catch {
            // ไม่ใช่ json ก็ใช้ข้อความตั้งต้น
          }
        } else if (body?.message) {
          message = body.message;
        }
        this.exportMessage = message;
      } finally {
        this.exporting = false;
      }
    },

    async fetchVehicles() {
      try {
        if (!this.selectedYear) {
          this.vehicles = [];
          return;
        }

        this.loading = true;

        const response = await api.get("/plan/vehicles", {
          params: {
            year: this.selectedYear,
          },
        });

        this.vehicles = Array.isArray(response.data) ? response.data : [];
      } catch (error) {
        console.error("Error fetching vehicle data:", error);
        this.vehicles = [];
      } finally {
        this.loading = false;
      }
    },

    // คำนวณเปอร์เซ็นต์ผลการตรวจ
    getInspectionPercent(item) {
      const score = item.inspections?.[0]?.summary_score;

      if (score === null || score === undefined || score === "") {
        return "-";
      }

      return `${score}%`;
    },

    // สรุปผลการตรวจ
    getSummaryResult(item) {
      const result = item.inspections?.[0]?.summary_result;

      if (result === "usable") {
        return "ใช้งาน";
      }

      if (result === "repair") {
        return "ชำรุดควรซ่อมก่อนใช้งาน";
      }

      if (result === "unusable") {
        return "ชำรุด";
      }

      return result || "-";
    },

    // ผ่าน/ไม่ผ่าน จากสรุปผลที่บันทึกตอนส่งผล ใช้ระบายสีในการ์ดบนมือถือ (null = ไม่มีผล)
    // ค่าเดิมของระบบเก่า (usable / repair / unusable) ยังอ่านได้
    resultTone(item) {
      const result = item.inspections?.[0]?.summary_result;
      if (!result) return null;
      if (["ไม่ควรใช้งานต่อ", "repair", "unusable"].includes(result)) return "fail";
      return "pass";
    },

    // เงื่อนไขการสร้าง(เปิด)แบบฟอร์ม pdf
    canGeneratePdf(item) {
      return Boolean(item.inspections?.[0]?.inspection_id);
    },

    // ฟังก์ชันเพื่อเรียกใช้ helper ในการสร้างแบบฟอร์ม pdf
    async handleGeneratePdf(inspectionId) {
      if (this.pdfBusyId !== null) return;

      this.pdfBusyId = inspectionId;
      try {
        const { previewed } = await generatePdf(inspectionId);
        // เบราว์เซอร์บล็อกป๊อปอัป -> โค้ดจะถอยไปโหลดลงเครื่อง ต้องบอกให้รู้
        if (!previewed) {
          Swal.fire({
            icon: "info",
            title: "ดาวน์โหลดไฟล์แล้ว",
            text:
              "เบราว์เซอร์บล็อกการเปิดแท็บใหม่ จึงบันทึกไฟล์ลงเครื่องให้แทน " +
              "ถ้าต้องการดูพรีวิว ให้อนุญาตป๊อปอัปของเว็บนี้",
          });
        }
      } catch (error) {
        console.error("Error generating PDF:", error);
        Swal.fire({
          icon: "error",
          title: "ออกรายงานไม่สำเร็จ",
          text: error.message || "เกิดข้อผิดพลาดในการสร้าง PDF",
        });
      } finally {
        this.pdfBusyId = null;
      }
    },
  },
};
</script>

<template>
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อ 16px ป้าย 12px เท่าหน้าอื่น จอ PC คงขนาดเดิม -->
  <div class="min-h-screen bg-mist text-[13px] lg:text-base">
    <div class="container mx-auto p-4">
      <!-- ไม่ใส่ overflow-hidden: รายการของช่องเลือกฝ่าย (OrgSelect) ต้องล้นกล่องลงมาได้ -->
      <div class="bg-white border border-line rounded-xl shadow-sm my-6 relative">
        <div class="h-1"></div>
        <div class="p-4">
        <div class="flex justify-end items-center mb-4">
          <h2 class="text-[13px] lg:text-xl font-semibold text-navy mr-2">เลือกปี</h2>

          <select v-model="selectedYear"
            class="text-[13px] lg:text-base bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
            <option v-for="year in years" :key="year" :value="year">
              {{ year }}
            </option>
          </select>
        </div>

        <h1 class="text-navy text-base lg:text-3xl font-bold mb-4">
          รายงานผลการตรวจสภาพยานพาหนะ ปี {{ selectedYear }}
        </h1>

        <!-- ออกรายงานรวมเป็นไฟล์ Excel ปุ่มเดียวสำหรับทั้งปี ไม่ใช่ปุ่มรายแถว -->
        <div class="border border-line rounded-lg p-3 lg:p-4 mb-4 lg:mb-6 bg-mist text-left lg:text-center">
          <div class="flex items-center gap-2 mb-1">
            <h2 class="font-semibold text-sm lg:text-lg text-navy">
              ออกรายงานผลตรวจสภาพ (Excel)<span class="md:hidden"> ปี {{ selectedYear || "-" }}</span>
            </h2>
          </div>
          <p class="text-xs lg:text-sm text-slate-500 mb-3 lg:mb-4">
            นับเฉพาะรอบตรวจที่อนุมัติครบและปิดงานแล้ว ปีที่ออกใช้ปีที่เลือกไว้ด้านบน
          </p>

          <!-- กล่องนี้พื้นเป็นสี mist แล้ว ช่องกรอกข้างในจึงเป็นพื้นขาว
               (กลับกับหน้าอื่นที่พื้นการ์ดเป็นขาวแล้วช่องกรอกเป็น mist)
               เพื่อให้ช่องที่กรอกได้เด่นออกมาจากพื้นกล่องเสมอ -->
          <!-- มือถือ: ช่องฝ่ายกับผลการตรวจวางคู่กันแถวเดียว ปุ่มเต็มความกว้าง กล่องจึงเตี้ย
               ช่อง "ปี" (อ่านอย่างเดียว) ซ่อนบนมือถือ เพราะซ้ำกับตัวเลือกปีด้านบน ใส่ปีไว้ในหัวกล่องแทน -->
          <div class="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-end md:justify-center md:gap-4">
            <div class="hidden md:block">
              <label class="block text-sm text-slate-600 mb-1">ปี</label>
              <input
                :value="selectedYear || '-'"
                type="text"
                readonly
                class="border border-line rounded-lg px-3 py-2 w-24 bg-gray-100 text-slate-600 text-center"
              />
            </div>

            <div class="min-w-0">
              <label class="block text-xs lg:text-sm text-slate-600 mb-1">ฝ่าย</label>
              <OrgSelect
                v-model="exportOrgid"
                :options="orgOptions"
                empty-label="ทุกฝ่าย"
                class="md:min-w-[240px]"
              />
            </div>

            <div class="min-w-0">
              <label class="block text-xs lg:text-sm text-slate-600 mb-1">ผลการตรวจ</label>
              <select
                v-model="exportVerdict"
                class="w-full md:w-auto bg-white border border-line text-navy rounded-lg px-3 py-2 md:min-w-[150px] focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
              >
                <option value="">ทั้งหมด</option>
                <option value="pass">ผ่านเกณฑ์</option>
                <option value="unfit">ไม่ผ่านเกณฑ์</option>
              </select>
            </div>

            <!-- ปุ่มนี้คงสีเขียวไว้ ไม่เปลี่ยนเป็นสีธีม เพราะเขียวคือสีที่คนจำว่าเป็น Excel
                 ปรับแค่มุมโค้งกับ transition ให้เข้าชุดกับปุ่มอื่นในเว็บ -->
            <button
              type="button"
              :disabled="exporting || !selectedYear"
              class="col-span-2 md:col-span-1 bg-green-700 hover:bg-green-800 disabled:bg-gray-400 text-white font-semibold px-5 py-2 rounded-lg transition-colors"
              @click="exportExcel"
            >
              {{ exporting ? "กำลังสร้างไฟล์..." : "ดาวน์โหลดรายงาน Excel" }}
            </button>
          </div>

          <p v-if="exportMessage" class="text-xs lg:text-sm text-red-600 mt-3 text-center">
            {{ exportMessage }}
          </p>
        </div>

        <div ref="listTop" class="flex justify-center items-center scroll-mt-4">
          <input
            v-model="searchVehicles"
            type="text"
            placeholder="ค้นหาทะเบียน, หน่วยงาน, ฝ่าย"
            class="w-full md:w-80 text-[13px] lg:text-base bg-mist border border-line text-navy rounded-lg text-center py-1.5 lg:py-2 px-4 mb-4 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
          />
        </div>

        <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดทีละคันแทนตาราง (โครง 3 ชั้นแบบเดียวกับหน้าอื่น) ──
             หัว: ทะเบียน + ผลแบบเม็ดยา (เขียวผ่าน / แดงไม่ผ่าน) / เนื้อหา: ป้าย " :" / ปุ่ม PDF เต็มความกว้าง -->
        <div class="md:hidden">
          <p v-if="loading" class="text-center py-6 text-slate-500">กำลังโหลดข้อมูล...</p>
          <p v-else-if="filteredVehicles.length === 0" class="text-center py-6 text-slate-500">ไม่พบข้อมูล</p>

          <ul v-else class="space-y-3">
            <li v-for="item in paginatedVehicles" :key="'card-' + item.id"
              class="border border-line rounded-xl bg-white text-left overflow-hidden">
              <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                <p class="text-sm font-semibold text-navy leading-snug">
                  {{ item.detail?.plate_no || "-" }}
                  <span class="text-xs font-normal text-slate-500">{{ item.detail?.plate_province }}</span>
                </p>
                <span v-if="resultTone(item)" class="shrink-0 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap"
                  :class="resultTone(item) === 'fail'
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'bg-green-50 border-green-300 text-green-800'">
                  {{ resultTone(item) === "fail" ? "ไม่ผ่านเกณฑ์" : "ผ่านเกณฑ์" }}
                </span>
              </div>

              <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                <span class="text-xs text-slate-500">หน่วยงานเจ้าของ :</span>
                <OrgUnitCell class="text-navy" :owner="item.owner" inline />
                <span class="text-xs text-slate-500">ผลการตรวจสภาพ :</span>
                <span class="font-semibold" :style="resultTone(item) ? { color: resultColors[resultTone(item)] } : {}">
                  {{ getInspectionPercent(item) }}
                </span>
                <span class="text-xs text-slate-500">สรุปผล :</span>
                <span class="text-navy">{{ getSummaryResult(item) }}</span>
              </div>

              <div v-if="canGeneratePdf(item)" class="border-t border-line px-3 py-2.5">
                <button type="button" :disabled="pdfBusyId !== null"
                  :aria-busy="pdfBusyId === item.inspections[0].inspection_id"
                  @click="handleGeneratePdf(item.inspections[0].inspection_id)"
                  class="w-full min-h-[36px] inline-flex items-center justify-center gap-2 rounded-lg border border-navy text-navy font-medium hover:bg-mist disabled:cursor-wait transition-colors">
                  <BusySpinner v-if="pdfBusyId === item.inspections[0].inspection_id" />
                  {{ pdfBusyId === item.inspections[0].inspection_id ? "กำลังดำเนินการ..." : "ดูรายงาน PDF" }}
                </button>
              </div>
            </li>
          </ul>
        </div>

        <!-- แท็บเล็ตขึ้นไป (768px+) ใช้ตารางเหมือนเดิม -->
        <div class="hidden md:block overflow-x-auto">
          <table class="min-w-[1000px] w-full bg-white">
            <thead class="bg-blue-200 text-navy border-b-2">
              <tr>
                <th class="text-center py-2">ลำดับ</th>
                <th class="text-center py-2">หมายเลขยานพาหนะ</th>
                <th class="text-center py-2 whitespace-nowrap">หน่วยงานเจ้าของ</th>
                <th class="text-center py-2">ผลการตรวจสภาพ</th>
                <th class="text-center py-2">สรุปผลการตรวจสภาพ</th>
                <th class="text-center py-2">แบบฟอร์ม</th>
              </tr>
            </thead>

            <tbody>
              <tr v-if="loading">
                <td colspan="6" class="text-center py-4 text-slate-500">
                  กำลังโหลดข้อมูล...
                </td>
              </tr>
              <tr v-else-if="filteredVehicles.length === 0">
                <td colspan="6" class="text-center py-4 text-slate-500">
                  ไม่พบข้อมูล
                </td>
              </tr>
              <!--วนลูปในการสร้างรายการข้อมูล-->
              <tr
                v-for="(item, index) in paginatedVehicles"
                v-else
                :key="item.id"
                class="even:bg-mist/40 hover:bg-mist transition-colors"
              >
                <td class="text-center py-2">
                  {{ pageStart + index + 1 }}
                </td>

                <td class="text-center py-2">
                  {{ item.detail?.plate_no || "-" }}
                </td>

                <td class="text-center py-2">
                  <OrgUnitCell :owner="item.owner" />
                </td>

                <td class="text-center py-2">
                  {{ getInspectionPercent(item) }}
                </td>

                <td class="text-center py-2">
                  {{ getSummaryResult(item) }}
                </td>

                <td class="text-center py-2">
                  <button
                    v-if="canGeneratePdf(item)"
                    type="button"
                    :title="pdfBusyId === item.inspections[0].inspection_id ? 'กำลังดำเนินการ...' : 'ออกใบรายงานผล (PDF)'"
                    :disabled="pdfBusyId !== null"
                    :aria-busy="pdfBusyId === item.inspections[0].inspection_id"
                    class="text-navy hover:text-gold disabled:cursor-wait transition-colors"
                    @click="handleGeneratePdf(item.inspections[0].inspection_id)"
                  >
                    <BusySpinner
                      v-if="pdfBusyId === item.inspections[0].inspection_id"
                      size="size-6 mx-auto"
                    />
                    <svg
                      v-else
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke-width="1.5"
                      stroke="currentColor"
                      class="size-6 mx-auto"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
                      />
                    </svg>
                  </button>

                  <span v-else class="text-slate-400">-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- แบ่งหน้า หน้าละ 20 คัน (มือถือและจอใหญ่ใช้ชุดเดียวกัน) -->
        <div v-if="!loading && filteredVehicles.length > 0" class="mt-4 flex flex-col items-center gap-1.5">
          <div v-if="totalPages > 1" class="flex items-center justify-center gap-2 lg:gap-3 text-navy">
            <button type="button" :disabled="currentPage === 1" @click="goToPage(currentPage - 1)"
              class="min-h-[36px] px-3 lg:px-4 bg-white border border-line rounded-lg font-medium hover:bg-mist disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors">
              ‹ ก่อนหน้า
            </button>
            <span class="whitespace-nowrap">หน้า {{ currentPage }} / {{ totalPages }}</span>
            <button type="button" :disabled="currentPage === totalPages" @click="goToPage(currentPage + 1)"
              class="min-h-[36px] px-3 lg:px-4 bg-white border border-line rounded-lg font-medium hover:bg-mist disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors">
              ถัดไป ›
            </button>
          </div>
          <p class="text-xs lg:text-sm text-slate-500">
            แสดงลำดับที่ {{ pageStart + 1 }}–{{ pageEnd }} จากทั้งหมด {{ filteredVehicles.length }} คัน
          </p>
        </div>
        </div>
      </div>
    </div>
  </div>
</template>


