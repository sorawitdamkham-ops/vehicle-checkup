<script>
import Swal, { swalSummary } from "@/utils/swal";
import api from "@/services/api";
import BusySpinner from "@/components/BusySpinner.vue";
import OrgUnitCell from "@/components/OrgUnitCell.vue";

export default {
  name: "CreateFormSelect",
  components: { BusySpinner, OrgUnitCell },

  data() {
    return {
      vehicles: [],
      selectedVehicles: [],
      searchKeyword: "",
      currentThaiYear: new Date().getFullYear() + 543,
      currentPage: 1,
      pageSize: 25,
      // กำลังสร้างแผน เลือกรถหลายคันจะใช้เวลาสักพัก ระหว่างนี้ปุ่มกดซ้ำไม่ได้
      submitting: false,
      // หน้าต่างยืนยันก่อนสร้างแผนเปิดอยู่ (กันกดซ้ำ แต่ไม่ให้ปุ่มขึ้นว่ากำลังดำเนินการ)
      confirming: false,
    };
  },

  created() {
    this.fetchVehicles();
  },

  computed: {
    // org object ที่ส่งมาจาก CreateForm (มี costctr, name)
    receivedOrg() {
      try {
        return JSON.parse(this.$route.query.org);
      } catch (error) {
        console.error("Failed to parse org query parameter:", error);
        return null;
      }
    },

    receivedYear() {
      return this.$route.query.year;
    },

    // กรองรายการตามคำค้นหา (ค้นหาจากทะเบียน, ยี่ห้อ, รุ่น)
    filteredVehicles() {
      const keyword = this.searchKeyword.toLowerCase().trim();

      return this.vehicles
        .filter((v) => {
          const plateNo = v.plate_no?.toLowerCase() || "";
          const brand = v.brand?.toLowerCase() || "";
          const model = v.model?.toLowerCase() || "";
          const assetNo = v.asset_no?.toLowerCase() || "";

          return (
            plateNo.includes(keyword) ||
            brand.includes(keyword) ||
            model.includes(keyword) ||
            assetNo.includes(keyword)
          );
        })
        .sort((a, b) => a.vehicle_id - b.vehicle_id);
    },

    totalPages() {
      return Math.ceil(this.filteredVehicles.length / this.pageSize) || 1;
    },

    paginatedVehicles() {
      const start = (this.currentPage - 1) * this.pageSize;
      const end = this.currentPage * this.pageSize;

      return this.filteredVehicles.slice(start, end);
    },

    // ช่อง "ทั้งหมด" ดูรถที่ตรงกับคำค้นทุกหน้า ไม่ใช่แค่หน้าที่เปิดอยู่
    // เพราะเป้าหมายคือสร้างแผนให้รถทั้งหน่วยงานได้ในคลิกเดียว
    filteredIds() {
      return this.filteredVehicles.map((v) => v.vehicle_id);
    },

    selectedFilteredCount() {
      const selected = new Set(this.selectedVehicles);
      return this.filteredIds.filter((id) => selected.has(id)).length;
    },

    allFilteredSelected() {
      return this.filteredIds.length > 0 && this.selectedFilteredCount === this.filteredIds.length;
    },

    // เลือกไว้บางคัน ให้ช่อง "ทั้งหมด" แสดงขีดกลาง จะได้ไม่เข้าใจผิดว่ายังไม่ได้เลือกอะไร
    someFilteredSelected() {
      return this.selectedFilteredCount > 0 && !this.allFilteredSelected;
    },
  },

  watch: {
    searchKeyword() {
      this.currentPage = 1;
    },
  },

  methods: {
    async fetchVehicles() {
      try {
        // ดึงยานพาหนะที่ยังไม่อยู่ในแผนของปีนั้น จำแนกตามหน่วยงาน
        // ส่ง unit_id ไปด้วย เพื่อให้ได้รถของหน่วยงานที่เลือกจริง ๆ
        // ไม่ส่ง = รถในชื่อฝ่าย/ผช. นั้นโดยตรง (unit_id เป็น NULL)
        // ถ้าไม่ส่งจะได้รถของทุกกอง/แผนกในฝ่ายปนกันมา ซึ่งไม่ตรงกับจำนวน
        // ที่แสดงในวงเล็บตอนเลือกหน่วยงาน
        const response = await api.get("/vehicles/available", {
          params: {
            orgid: this.receivedOrg.costctr,
            unit_id: this.receivedOrg.unit_id ?? "",
            year: this.receivedYear,
          },
        });

        this.vehicles = response.data;
        this.selectedVehicles = [];
        this.currentPage = 1;
      } catch (error) {
        console.error("Error fetching vehicle data:", error);
        this.vehicles = [];
      }
    },

    // คำนวณอายุการใช้งานจาก first_use_date (format: YYYY-MM-DD)
    getVehicleAge(firstUseDate) {
      if (!firstUseDate) return "-";

      const date = new Date(firstUseDate);
      if (Number.isNaN(date.getTime())) return "-";

      // แปลง ค.ศ. เป็น พ.ศ. แล้วหาผลต่าง
      const useYear = date.getFullYear() + 543;
      const age = this.currentThaiYear - useYear;

      return age >= 100 || age < 0 ? "-" : age;
    },

    // ติ๊ก = เพิ่มรถทุกคันที่ตรงกับคำค้น / เอาติ๊กออก = ถอดเฉพาะรถที่ตรงกับคำค้น
    // รถที่เลือกไว้ก่อนค้นหาคำอื่นยังอยู่ ไม่ถูกล้างไปด้วย
    toggleAll(checked) {
      const ids = new Set(this.filteredIds);
      if (checked) {
        this.selectedVehicles = [...new Set([...this.selectedVehicles, ...this.filteredIds])];
      } else {
        this.selectedVehicles = this.selectedVehicles.filter((id) => !ids.has(id));
      }
    },

    prevPage() {
      if (this.currentPage > 1) {
        this.currentPage--;
      }
    },

    nextPage() {
      if (this.currentPage < this.totalPages) {
        this.currentPage++;
      }
    },

    // ข้อความแจ้งผลของการสร้างแผน ใช้ sweetalert2 ทั้งหมด ไม่ใช้ alert() ของเบราว์เซอร์
    notify(icon, title, text = "") {
      return Swal.fire({ icon, title, text, confirmButtonText: "ตกลง" });
    },

    // เมื่อกดปุ่ม "Submit" — เพิ่มยานพาหนะเข้าแผน
    async handleSubmit() {
      if (this.selectedVehicles.length === 0) {
        this.notify("warning", "กรุณาเลือกยานพาหนะอย่างน้อย 1 รายการ");
        return;
      }
      // กด Enter ในช่องค้นหาก็ส่งฟอร์มได้ จึงกันซ้ำที่นี่ด้วย ไม่ใช่แค่ปิดปุ่ม
      if (this.submitting || this.confirming) return;

      // ดูรถของหน่วยงานอื่นได้ แต่สร้างแผนได้เฉพาะหน่วยงานในฝ่ายตัวเอง (superadmin ได้ทุกฝ่าย)
      // costctr ของหน่วยงานที่เลือกคือรหัสฝ่าย จึงเทียบกับ orgid ของผู้ใช้ได้ตรง ๆ
      // หลังบ้านปฏิเสธซ้ำอีกชั้นที่ planController.addPlan
      const user = this.$store.state.user;
      if (user?.role !== "superadmin" && String(user?.orgid || "") !== String(this.receivedOrg?.costctr || "")) {
        this.notify("error", "สร้างแผนไม่ได้", "ไม่สามารถสร้างแผนตรวจสภาพยานพาหนะที่อยู่หน่วยงานภายในฝ่ายอื่นได้");
        return;
      }

      // ถามยืนยันก่อนสร้าง (เช็กเรื่องฝ่ายก่อน จะได้ไม่ถามแล้วค่อยบอกว่าสร้างไม่ได้)
      // บอกหน่วยงาน ปี และทะเบียนให้ทวน เกิน 5 คันบอกจำนวนที่เหลือ แบบเดียวกับหน้าลบแผน
      const chosen = this.vehicles.filter((v) => this.selectedVehicles.includes(v.vehicle_id));
      const plates = chosen.map((v) => v.plate_no || "ไม่มีทะเบียน");
      const shown = { list: plates.slice(0, 5), more: plates.length > 5 ? `และอีก ${plates.length - 5} คัน` : "" };
      const orgText = this.receivedOrg?.abbr || this.receivedOrg?.name || "-";
      this.confirming = true;
      let confirm;
      try {
        confirm = await Swal.fire({
          icon: "question",
          title: `สร้างแผนการตรวจ ${chosen.length} คัน?`,
          html: swalSummary({
            rows: [
              { label: "หน่วยงานเจ้าของ", value: orgText },
              { label: "ปี", value: this.receivedYear },
              { label: "ยานพาหนะ", value: `${chosen.length} คัน`, sub: shown },
            ],
          }),
          showCancelButton: true,
          confirmButtonText: "สร้างแผน",
        });
      } finally {
        this.confirming = false;
      }
      if (!confirm.isConfirmed) return;

      this.submitting = true;
      try {
        const response = await api.post("/plan/addplan", {
          vehicleIds: this.selectedVehicles,
          year: this.receivedYear,
          org: this.receivedOrg.costctr,
        });

        // รอให้กดตกลงก่อนค่อยเปลี่ยนหน้า เหมือนตอนใช้ alert() เดิม
        await this.notify("success", "สร้างแผนเรียบร้อย", `เพิ่มยานพาหนะเข้าแผนแล้ว จำนวน ${response.data.added} รายการ`);

        this.$router.push({
          name: "CreateForm",
        });
      } catch (error) {
        console.error(error);

        if (error.response?.status === 409) {
          this.notify("info", "ยานพาหนะที่เลือกถูกสร้างแผนแล้วทั้งหมด");
          this.fetchVehicles();
          return;
        }

        if (error.response?.status === 403) {
          this.notify("error", "สร้างแผนไม่ได้",
            error.response.data?.message || "ไม่สามารถสร้างแผนตรวจสภาพยานพาหนะที่อยู่หน่วยงานภายในฝ่ายอื่นได้");
          return;
        }

        this.notify("error", "สร้างแผนไม่สำเร็จ", "เกิดข้อผิดพลาดในการบันทึกข้อมูล");
      } finally {
        this.submitting = false;
      }
    },
  },
};
</script>

