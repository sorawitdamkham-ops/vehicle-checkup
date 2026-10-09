<!--หน้า "บันทึกข้อมูล" -->
<!--มีหน้าที่แสดงรายการตรวจตามเมนูต่างๆ(รอตรวจ กำลังตรวจ บันทึกผล เสร็จสิ้น ทั้งหมด) แบ่งแยกตามสถานะเท่านั้น-->
<!--กรองตามสถานะ(status)ของรายการตรวจ-->

<script>
import Swal from "sweetalert2";
import api from "@/services/api";
import { generatePdf } from "@/utils/pdfGenerator";
import { getPlanYears } from "@/utils/yearOptions";

export default {
  name: "SaveData",

  // กำหนดตัวแปรของข้อมูลให้ computed จำไว้
  data() {
    // ตัวแปรพวกนี้จะนำไปผูกกับ v-model หรือ @click 
    // ของ input หรือถูกประกาศเป็นอาร์เรย์เอาไว้รับข้อมูลดิบจาก backend
    return {
      activeTab: "รอตรวจ",
      machines: [],
      inspection_id: "",
      searchmachines: "",
      years: [],
      forms: [],
      loading: true,
    };
  },

  // ทำงานครั้งเดียวหน้าเว็บเปิด
  async created() {
    await this.fetchYears();
    await this.fetchForms();

    if (this.selectedYear) {
      await this.fetchMachine();
    } else {
      this.loading = false;
    }
  },

  // ทำงานใหม่ทุกครั้งเมื่อข้อมูลใน state(ที่กำหนดไว้ data() หรือ store)มีการเปลี่ยนแปลง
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

        this.fetchMachine();
      },
    },

    filteredItems() {
      let filtered = [];

      // ถ้ากดปุ่มทั้งหมด ให้แสดงรายการทั้งหมดเลยไม่ว่าจะสถานะใดก็ตาม(plan ทั้งหมด)
      if (this.activeTab === "ทั้งหมด") {
        filtered = this.machines;
        // ถ้ากดปุ่มบันทึกผล ให้แสดงรายการที่เป็นสถานะ บันทึกผล,ผู้ตรวจลงนาม,หน่วยงานลงนาม เท่านั้น
      } else if (this.activeTab === "บันทึกผล") {
        filtered = this.machines.filter(
          (item) =>
            item.status?.status === "บันทึกผล" ||
            item.status?.status === "ผู้ตรวจลงนาม" ||
            item.status?.status === "หน่วยงานลงนาม",
        );
      } else {
        filtered = this.machines.filter(
          (item) => item.status?.status === this.activeTab,
        );
      }

      if (this.searchmachines.trim() !== "") {
        const searchQuery = this.searchmachines.toLowerCase().trim();

        filtered = filtered.filter((item) => {
          const machineid = item.machineid?.toLowerCase() || "";
          const orgName = item.organization?.name?.toLowerCase() || "";
          const budgetdesc = item.detail?.budgetdesc?.toLowerCase() || "";

          return (
            machineid.includes(searchQuery) ||
            orgName.includes(searchQuery) ||
            budgetdesc.includes(searchQuery)
          );
        });
      }

      return filtered.sort((a, b) => {
        const machineA = a.machineid || "";
        const machineB = b.machineid || "";

        return machineA.localeCompare(machineB);
      });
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

    // ดึงข้อมูล machines มาเก็บไว้ในตัวแปร this.machines (น่าจะมี status ติดมาด้วย)
    async fetchMachine() {
      try {
        if (!this.selectedYear) return;

        this.loading = true;

        const response = await api.get("/plan/machine", {
          params: {
            year: this.selectedYear,
          },
        });

        this.machines = response.data || [];
      } catch (error) {
        console.error("Error fetching machine data:", error);
        this.machines = [];
      } finally {
        this.loading = false;
      }
    },

    // ดึงข้อมูลแบบฟอร์มมาแล้วเก็บไว้ในตัวแปร this.forms
    async fetchForms() {
      try {
        const response = await api.get("/form");
        this.forms = response.data || [];
      } catch (error) {
        console.error("Error fetching forms:", error);
        this.forms = [];
      }
    },

    // ไม่เขียนใน computed เพราะมีการรับพารามิเตอร์มาด้วย
    async updateForm(item) {
      try {
        if (!item?.detail?.form?.id) {
          alert("ไม่พบข้อมูลแบบฟอร์ม");
          return;
        }

        await api.put(`/machine/updateform/${item.machineid}`, {
          form_id: item.detail.form.id,
        });

        const selectedForm = this.forms.find(
          (form) => form.id === item.detail.form.id,
        );

        if (selectedForm) {
          item.detail.form = {
            ...item.detail.form,
            ...selectedForm,
          };
        }

        alert("อัปเดทแบบฟอร์มเรียบร้อย");
      } catch (error) {
        console.error("Error updating form:", error);
        alert("ไม่สามารถอัปเดทแบบฟอร์มได้");
      }
    },

    async createinspection(machineid, statusid, plan_id, form_id) {
      if (!form_id) {
        alert("ไม่พบข้อมูลแบบฟอร์ม");
        return;
      }

      Swal.fire({
        title: "ต้องการสร้างแบบฟอร์ม <br> การตรวจสภาพ หรือไม่?",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
        confirmButtonText: "ตกลง",
        cancelButtonText: "ยกเลิก",
      }).then(async (result) => {
        if (result.isConfirmed) {
          try {
            const inspection_id = await this.inspectioncreate(plan_id);

            await this.createForm(form_id, inspection_id);
            await this.updateStatus(plan_id, statusid);

            Swal.fire(
              "ดำเนินการสร้างแบบฟอร์ม <br> การตรวจสภาพแล้ว",
              "",
              "success",
            ).then(async () => {
              await this.fetchMachine();
            });
          } catch (error) {
            console.error("Error creating inspection:", error);
            Swal.fire("เกิดข้อผิดพลาด", "ไม่สามารถสร้างแบบฟอร์มได้", "error");
          }
        } else if (result.dismiss === Swal.DismissReason.cancel) {
          Swal.fire("ยกเลิกแบบฟอร์มการตรวจ", "", "error");
        }
      });
    },

    viewinpection(machineid, inspection_id) {
      this.$router.push({
        name: "SaveDataCheckup",
        query: {
          machineid,
          inspectionid: inspection_id,
          year: this.selectedYear,
        },
      });
    },

    viewhistory(machineid) {
      this.$router.push({
        name: "SaveDataHistory",
        query: {
          machineid,
          year: this.selectedYear,
        },
      });
    },

    // รับพารามิเตอร์เป็น item.status?.status เพื่อคืนค่าสีของแต่ละ status กลับไป
    statusColor(status) {
      switch (status) {
        case "รอตรวจ":
          return "bg-red-400";
        case "กำลังตรวจ":
          return "bg-orange-400";
        case "บันทึกผล":
        case "ผู้ตรวจลงนาม":
        case "หน่วยงานลงนาม":
          return "bg-yellow-400";
        default:
          return "bg-green-400";
      }
    },

    async updateStatus(planid, statusid) {
      try {
        await api.put(`/plan/updatestatus/${planid}`, {
          statusid,
        });
      } catch (error) {
        console.error("Error updating status:", error);
        throw new Error("Failed to update the status in the database");
      }
    },

    async inspectioncreate(plan_id) {
      try {
        const response = await api.post("/inspection/create", {
          plan_id,
        });

        return response.data.inspection_id;
      } catch (error) {
        console.error("Error creating inspection:", error);
        throw new Error("Failed to inspectioncreate");
      }
    },

    async createForm(form_id, inspection_id) {
      try {
        const itemdata = await api.get(`/inspection/item/${form_id}`);

        for (const item of itemdata.data) {
          await api.post("/inspection/form/create", {
            inspection_id,
            item_id: item.item_id,
          });
        }

        // เพิ่มบรรทัดนี้: สร้างแถว chk_inspecsubdetails ให้ครบทุก detail ที่เพิ่งสร้างไป
        await api.post("/inspection/subitem/create", {
          inspection_id,
        });

      } catch (error) {
        console.error("Error creating form details:", error);
        throw new Error("Failed to Create Form");
      }
    },

    async handleGeneratePdf(machineId, inspection_id, typemachine) {
      try {
        if (!machineId || !inspection_id || !typemachine) {
          alert("ไม่พบข้อมูลสำหรับสร้าง PDF");
          return;
        }

        await generatePdf(machineId, inspection_id, typemachine);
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
          บันทึกผลการตรวจสภาพเครื่องจักรกล
          <span v-if="selectedYear">ปี {{ selectedYear }}</span>
        </h1>

        <input v-model="searchmachines" list="carNumOption" id="SearchCar" placeholder="ค้นหาเครื่องจักรกล"
          class="border text-center rounded py-2 px-4 mb-4" />

        <div class="flex flex-wrap gap-2 mb-4">
          <button class="bg-orange-300 text-white px-3 py-2 rounded text-sm md:text-base"
            :class="{ 'bg-orange-500': activeTab === 'รอตรวจ' }" @click="activeTab = 'รอตรวจ'">
            รอตรวจ
          </button>

          <button class="bg-orange-300 text-white px-3 py-2 rounded text-sm md:text-base"
            :class="{ 'bg-orange-500': activeTab === 'กำลังตรวจ' }" @click="activeTab = 'กำลังตรวจ'">
            กำลังตรวจ
          </button>

          <button class="bg-orange-300 text-white px-3 py-2 rounded text-sm md:text-base"
            :class="{ 'bg-orange-500': activeTab === 'บันทึกผล' }" @click="activeTab = 'บันทึกผล'">
            บันทึกผล
          </button>

          <button class="bg-orange-300 text-white px-3 py-2 rounded text-sm md:text-base"
            :class="{ 'bg-orange-500': activeTab === 'เสร็จสิ้น' }" @click="activeTab = 'เสร็จสิ้น'">
            เสร็จสิ้น
          </button>

          <button class="bg-orange-300 text-white px-3 py-2 rounded text-sm md:text-base"
            :class="{ 'bg-orange-500': activeTab === 'ทั้งหมด' }" @click="activeTab = 'ทั้งหมด'">
            ทั้งหมด
          </button>
        </div>

        <div class="overflow-x-auto">
          <table class="min-w-full bg-white">
            <thead class="bg-orange-300 text-white">
              <tr>
                <!--ลำดับกับหมายเลขเครื่องจักรกล จะแสดงให้ทุกปุ่ม-->
                <th class="w-1/12 text-center py-2">ลำดับ</th>
                <th class="w-2/12 text-center py-2">หมายเลขเครื่องจักรกล</th>

                <!--เขียนเงื่อนไขการแสดงหัวข้อในแต่ละปุ่ม-->
                <th v-if="activeTab === 'ทั้งหมด' || activeTab === 'รอตรวจ'" class="w-2/12 text-center py-2">
                  ชื่อเครื่องจักรกล
                </th>

                <th class="w-1/12 text-center py-2">หน่วยงาน</th>

                <th v-if="activeTab === 'รอตรวจ'" class="w-1/12 text-center py-2">
                  แบบฟอร์ม
                </th>

                <th class="w-2/12 text-center py-2">สถานะ</th>

                <th v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ'" class="w-2/12 text-center py-2">
                  วันที่ตรวจ
                </th>

                <th v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ'" class="w-2/12 text-center py-2">
                  ผลการตรวจสภาพ
                </th>

                <th v-if="activeTab === 'รอตรวจ' || activeTab === 'กำลังตรวจ'" class="w-3/12 text-center py-2">
                  การดำเนินการ
                </th>
              </tr>
            </thead>

            <tbody>
              <tr v-if="loading">
                <td colspan="8" class="text-center py-4 text-gray-500">
                  กำลังโหลดข้อมูล...
                </td>
              </tr>

              <tr v-else-if="filteredItems.length === 0">
                <td colspan="8" class="text-center py-4 text-gray-500">
                  ไม่พบข้อมูล
                </td>
              </tr>

              <tr v-else v-for="(item, index) in filteredItems" :key="item.id" class="even:bg-gray-100">
                <td class="text-center py-2">{{ index + 1 }}</td>

                <td class="text-center py-2">{{ item.machineid }}</td>

                <!--ชื่อเครื่องจักรกล-->
                <td v-if="activeTab === 'ทั้งหมด' || activeTab === 'รอตรวจ'" class="text-center py-2">
                  {{ item.detail?.budgetdesc || "-" }}
                </td>

                <td class="text-center py-2">
                  {{ item.organization?.name || "-" }}
                </td>

                <td v-if="activeTab === 'รอตรวจ'" class="text-center py-2">
                  <select v-if="item.detail && item.detail.form" v-model="item.detail.form.id"
                    @change="updateForm(item)" class="border rounded px-2 py-1 w-full min-w-[180px] text-sm">
                    <option v-for="form in forms" :key="form.id" :value="form.id">
                      {{ form.form_type }} - {{ form.form_title }}
                    </option>
                  </select>

                  <span v-else>-</span>
                </td>

                <!--มีสีพร้อมชื่อสเตตัสติดไปพร้อมกัน-->
                <td class="text-center py-2">
                  <span :class="statusColor(item.status?.status)" class="inline-block w-3 h-3 rounded-full mr-2"></span>
                  {{ item.status?.status || "-" }}
                </td>

                <td v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ'" class="text-center py-2">
                  {{
                    item.inspections?.[0]?.inspection_date
                      ? new Date(
                        item.inspections[0].inspection_date,
                      ).toLocaleDateString("th-TH", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "2-digit",
                      })
                      : "-"
                  }}
                </td>

                <td v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ'" class="text-center py-2">
                  <div class="flex justify-center items-center">
                    <button style="margin-right: 10px" v-if="item.inspections?.[0]?.inspection_id" @click="
                      viewinpection(
                        item.machineid,
                        item.inspections[0].inspection_id,
                      )
                      " type="button">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5"
                        stroke="currentColor" class="size-6">
                        <path stroke-linecap="round" stroke-linejoin="round"
                          d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
                      </svg>
                    </button>

                    <button v-if="
                      item.inspections?.[0]?.inspection_id &&
                      item.detail?.form?.form_type
                    " type="button" @click="
                      handleGeneratePdf(
                        item.machineid,
                        item.inspections[0].inspection_id,
                        item.detail.form.form_type,
                      )
                      ">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5"
                        stroke="currentColor" class="size-6">
                        <path stroke-linecap="round" stroke-linejoin="round"
                          d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                      </svg>
                    </button>

                    <span v-if="!item.inspections?.[0]?.inspection_id">-</span>
                  </div>
                </td>

                <!--เมื่อกดปุ่มเริ่มตรวจ จะเรียกใช้ createinspection พร้อมอัพเดทสถานะ-->
                <td v-if="activeTab === 'รอตรวจ'" class="text-center py-2">
                  <button @click="
                    createinspection(
                      item.machineid,
                      2,
                      item.id,
                      item.detail?.form?.form_type,
                    )
                    " class="inline-block bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-center">
                    เริ่มตรวจ
                  </button>

                  <button @click="viewhistory(item.machineid)"
                    class="inline-block bg-yellow-100 hover:bg-yellow-200 text-green-600 px-4 py-2 rounded-lg text-center">
                    ประวัติการตรวจ
                  </button>
                </td>

                <td v-if="activeTab === 'กำลังตรวจ'" class="text-center py-2">
                  <button v-if="item.inspections?.[0]?.inspection_id" @click="
                    viewinpection(
                      item.machineid,
                      item.inspections[0].inspection_id,
                    )
                    " class="inline-block bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-center">
                    บันทึกผลการตรวจสภาพ
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
