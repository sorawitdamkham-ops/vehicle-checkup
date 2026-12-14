<script>
import OrgDropdown from "../components/OrgDropdown.vue";
import TablePager from "@/components/TablePager.vue";
import api from "@/services/api";
import Swal from "@/utils/swal";
import { getPlanYears } from "@/utils/yearOptions";
import { tablePaging } from "@/utils/tablePaging";

export default {
  name: "CreateForm",

  components: {
    OrgDropdown,
    TablePager,
  },

  mixins: [tablePaging({ rows: "filteredData", resetOn: ["selectedYear"] })],

  data() {
    return {
      isModalOpen: false,
      selectedOrg: null,
      years: [],
      filteredData: [],
      totalVehicleCount: null,
    };
  },

  async created() {
    await this.fetchYears();

    if (this.selectedYear) {
      await this.fetchData();
    }
  },

  // computed คือพื้นที่เอาไว้ "คำนวณ"
  computed: {
    selectedYear: {
      get() {
        return String(this.$store.getters.selectedYear || "");
      },
      set(value) {
        const year = String(value || "");

        this.$store.commit("setSelectedYear", year);

        this.$router.replace({
          query: {
            ...this.$route.query,
            year,
          },
        });

        this.fetchData();
      },
    },
  },

  methods: {
    async fetchYears() {
      this.years = await getPlanYears();

      const currentThaiYear = String(new Date().getFullYear() + 543);
      const yearFromQuery = this.$route.query.year
        ? String(this.$route.query.year)
        : "";

      if (yearFromQuery && this.years.includes(yearFromQuery)) {
        this.selectedYear = yearFromQuery;
        return;
      }

      if (!this.selectedYear) {
        this.selectedYear = this.years.includes(currentThaiYear)
          ? currentThaiYear
          : this.years[this.years.length - 1];
      }
    },

    async fetchData() {
      try {
        if (!this.selectedYear) return;

        this.totalVehicleCount = null;

        const res = await api.get("/plan/data", {
          params: {
            year: this.selectedYear,
          },
        });

        this.filteredData = (res.data.data || []).sort((a, b) => {
          const orgA = a.organization?.name || "";
          const orgB = b.organization?.name || "";

          return orgA.localeCompare(orgB, "th");
        });

        this.totalVehicleCount = res.data.totalVehicleCount ?? 0;
      } catch (err) {
        console.error("Error fetching plan data:", err);
        this.filteredData = [];
        this.totalVehicleCount = 0;
      }
    },

    toggleModal() {
      // กำหนดให้ตรงข้าม(true)เพื่อเปิด modal เพราะตอนแรกกำหนดเป็น false
      this.isModalOpen = !this.isModalOpen;
    },

    handleOrgSelected(org) {
      this.selectedOrg = org;
    },

    goToNextPage() {
      if (!this.selectedYear) {
        Swal.fire({ icon: "warning", title: "กรุณาเลือกปีจากด้านบนก่อนสร้างแผน" });
        return;
      }

      if (!this.selectedOrg) {
        Swal.fire({ icon: "warning", title: "กรุณาเลือกหน่วยงานก่อนสร้างแผน" });
        return;
      }

      // push ไปที่หน้ารายการยานพาหนะของฝ่ายที่เลือก
      this.$router.push({
        name: "CreateFormSelect",
        query: {
          year: this.selectedYear,
          org: JSON.stringify(this.selectedOrg),
        },
      });
    },

    // ส่งตัวย่อฝ่ายไปแสดงที่หัวข้อหน้าแก้ไขแผน ให้ตรงกับคอลัมน์ฝ่ายในตารางหน้านี้ (1 แผน = 1 ฝ่าย)
    goTocreateformedit(orgid, orgabbr) {
      this.$router.push({
        name: "CreateFormEdit",
        query: {
          year: this.selectedYear,
          org: orgid,
          orgabbr,
        },
      });
    },
  },
};
</script>

<style scoped>
.error {
  color: red;
  font-size: 12px;
}
</style>