<style scoped>
.pagination {
  margin-top: 1rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  color: var(--navy);
}

/* เดิมเป็นปุ่มเปล่าของเบราว์เซอร์ซึ่งเป็นสีเทาระบบ ไม่เข้ากับธีม
   ใช้ตัวแปรจากจานสีส่วนกลาง (tailwind.css) เพราะส่วนนี้เขียนเป็น CSS ตรง ๆ
   ไม่ได้เขียนเป็นคลาสของ Tailwind */
.pagination button {
  background: #fff;
  border: 1px solid var(--line);
  color: var(--navy);
  border-radius: 0.5rem;
  padding: 0.4rem 0.9rem;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s;
}

.pagination button:hover:not(:disabled) {
  background: var(--mist);
}

.pagination button:disabled {
  color: #9aa7bd;
  cursor: not-allowed;
}

.error {
  color: red;
  font-size: 12px;
}
</style>


<template>
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อ 16px เท่าหน้าอื่น จอ PC คงขนาดเดิม
       มือถือเว้นท้ายหน้า (pb-24) ให้แถบปุ่มสร้างแผนที่ติดล่างจอไม่บังการ์ดใบสุดท้าย -->
  <div class="min-h-screen bg-mist text-[13px] lg:text-base pb-24 md:pb-0">
    <div class="container mx-auto p-4">
      <div class="text-left">
        <router-link
          to="/create-form"
          class="inline-block bg-white border border-line text-navy hover:bg-mist font-medium py-1.5 lg:py-2 px-4 rounded-lg transition-colors"
        >
          &larr; ย้อนกลับ
        </router-link>
      </div>

      <div v-if="vehicles.length > 0">
        <div class="bg-white border border-line rounded-xl shadow-sm my-6 overflow-hidden">
          <div class="h-1"></div>
          <div class="p-4">
          <h1 class="text-navy text-base lg:text-3xl font-bold mb-2">
            <!-- หน่วยงานที่เลือกอาจเป็นฝ่าย ผช. กอง หรือแผนก จึงแสดงตัวย่อนำ
                 เพราะเป็นสิ่งที่คนเรียกกันจริง แล้วตามด้วยชื่อเต็ม -->
            เพิ่มยานพาหนะ หน่วยงาน {{ receivedOrg?.abbr || receivedOrg?.name }}
          </h1>

          <h1 class="text-navy text-base lg:text-3xl font-bold mb-2">
            ปี {{ receivedYear }}
          </h1>

          <input
            v-model="searchKeyword"
            id="SearchVehicle"
            placeholder="ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)"
            class="text-[13px] lg:text-base bg-mist border border-line text-navy text-center rounded-lg py-1.5 lg:py-2 px-4 mb-4 w-full md:w-64 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15 mt-4"
          />

          <form @submit.prevent="handleSubmit" class="space-y-4 mt-4">
            <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดทีละคันแทนตาราง ──
                 ทั้งการ์ดเป็น <label> แตะตรงไหนก็ติ๊กได้ ไม่ต้องเล็งช่องติ๊กเล็ก ๆ
                 การ์ดที่เลือกแล้ว: ขอบกรมท่า พื้นฟ้าอ่อน
                 "เลือกทั้งหมด" ใช้ toggleAll ตัวเดียวกับหัวตาราง (เลือกทุกคันที่ตรงกับคำค้น) -->
            <div class="md:hidden">
              <div class="flex items-center justify-between gap-2 mb-2">
                <label class="inline-flex items-center gap-2 cursor-pointer select-none text-navy">
                  <input type="checkbox" class="w-4 h-4" :checked="allFilteredSelected"
                    :indeterminate="someFilteredSelected" :disabled="filteredIds.length === 0"
                    @change="toggleAll($event.target.checked)" />
                  เลือกทั้งหมด ({{ filteredIds.length }} คัน)
                </label>
                <span class="text-slate-600">เลือกแล้ว <b class="text-navy">{{ selectedVehicles.length }}</b> คัน</span>
              </div>

              <p v-if="paginatedVehicles.length === 0" class="text-center py-6 text-slate-500">ไม่พบข้อมูล</p>

              <ul v-else class="space-y-3">
                <li v-for="vehicle in paginatedVehicles" :key="'card-' + vehicle.vehicle_id">
                  <label class="block rounded-xl border text-left overflow-hidden cursor-pointer transition-colors"
                    :class="selectedVehicles.includes(vehicle.vehicle_id) ? 'border-navy border-2 bg-mist' : 'border-line bg-white'">
                    <div class="flex items-center gap-2.5 px-3 py-2.5">
                      <input type="checkbox" class="w-4 h-4 shrink-0" v-model="selectedVehicles" :value="vehicle.vehicle_id" />
                      <span class="text-sm font-semibold text-navy">{{ vehicle.plate_no || "-" }}</span>
                    </div>
                    <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                      <span class="text-xs text-slate-500">หมายเลข กฟผ. :</span>
                      <span class="text-navy">{{ vehicle.asset_no || "-" }}</span>
                      <span class="text-xs text-slate-500">ยี่ห้อ :</span>
                      <span class="text-navy">{{ vehicle.brand || "-" }}</span>
                      <span class="text-xs text-slate-500">หน่วยงานเจ้าของ :</span>
                      <OrgUnitCell class="text-navy" :owner="vehicle.owner" inline />
                      <span class="text-xs text-slate-500">อายุ :</span>
                      <span class="text-navy">{{ getVehicleAge(vehicle.first_use_date) }}{{ getVehicleAge(vehicle.first_use_date) === "-" ? "" : " ปี" }}</span>
                      <span class="text-xs text-slate-500">ตรวจปีล่าสุด :</span>
                      <span class="text-navy">{{ vehicle.lastCheckYear || "-" }}</span>
                    </div>
                  </label>
                </li>
              </ul>
            </div>

            <!-- แท็บเล็ตขึ้นไป (768px+) ใช้ตารางเหมือนเดิม -->
            <div class="hidden md:block overflow-x-auto">
              <table class="min-w-full bg-white">
                <thead class="bg-blue-200 text-navy border-b-2">
                  <tr>
                    <th class="w-1/12 text-center py-2">
                      <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          :checked="allFilteredSelected"
                          :indeterminate="someFilteredSelected"
                          :disabled="filteredIds.length === 0"
                          @change="toggleAll($event.target.checked)"
                        />
                        ทั้งหมด
                      </label>
                    </th>
                    <th class="w-2/12 text-center py-2">ทะเบียน</th>
                    <th class="w-2/12 text-center py-2">หมายเลข กฟผ.</th>
                    <th class="w-2/12 text-center py-2">ยี่ห้อ</th>
                    <th class="w-2/12 text-center py-2 whitespace-nowrap">หน่วยงานเจ้าของ</th>
                    <th class="w-2/12 text-center py-2">อายุ (ปี)</th>
                    <th class="w-2/12 text-center py-2">ตรวจปีล่าสุด</th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-if="paginatedVehicles.length === 0">
                    <td colspan="7" class="text-center py-4 text-slate-500">
                      ไม่พบข้อมูล
                    </td>
                  </tr>

                  <tr
                    v-for="vehicle in paginatedVehicles"
                    :key="vehicle.vehicle_id"
                    class="even:bg-mist/40 hover:bg-mist transition-colors"
                  >
                    <td class="text-center py-2">
                      <input
                        type="checkbox"
                        v-model="selectedVehicles"
                        :value="vehicle.vehicle_id"
                      />
                    </td>

                    <td class="text-center py-2">{{ vehicle.plate_no }}</td>
                    <td class="text-center py-2">{{ vehicle.asset_no }}</td>
                    <td class="text-center py-2">{{ vehicle.brand || "-" }}</td>
                    <td class="text-center py-2">
                      <OrgUnitCell :owner="vehicle.owner" />
                    </td>

                    <td class="text-center py-2">
                      {{ getVehicleAge(vehicle.first_use_date) }}
                    </td>

                    <td class="text-center py-2">
                      {{ vehicle.lastCheckYear || "-" }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="paginatedVehicles.length !== 0" class="pagination">
              <button
                type="button"
                @click="prevPage"
                :disabled="currentPage === 1"
              >
                ‹ ก่อนหน้า
              </button>

              <span>หน้า {{ currentPage }} / {{ totalPages }}</span>

              <button
                type="button"
                @click="nextPage"
                :disabled="currentPage === totalPages"
              >
                ถัดไป ›
              </button>
            </div>

            <p v-if="paginatedVehicles.length !== 0" class="hidden md:block text-navy">
              เลือกแล้ว <b>{{ selectedVehicles.length }}</b> คัน
              จากทั้งหมด {{ vehicles.length }} คัน
            </p>

            <button
              v-if="paginatedVehicles.length !== 0"
              type="submit"
              :disabled="submitting"
              :aria-busy="submitting"
              class="hidden md:inline-flex items-center justify-center gap-2 bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium px-4 py-2 focus:outline-none rounded-lg transition-colors mt-4"
            >
              <BusySpinner v-if="submitting" />
              {{ submitting ? "กำลังดำเนินการ..." : "สร้างแผนการตรวจ" }}
            </button>

            <!-- มือถือ: แถบปุ่มสร้างแผนติดล่างจอ ไม่ต้องเลื่อนหาท้ายรายการ และบอกจำนวนคันที่เลือก
                 อยู่ในฟอร์มเดียวกัน กดแล้วเรียก handleSubmit ตัวเดิม (เช็กฝ่าย / กันกดซ้ำ ครบเหมือนเดิม) -->
            <div v-if="vehicles.length !== 0"
              class="md:hidden fixed inset-x-0 bottom-0 z-20 bg-white border-t border-line px-4 py-3 shadow-[0_-4px_12px_rgba(11,42,91,0.08)]">
              <button type="submit" :disabled="submitting" :aria-busy="submitting"
                class="w-full min-h-[40px] inline-flex items-center justify-center gap-2 bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg transition-colors">
                <BusySpinner v-if="submitting" />
                {{ submitting ? "กำลังดำเนินการ..." : `สร้างแผนการตรวจ (${selectedVehicles.length} คัน)` }}
              </button>
            </div>
          </form>
          </div>
        </div>
      </div>

      <div v-else>
        <h1 class="text-navy text-base lg:text-3xl font-bold mb-2">
          ยานพาหนะหน่วยงาน {{ receivedOrg?.abbr || receivedOrg?.name }} ถูกสร้างแผนครบแล้ว
        </h1>
      </div>
    </div>
  </div>
</template>
