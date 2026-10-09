<!--หน้ารายงานหลังจาก "ผ่านการลงนาม" แล้ว-->

<script>
import api from "@/services/api";
import { generatePdf } from "@/utils/pdfGenerator";
import { getPlanYears } from "@/utils/yearOptions";

export default {
  name: "Report",

  // กำหนดตัวแปรข้อมูลที่จะใช้ให้ computed จำไว้
  data() {
    return {
      machines: [],
      searchmachines: "",
      years: [],
      loading: true,
    };
  },

  // ถูกเรียกใช้ครั้งเดียวตอนหน้าเว็บ render ครั้งแรก
  async created() {
    await this.fetchYears();

    if (this.selectedYear) {
      await this.fetchMachine();
    } else {
      this.loading = false;
    }
  },

  // computed จะทำการคำนวณใหม่ทุกครั้งที่ตัวแปรมีการเปลี่ยนแปลงข้อมูล ไม่ต้องเรียกใหม่ทุกครั้ง (ต่างจาก method)
  computed: {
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

        this.fetchMachine();
      },
    },

    filteredMachines() {
      const searchQuery = this.searchmachines.toLowerCase().trim();

      return this.machines
        .filter((item) => {
          const machineid = item.machineid ? item.machineid.toLowerCase() : "";

          const orgName =
            item.organization?.name?.toLowerCase() ||
            item.detail?.newdept?.toLowerCase() ||
            "";

          const matchedSearch =
            machineid.includes(searchQuery) || orgName.includes(searchQuery);

            // แสดงเฉพาะรายการที่สถานะ "หน่วยงานลงนาม" และ "เสร็จสิ้น" เท่านั้น
          return (
            (Number(item.statusid) === 5 || Number(item.statusid) === 6) &&
            matchedSearch
          );
        })
        .sort((a, b) => {
          const machineA = a.machineid || "";
          const machineB = b.machineid || "";

          return machineA.localeCompare(machineB, "th", {
            numeric: true,
          });
        });
    },
  },

  // เอาไว้เขียนฟังก์ชันที่สามารถให้ทุกส่วนดึงไปใช้งานได้ รวมถึงถูกเรียกใช้จาก template
  methods: {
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

    async fetchMachine() {
      try {
        if (!this.selectedYear) {
          this.machines = [];
          return;
        }

        this.loading = true;

        const response = await api.get("/plan/machine", {
          params: {
            year: this.selectedYear,
          },
        });

        this.machines = Array.isArray(response.data) ? response.data : [];
      } catch (error) {
        console.error("Error fetching machine data:", error);
        this.machines = [];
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

    // เงื่อนไขการสร้าง(เปิด)แบบฟอร์ม pdf
    canGeneratePdf(item) {
      return Boolean(
        item.inspections?.length > 0 &&
          item.inspections[0]?.inspection_id &&
          item.detail?.form?.form_type,
      );
    },

    // ฟังก์ชันเพื่อเรียกใช้ helper ในการสร้างแบบฟอร์ม pdf
    async handleGeneratePdf(machineId, inspectionId, formType) {
      try {
        // ส่งพารามิเตอร์ไปในการสร้างแบบฟอร์ม pdf
        await generatePdf(machineId, inspectionId, formType);
      } catch (error) {
        console.error("Error generating PDF:", error);
        alert("เกิดข้อผิดพลาดในการสร้าง PDF");
      }
    },
  },
};
</script>

<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="bg-white shadow-md rounded my-6 p-4 relative">
        <div class="flex justify-end items-center mb-4">
          <h2 class="text-xl font-semibold mr-2">เลือกปี</h2>

          <select v-model="selectedYear" class="border p-2 rounded">
            <option v-for="year in years" :key="year" :value="year">
              {{ year }}
            </option>
          </select>
        </div>

        <h1 class="text-green-800 text-3xl font-bold mb-4">
          รายงานผลการตรวจสภาพเครื่องจักรกล ปี {{ selectedYear }}
        </h1>

        <div class="flex justify-center items-center">
          <input
            v-model="searchmachines"
            type="text"
            placeholder="ค้นหาเครื่องจักรกล"
            class="border rounded text-center py-2 px-4 mb-4"
          />
        </div>

        <div class="overflow-x-auto">
          <table class="min-w-[1000px] w-full bg-white">
            <thead class="bg-orange-300 text-white">
              <tr>
                <th class="text-center py-2">ลำดับ</th>
                <th class="text-center py-2">หมายเลขเครื่องจักรกล</th>
                <th class="text-center py-2">หน่วยงาน</th>
                <th class="text-center py-2">ผลการตรวจสภาพ</th>
                <th class="text-center py-2">สรุปผลการตรวจสภาพ</th>
                <th class="text-center py-2">แบบฟอร์ม</th>
              </tr>
            </thead>

            <tbody>
              <tr v-if="loading">
                <td colspan="6" class="text-center py-4 text-gray-500">
                  กำลังโหลดข้อมูล...
                </td>
              </tr>
              <tr v-else-if="filteredMachines.length === 0">
                <td colspan="6" class="text-center py-4 text-gray-500">
                  ไม่พบข้อมูล
                </td>
              </tr>
              <!--วนลูปในการสร้างรายการข้อมูล-->
              <tr
                v-for="(item, index) in filteredMachines"
                v-else
                :key="item.id"
                class="even:bg-gray-100"
              >
                <td class="text-center py-2">
                  {{ index + 1 }}
                </td>

                <td class="text-center py-2">
                  {{ item.machineid || "-" }}
                </td>

                <td class="text-center py-2">
                  {{ item.organization?.name || item.detail?.newdept || "-" }}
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
                    @click="
                      handleGeneratePdf(
                        item.machineid,
                        item.inspections[0].inspection_id,
                        item.detail.form.form_type,
                      )
                    "
                  >
                    <svg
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

                  <span v-else>-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>