<template>
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อ 16px เท่าหน้าบันทึกข้อมูล จอ PC คงขนาดเดิม -->
  <div class="min-h-screen bg-mist text-[13px] lg:text-base">
    <div class="container mx-auto p-4">
      <!-- แถบทองบนหัวการ์ด เป็นสัญลักษณ์เดียวกับหน้าล็อกอินและหน้าหลัก -->
      <div class="bg-white border border-line rounded-xl shadow-sm my-6 overflow-hidden">
        <div class="h-1"></div>
        <div class="p-4">
        <div class="flex justify-end items-center mb-4 gap-2">
          <h2 class="text-[13px] lg:text-xl font-semibold text-navy">เลือกปี</h2>
          <select v-model="selectedYear"
            class="text-[13px] lg:text-base bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
            <option v-for="year in years" :key="year" :value="year">
              {{ year }}
            </option>
          </select>
        </div>

        <h1 class="text-navy text-base lg:text-3xl font-bold mb-2">
          แผนการตรวจสภาพยานพาหนะ
          <span v-if="selectedYear">ปี {{ selectedYear }}</span>
        </h1>

        <!-- แสดงหัวข้อแบบมีเงื่อนไข แสดงรายการกับไม่แสดงรายการ(เพราะไม่มีรายการ) -->
        <h2 v-if="totalVehicleCount !== null && totalVehicleCount > 0" class="text-navy-soft text-sm lg:text-2xl mb-4">
          ยานพาหนะทั้งหมด {{ totalVehicleCount }} คัน
        </h2>

        <h2 v-else-if="totalVehicleCount === 0" class="text-slate-500 text-sm lg:text-2xl mb-4">
          ไม่พบข้อมูล
        </h2>

        <button @click="toggleModal"
          class="bg-navy hover:bg-navy-deep text-white font-medium px-3 py-1.5 lg:px-4 lg:py-2 mb-4 rounded-lg transition-colors">
          สร้างแบบฟอร์มใบตรวจสภาพยานพาหนะ
        </button>

        <!-- จะแสดงส่วน modal ต่อไปนี้เมื่อ isModalOpen=true -->
        <div v-if="isModalOpen" class="fixed inset-0 bg-navy/50 flex justify-center items-center p-4">
          <!-- ไม่ใส่ overflow-hidden: รายการของช่องเลือกหน่วยงาน (OrgSelect) ต้องล้นกล่องลงมาได้
               ถ้าใส่ รายการจะถูกตัดหายใต้ขอบล่างของกล่อง จึงทำมุมโค้งที่แถบทองแทน -->
          <div class="bg-white border border-line rounded-xl shadow-lg max-w-lg w-full">
            <div class="h-1 bg-gold rounded-t-xl"></div>
            <div class="p-4">
            <h2 class="text-sm lg:text-xl font-semibold text-navy mb-4">สร้างแผนการตรวจสภาพยานพาหนะ</h2>

            <div class="mb-3 flex items-center gap-2">
              <p>ปีที่ตรวจสภาพ :</p>
              <span class="font-semibold text-navy">
                {{ selectedYear || "-" }}
              </span>
            </div>

            <div class="flex items-center gap-2">
              <p class="shrink-0">หน่วยงานเจ้าของยานพาหนะ :</p>
              <!-- แนบ emit ให้กับ component OrgDropdown -->
              <!-- กำหนดให้พารามิเตอร์ที่ส่งเข้า handleOrgSelected เป็นอันที่เลือกไปเลย -->
              <!-- ส่งปีเข้าไปด้วย เพราะจำนวนรถที่เหลือขึ้นอยู่กับปีที่เลือก
                   (1 คันสร้างแผนได้ครั้งเดียวต่อปี) -->
              <OrgDropdown class="flex-1 min-w-0" :year="selectedYear" @org-selected="handleOrgSelected" />
            </div>

            <!-- เลือกเป็นหน่วยงาน แต่ตารางแผนเป็นรายฝ่าย ถ้าไม่บอกจะนึกว่าแผนที่เพิ่งสร้างหาย -->
            <p class="mt-2 mb-4 text-left text-xs lg:text-sm text-slate-500">
              <span class="text-red-600">*</span>
              เลือกหน่วยงานที่ยานพาหนะสังกัด (ฝ่าย กอง หรือแผนก) แผนที่สร้างจะแสดงรวมในแถวของฝ่ายต้นสังกัด
            </p>

            <div class="flex justify-end gap-2">
              <!--ทำให้ toggleModal กลับมาเป็น false อีกรอบ(คือสั่งปิด modal นั่นแหล่ะ)-->
              <button @click="toggleModal"
                class="border border-line text-slate-600 hover:bg-mist px-4 py-2 rounded-lg transition-colors">
                ยกเลิก
              </button>

              <button @click="goToNextPage"
                class="bg-navy hover:bg-navy-deep text-white font-medium px-4 py-2 rounded-lg transition-colors">
                ยืนยัน
              </button>
            </div>
            </div>
          </div>
        </div>

        <!--filteredData คือตัวแปรที่รับข้อมูลมาหลักจากดึงข้อมูลผ่าน api-->
        <!--เช็คว่า filteredData มีข้อมูลหรือไม่(โดยการเช็ค length)-->
        <div v-if="filteredData.length" ref="listTop" class="overflow-x-auto scroll-mt-20">
          <table class="min-w-full bg-white mt-4">
            <thead class="bg-blue-200 text-navy border-b-2">
              <tr>
                <th class="py-2">ลำดับ</th>
                <th class="py-2">ปี</th>
                <th class="py-2">ฝ่าย</th>
                <th class="py-2">จำนวน</th>
                <th class="py-2">การดำเนินการ</th>
              </tr>
            </thead>

            <tbody>
              <tr v-for="(plan, index) in pagedRows" :key="`${plan.year}-${plan.orgid}`"
                class="even:bg-mist/40 hover:bg-mist transition-colors">
                <td class="text-center py-2">{{ pageStart + index + 1 }}</td>
                <td class="text-center py-2">{{ plan.year }}</td>
                <td class="text-center py-2">
                  {{ plan.organization?.abbr || plan.organization?.name || "-" }}
                </td>
                <td class="text-center py-2">{{ plan.vehicleCount }}</td>
                <td class="text-center py-2">
                  <button @click="
                    goTocreateformedit(
                      plan.orgid,
                      plan.organization?.abbr || plan.organization?.name || '-',
                    )
                    " class="bg-gold hover:bg-gold-deep text-navy font-semibold px-3 py-1.5 lg:px-4 lg:py-2 rounded-lg whitespace-nowrap transition-colors">
                    ดูรายละเอียด
                  </button>
                </td>
              </tr>
            </tbody>
          </table>

          <TablePager :page="page" :page-count="pageCount" :total-rows="rowCount"
            :page-size="perPage" v-model:size-choice="pageSize" @update:page="goPage" />
        </div>

        <!--กรณีไม่พบยานพาหนะเลย-->
        <div v-else-if="totalVehicleCount === 0" class="text-slate-500 mt-4">
          ไม่มีข้อมูลแผนในปี {{ selectedYear }}
        </div>
        </div>
      </div>
    </div>
  </div>
</template>
