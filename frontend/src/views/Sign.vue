<!--หน้าสำหรับการเลือกรายการตรวจสภาพเพื่อลงนาม-->
<!--อยู่ในเมนู "ลงนาม"-->

<script>
import api from "@/services/api";
import { generatePdf } from "@/utils/pdfGenerator";
import { getPlanYears } from "@/utils/yearOptions";

export default {
  name: "Sign",

  data() {
    return {
      machines: [],
      selectedMachine: null,
      searchmachines: "",
      years: [],
      loading: true,
    };
  },

  async created() {
    await this.fetchYears();

    if (this.selectedYear) {
      await this.fetchMachine();
    } else {
      this.loading = false;
    }
  },

  computed: {
    userRole() {
      return this.$store.state.user?.role;
    },

    isAdmin() {
      return this.userRole === "admin";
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

        this.fetchMachine();
      },
    },

    // ดึงข้อมูลของ machines ทั้งหมดมาก่อนแล้วค่อย filter ทีหลัง
    // !!! สำคัญมาก: สำหรับ admin จะเห็นรายการที่ status เป็น 3 หรือ 5
    // !!! ถ้าเป็น user ให้แสดงเฉพาะรายการที่ status เป็น 4
    filteredMachines() {
      const searchQuery = this.searchmachines.toLowerCase().trim();

      return this.machines
        .filter((item) => {
          const machineid = item.machineid?.toLowerCase() || "";

          const orgName =
            item.organization?.name?.toLowerCase() ||
            item.detail?.newdept?.toLowerCase() ||
            "";

            // ช่องค้นหาสามารถค้นหาหมายเลขเครื่องจักรหรือว่าหน่วยงานก็ได้
          const matchedSearch =
            machineid.includes(searchQuery) || orgName.includes(searchQuery);

          const statusId = Number(item.statusid);

          if (this.isAdmin) {
            return (statusId === 3 || statusId === 5) && matchedSearch;
          }

          return statusId === 4 && matchedSearch;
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

        this.selectedMachine = null;
      } catch (error) {
        console.error("Error fetching machine data:", error);

        this.machines = [];
        this.selectedMachine = null;
      } finally {
        this.loading = false;
      }
    },

    selectOnlyOne(item, event) {
      this.selectedMachine = event.target.checked ? item : null;
    },

    getInspectionPercent(item) {
      const score = item.inspections?.[0]?.summary_score;

      if (score === null || score === undefined || score === "") {
        return "-";
      }

      return `${score}%`;
    },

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

    canGeneratePdf(item) {
      return Boolean(
        item.inspections?.length > 0 &&
          item.inspections[0]?.inspection_id &&
          item.detail?.form?.form_type,
      );
    },

    signassign() {
      if (!this.selectedMachine?.inspections?.length) {
        alert("กรุณาเลือกเครื่องจักรกลที่ต้องการลงนาม");
        return;
      }

      this.$router.push({
        name: "SignAssign",
        query: {
          plan_id: this.selectedMachine.id,
          inspection_id: this.selectedMachine.inspections[0].inspection_id,
        },
      });
    },

    async handleGeneratePdf(machineId, inspectionId, formType) {
      try {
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
          ลงนามการตรวจสภาพเครื่องจักรกล ปี {{ selectedYear }}
        </h1>

        <!--เมื่อเริ่มค้นหา(searchmachinesมีค่า)จะเป็นการปลุกให้ filteredMachines ทำงานทันที เพระค่าใน state เปลี่ยนแปลง-->
        <input
          v-model="searchmachines"
          type="text"
          placeholder="ค้นหาเครื่องจักรกล"
          class="border rounded text-center py-2 px-4 mb-4"
        />

        <div class="overflow-x-auto">
          <table class="min-w-[1100px] w-full bg-white">
            <thead class="bg-orange-300 text-white">
              <tr>
                <th class="text-center py-2">เลือก</th>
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
                <td colspan="7" class="text-center py-4 text-gray-500">
                  กำลังโหลดข้อมูล...
                </td>
              </tr>

              <tr v-else-if="filteredMachines.length === 0">
                <td colspan="7" class="text-center py-4 text-gray-500">
                  ไม่พบข้อมูล
                </td>
              </tr>
              <tr
                v-for="(item, index) in filteredMachines"
                v-else
                :key="item.id"
                class="even:bg-gray-100"
              >
                <td class="text-center py-2">
                  <input
                    type="checkbox"
                    :checked="selectedMachine?.id === item.id"
                    @change="selectOnlyOne(item, $event)"
                  />
                </td>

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
        <div v-if="!loading && filteredMachines.length !== 0" class="mt-4">
          <button
            type="button"
            class="inline-block bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-center"
            @click="signassign"
          >
            ยืนยัน
          </button>
        </div>
      </div>
    </div>
  </div>
</template>


