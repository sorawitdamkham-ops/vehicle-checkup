<template>
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อ 16px เท่าหน้าอื่น จอ PC คงขนาดเดิม
       มือถือเว้นท้ายหน้า (pb-24) ให้แถบปุ่มที่ติดล่างจอไม่บังการ์ดใบสุดท้าย / 768px ขึ้นไปเว้น 40px ไม่ให้ปุ่มชิด footer -->
  <div class="min-h-screen bg-mist text-[13px] lg:text-base pb-24 md:pb-10">
    <div class="container mx-auto p-4">
      <div class="text-left">
        <router-link to="/create-form"
          class="inline-block bg-white border border-line text-navy hover:bg-mist font-medium py-1.5 lg:py-2 px-4 rounded-lg transition-colors">
          &larr; ย้อนกลับ
        </router-link>
      </div>

      <div class="bg-white border border-line rounded-xl shadow-sm my-6 overflow-hidden">
        <div class="h-1"></div>
        <div class="p-4 space-y-4">
          <h1 class="text-navy text-base lg:text-3xl font-bold mb-2">
            แก้ไขรายการยานพาหนะฝ่าย {{ receivedOrgAbbr }} ปี {{ receivedYear }}
          </h1>

          <input v-model="searchKeyword" type="text" placeholder="ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)"
            class="text-[13px] lg:text-base bg-mist border border-line text-navy text-center rounded-lg py-1.5 lg:py-2 px-4 w-full md:w-64 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />

          <!-- ลบแผนได้เฉพาะ superadmin: คนอื่นเห็นแถบแดงนี้ตั้งแต่เปิดหน้า และไม่มีช่องติ๊ก/ปุ่มลบให้กด
               ข้อความมาจากหลังบ้าน (ชื่อหน่วยงานและเบอร์ติดต่ออยู่ที่ backend/config/support.js) -->
          <p v-if="!canDelete" role="note" data-testid="plan-delete-denied"
            class="flex items-start gap-2 rounded-lg border border-red-200 bg-red-100 text-red-800 px-3 py-2 text-left font-medium">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor"
              class="w-5 h-5 shrink-0" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
            </svg>
            <span>{{ deleteNotice }}</span>
          </p>

          <!-- แผนที่เริ่มตรวจแล้วลบไม่ได้ เพราะมีผลตรวจอ้างถึงอยู่ บอกจำนวนไว้ก่อนให้รู้ว่าทำไมบางคันติ๊กไม่ได้ -->
          <div v-if="canDelete && vehicles.length" class="flex flex-wrap justify-center gap-2 text-xs lg:text-sm">
            <span class="rounded-full border border-line bg-white px-3 py-1 text-navy">
              ลบได้ <b>{{ vehicles.length - startedCount }}</b> คัน
            </span>
            <span v-if="startedCount" class="rounded-full border border-line bg-slate-100 px-3 py-1 text-slate-600">
              เริ่มตรวจแล้ว ลบไม่ได้ <b>{{ startedCount }}</b> คัน
            </span>
          </div>

          <!-- คันที่ติ๊กไว้ยังอยู่แม้เปลี่ยนหน้าหรือค้นคำอื่น จึงบอกจำนวนไว้เสมอทุกขนาดจอ -->
          <p ref="listTop" v-if="canDelete && vehicles.length" class="scroll-mt-20 text-slate-600 text-right md:text-center">
            เลือกแล้ว <b class="text-navy">{{ selectedCount }}</b> คัน จากที่ลบได้ {{ vehicles.length - startedCount }} คัน
          </p>
          <div v-else ref="listTop" class="scroll-mt-20"></div>

          <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดทีละคันแทนตาราง (แบบเดียวกับหน้าเลือกรถเข้าแผน) ──
               ทั้งการ์ดเป็น <label> แตะตรงไหนก็ติ๊กได้ / การ์ดที่เลือกแล้ว ขอบแดง พื้นแดงอ่อน
               (หน้านี้ติ๊กเพื่อลบ จึงใช้สีแดงสื่อว่าจะถูกเอาออกจากแผน) -->
          <div class="md:hidden">
            <p v-if="filteredVehicles.length === 0" class="text-center py-6 text-slate-500">ไม่พบข้อมูล</p>

            <ul v-else class="space-y-3">
              <li v-for="item in pagedRows" :key="'card-' + item.id">
                <!-- ลบไม่ได้ (ไม่ใช่ superadmin) การ์ดเป็นแค่ข้อมูล ไม่มีช่องติ๊ก ไม่เปลี่ยนสีตามการเลือก -->
                <label class="block rounded-xl border text-left overflow-hidden transition-colors"
                  :class="!canDelete ? 'border-line bg-white'
                    : item.started ? 'border-line bg-slate-100 cursor-not-allowed'
                    : item.selected ? 'border-red-400 border-2 bg-red-50 cursor-pointer' : 'border-line bg-white cursor-pointer'">
                  <div class="flex items-center gap-2.5 px-3 py-2.5">
                    <input v-if="canDelete" type="checkbox" class="w-4 h-4 shrink-0 disabled:opacity-40" v-model="item.selected" :disabled="item.started" />
                    <span class="flex-1 min-w-0 text-sm font-semibold" :class="canDelete && item.started ? 'text-slate-500' : 'text-navy'">{{ item.detail?.plate_no || "-" }}</span>
                    <span class="shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs text-navy whitespace-nowrap" :style="pillStyle(item.statusid)">
                      <span class="w-2 h-2 rounded-full" :style="{ backgroundColor: statusColor(item.statusid) }"></span>
                      {{ item.status_name || "-" }}
                    </span>
                  </div>
                  <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                    <span class="text-xs text-slate-500">ยี่ห้อ :</span>
                    <span class="text-navy">{{ item.detail?.brand || "-" }}</span>
                    <span class="text-xs text-slate-500">รุ่น :</span>
                    <span class="text-navy">{{ item.detail?.model || "-" }}</span>
                    <span class="text-xs text-slate-500">อายุการใช้งาน :</span>
                    <span class="text-navy">{{ getVehicleAge(item.detail?.first_use_date) }}{{ getVehicleAge(item.detail?.first_use_date) === "-" ? "" : " ปี" }}</span>
                    <span class="text-xs text-slate-500">ตรวจปีล่าสุด :</span>
                    <span class="text-navy">{{ item.lastCheckYear || "-" }}</span>
                  </div>
                  <p v-if="canDelete && item.started" class="border-t border-line px-3 py-2 text-xs text-slate-500">
                    เริ่มตรวจแล้ว ลบไม่ได้
                  </p>
                </label>
              </li>
            </ul>
          </div>

          <!-- แท็บเล็ตขึ้นไป (768px+) ใช้ตารางเหมือนเดิม -->
          <div class="hidden md:block overflow-x-auto">
            <table class="min-w-full bg-white">
              <thead class="bg-blue-200 text-navy border-b-2">
                <tr>
                  <th v-if="canDelete" class="text-center py-2">เลือก</th>
                  <th class="text-center py-2">ลำดับ</th>
                  <th class="text-center py-2">ทะเบียน</th>
                  <th class="text-center py-2">ยี่ห้อ</th>
                  <th class="text-center py-2">รุ่น</th>
                  <th class="text-center py-2">อายุการใช้งาน (ปี)</th>
                  <th class="text-center py-2">ตรวจปีล่าสุด</th>
                  <th class="text-center py-2">สถานะ</th>
                </tr>
              </thead>

              <tbody>
                <tr v-if="filteredVehicles.length === 0">
                  <td :colspan="canDelete ? 8 : 7" class="text-center py-4 text-slate-500">
                    ไม่พบข้อมูล
                  </td>
                </tr>

                <tr v-for="(item, index) in pagedRows" :key="item.id"
                  class="transition-colors"
                  :class="canDelete && item.started ? 'bg-slate-100 text-slate-500' : 'even:bg-mist/40 hover:bg-mist'"
                  :title="canDelete && item.started ? 'เริ่มตรวจแล้ว ลบไม่ได้' : ''">
                  <td v-if="canDelete" class="text-center py-2">
                    <input type="checkbox" class="disabled:opacity-40 disabled:cursor-not-allowed" v-model="item.selected"
                      :disabled="item.started" :aria-label="item.started ? 'เริ่มตรวจแล้ว ลบไม่ได้' : 'เลือกเพื่อลบ'" />
                  </td>

                  <td class="text-center py-2">{{ pageStart + index + 1 }}</td>

                  <td class="text-center py-2">
                    {{ item.detail?.plate_no || "-" }}
                  </td>

                  <td class="text-center py-2">
                    {{ item.detail?.brand || "-" }}
                  </td>

                  <td class="text-center py-2">
                    {{ item.detail?.model || "-" }}
                  </td>

                  <td class="text-center py-2">
                    {{ getVehicleAge(item.detail?.first_use_date) }}
                  </td>

                  <td class="text-center py-2">
                    {{ item.lastCheckYear || "-" }}
                  </td>

                  <td class="text-center py-2 whitespace-nowrap">
                    <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs text-navy whitespace-nowrap" :style="pillStyle(item.statusid)">
                      <span class="w-2 h-2 rounded-full" :style="{ backgroundColor: statusColor(item.statusid) }"></span>
                      {{ item.status_name || "-" }}
                    </span>
                    <span v-if="canDelete && item.started" class="block mt-0.5 text-xs text-slate-500">ลบไม่ได้</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <TablePager :page="page" :page-count="pageCount" :total-rows="rowCount"
            :page-size="perPage" v-model:size-choice="pageSize" @update:page="goPage" />
        </div>
      </div>
    </div>

    <!-- มือถือ: ปุ่มติดล่างจอ ไม่ต้องเลื่อนหาท้ายรายการ / แท็บเล็ตขึ้นไป: อยู่ใต้กล่องเหมือนเดิม -->
    <div class="fixed md:static inset-x-0 bottom-0 z-20 flex justify-center gap-2 bg-white md:bg-transparent border-t md:border-0 border-line px-4 py-3 md:p-0 shadow-[0_-4px_12px_rgba(11,42,91,0.08)] md:shadow-none">
      <button v-if="canDelete" @click="deleteSelected"
        class="flex-1 md:flex-none min-h-[40px] bg-red-600 border border-red-600 text-white hover:bg-red-700 font-medium px-4 py-1.5 lg:py-2 focus:outline-none rounded-lg transition-colors">
        ลบยานพาหนะ ({{ selectedCount }} คัน)
      </button>

      <!-- คนที่ลบไม่ได้ หน้านี้เป็นแค่หน้าดูรายการ ปุ่มนี้จึงเป็นแค่ "กลับ" -->
      <router-link to="/create-form"
        class="flex-1 md:flex-none min-h-[40px] inline-flex items-center justify-center bg-navy hover:bg-navy-deep text-white font-medium px-4 py-1.5 lg:py-2 focus:outline-none rounded-lg transition-colors">
        <template v-if="canDelete">ยืนยัน</template>
        <template v-else>&larr; กลับ</template>
      </router-link>
    </div>
  </div>
</template>

<script>
import Swal, { SWAL_DANGER, swalSummary } from "@/utils/swal";
import api from "@/services/api";
import { statusColor } from "@/utils/statusPalette";
import TablePager from "@/components/TablePager.vue";
import { tablePaging } from "@/utils/tablePaging";

export default {
  name: "CreateFormEdit",
  components: { TablePager },
  mixins: [tablePaging({ rows: "filteredVehicles", resetOn: ["searchKeyword"] })],

  data() {
    return {
      vehicles: [],
      searchKeyword: "",
      currentThaiYear: new Date().getFullYear() + 543,
      // ข้อความแถบแดงสำหรับคนที่ลบแผนไม่ได้ (ดึงจากหลังบ้าน) ค่าเริ่มต้นใช้ตอนดึงไม่สำเร็จ
      deleteNotice: "บัญชีผู้ใช้งานไม่สามารถลบแผนการตรวจสภาพได้",
    };
  },

  created() {
    this.fetchData();
    if (!this.canDelete) this.fetchDeleteNotice();
  },

  computed: {
    // ลบแผนได้เฉพาะ superadmin ใช้ซ่อน/แสดงส่วนที่เกี่ยวกับการลบ
    // (แค่หน้าตา ด่านจริงอยู่ที่หลังบ้าน planController.deleteSelectedPlans)
    canDelete() {
      return this.$store.state.user?.role === "superadmin";
    },

    receivedOrg() {
      return this.$route.query.org;
    },

    // ตัวย่อฝ่ายที่หน้าแผนการตรวจ (CreateForm) ส่งมาทาง URL ใช้แสดงที่หัวข้อเท่านั้น
    // การดึงข้อมูลและสิทธิ์ยึดรหัสฝ่าย (org) ไม่ใช้ค่านี้
    receivedOrgAbbr() {
      return this.$route.query.orgabbr;
    },

    receivedYear() {
      return this.$route.query.year;
    },

    // จำนวนคันที่ติ๊กไว้ทุกหน้า (แสดงเหนือรายการ และในปุ่มลบ)
    selectedCount() {
      return this.vehicles.filter((item) => item.selected).length;
    },

    // จำนวนคันที่เริ่มตรวจแล้ว (มีรอบตรวจแล้ว) ลบออกจากแผนไม่ได้
    startedCount() {
      return this.vehicles.filter((item) => item.started).length;
    },

    filteredVehicles() {
      const keyword = this.searchKeyword.toLowerCase().trim();

      return this.vehicles
        .filter((item) => {
          const plateNo = item.detail?.plate_no?.toLowerCase() || "";
          const brand = item.detail?.brand?.toLowerCase() || "";
          const model = item.detail?.model?.toLowerCase() || "";

          return (
            plateNo.includes(keyword) ||
            brand.includes(keyword) ||
            model.includes(keyword)
          );
        })
        .sort((a, b) => {
          const plateA = a.detail?.plate_no || "";
          const plateB = b.detail?.plate_no || "";
          return plateA.localeCompare(plateB, "th");
        });
    },
  },

  methods: {
    async fetchData() {
      try {
        const response = await api.get("/plan/data/vehicles", {
          params: {
            year: this.receivedYear,
            orgid: this.receivedOrg,
          },
        });

        this.vehicles = response.data.map((item) => ({
          ...item,
          selected: false,
        }));
      } catch (error) {
        console.error("Error fetching vehicles:", error);
        this.notify("error", "ดึงข้อมูลยานพาหนะไม่สำเร็จ", "กรุณาลองใหม่อีกครั้ง");
      }
    },

    async fetchDeleteNotice() {
      try {
        const res = await api.get("/plan/delete-permission");
        if (res.data?.message) this.deleteNotice = res.data.message;
      } catch (error) {
        console.error("Error fetching delete permission:", error);
      }
    },

    statusColor,

    // ป้ายสถานะแบบเม็ดยา สีเดียวกับหน้าบันทึกข้อมูลและแดชบอร์ด
    pillStyle(statusid) {
      const c = statusColor(statusid);
      return { backgroundColor: `${c}1f`, borderColor: `${c}66` };
    },

    // คำนวณอายุการใช้งานจาก first_use_date (format: YYYY-MM-DD ค.ศ.)
    getVehicleAge(firstUseDate) {
      if (!firstUseDate) return "-";

      const date = new Date(firstUseDate);
      if (Number.isNaN(date.getTime())) return "-";

      // แปลง ค.ศ. เป็น พ.ศ. แล้วหาผลต่าง
      const useYear = date.getFullYear() + 543;
      const age = this.currentThaiYear - useYear;

      return age >= 100 || age < 0 ? "-" : age;
    },

    // ข้อความแจ้งผลของการลบแผน ใช้ sweetalert2 ทั้งหมด ไม่ใช้ alert() ของเบราว์เซอร์
    notify(icon, title, text = "") {
      return Swal.fire({ icon, title, text, confirmButtonText: "ตกลง" });
    },

    async deleteSelected() {
      // ปุ่มซ่อนอยู่แล้วสำหรับคนที่ลบไม่ได้ กันไว้อีกชั้นเผื่อถูกเรียกทางอื่น
      if (!this.canDelete) {
        this.notify("error", "ลบแผนไม่ได้", this.deleteNotice);
        return;
      }
      try {
        const selectedVehicles = this.vehicles.filter(
          (item) => item.selected,
        );

        const planIds = selectedVehicles.map((item) => item.id);

        if (planIds.length === 0) {
          this.notify("warning", "กรุณาเลือกยานพาหนะที่ต้องการลบ");
          return;
        }

        // (เดิมเช็ก "แผนของฝ่ายอื่น" ตรงนี้ ตอนนี้ลบได้เฉพาะ superadmin ซึ่งลบได้ทุกฝ่าย จึงตัดออก)

        // ถามยืนยันก่อนลบ บอกทะเบียนให้ทวนว่าเลือกถูกคัน (เกิน 5 คันบอกจำนวนที่เหลือ)
        const plates = selectedVehicles.map((item) => item.detail?.plate_no || "ไม่มีทะเบียน");
        const shown = { list: plates.slice(0, 5), more: plates.length > 5 ? `และอีก ${plates.length - 5} คัน` : "" };
        const confirm = await Swal.fire({
          icon: "warning",
          title: `ลบออกจากแผน ${planIds.length} คัน?`,
          html: swalSummary({ rows: [{ label: "ทะเบียน", value: shown }] }),
          showCancelButton: true,
          customClass: SWAL_DANGER,
          confirmButtonText: "ลบ",
        });
        if (!confirm.isConfirmed) return;

        const response = await api.delete("/plan/delete-selected", {
          params: {
            id: planIds,
          },
        });

        if (response.status === 200) {
          this.vehicles = this.vehicles.filter((item) => !item.selected);
          this.notify("success", "ลบแผนเรียบร้อย", `ลบยานพาหนะออกจากแผนแล้ว จำนวน ${planIds.length} รายการ`);
        }
      } catch (error) {
        console.error("Error deleting vehicles:", error);
        if (error.response?.status === 403) {
          this.notify("error", "ลบแผนไม่ได้", error.response.data?.message || this.deleteNotice);
        } else if (error.response?.status === 409) {
          // มีคนกดเริ่มตรวจระหว่างที่เปิดหน้านี้ค้างไว้ โหลดสถานะล่าสุดให้เห็นว่าคันไหน
          await this.notify("error", "ลบแผนไม่ได้", error.response.data?.message || "มีแผนที่เริ่มตรวจแล้ว");
          await this.fetchData();
        } else {
          this.notify("error", "ลบแผนไม่สำเร็จ", "เกิดข้อผิดพลาดในการลบข้อมูล");
        }
      }
    },
  },
};
</script>

<style scoped></style>
