<script>
import api from "@/services/api";

export default {
  name: "CreateFormSelect",

  data() {
    return {
      // กำหนด machines, selectedMachine เป็นอาร์เรย์เตรียมเอาข้อมูลยัดเข้าไป
      machines: [],
      selectedMachines: [],
      searchmachines: "",
      currentYear: new Date().getFullYear() + 543,
      currentPage: 1,
      pageSize: 25,
    };
  },

  created() {
    this.fetchMarchine();
  },

  computed: {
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

    // กรณีมีการค้นหาชื่อเครื่องจักร
    filterMachines() {
      const keyword = this.searchmachines.toLowerCase().trim();

      return this.machines
        .filter((machine) => {
          const egatid = machine.egatid?.toLowerCase() || "";
          const newdept = machine.newdept?.toLowerCase() || "";

          return egatid.includes(keyword) || newdept.includes(keyword);
        })
        .sort((a, b) => a.egatid.localeCompare(b.egatid));
    },

    totalPages() {
      return Math.ceil(this.filterMachines.length / this.pageSize) || 1;
    },

    paginatedMachines() {
      const start = (this.currentPage - 1) * this.pageSize;
      const end = this.currentPage * this.pageSize;

      return this.filterMachines.slice(start, end);
    },

    // ถ้าตรวจเจอ all เป็น true จะทำให้ showAllMachine เป็น true ด้วย(แสดงรายการเครื่องจักรของปีที่เลือกทั้งหมด)
    // ถ้าตรวจไม่เจอ all เป็น true(จะไม่แนบมาหรือค่าเป็นอย่างอื่น) showAllMachine จะเป็น false
    showAllMachine() {
      return this.$route.query.all === "true";
    },
  },

  watch: {
    searchmachines() {
      this.currentPage = 1;
    },
  },

  methods: {
    async fetchMarchine() {
      try {
        let response;

        // ดึงเครื่องจักร "ทั้งหมด" ในปีที่เลือก
        if (this.showAllMachine) {
          response = await api.get(`/machine/available/${this.receivedYear}`);
        } 
        // ดึงเครืองจักรตาม" ฝ่ายและปี" ที่เลือก
        else {
          response = await api.get(
            `/machine/dept/${this.receivedOrg.newdept}/${this.receivedYear}`,
          );
        }

        // ยัดข้อมูลที่ backend response กลับมาให้ใส่อาร์เรย์ machines(เรากำหนดไว้ด้านบนแล้ว)
        this.machines = response.data;
        this.selectedMachines = [];
        this.currentPage = 1;
      } catch (error) {
        console.error("Error fetching machine data:", error);
        this.machines = [];
      }
    },

    // ฟังก์ชันที่เอาไว้ดึงอายุการใช้งานเครื่องจักร มีการแปลง format ด้วย
    getMachineAge(recvdd) {
      if (!recvdd || typeof recvdd !== "string") return "-";

      const parts = recvdd.split("/");
      if (parts.length !== 3) return "-";

      const year = parseInt(parts[2], 10);
      if (Number.isNaN(year)) return "-";

      const age = this.currentYear - year;

      return age >= 100 || age < 0 ? "-" : age;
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

    // เมื่อกดปุ่ม "Submit"
    async handleSubmit() {
      if (this.selectedMachines.length === 0) {
        alert("กรุณาเลือกเครื่องจักรกลอย่างน้อย 1 รายการ");
        return;
      }

      // เพิ่มข้อมูลลงตาราง โดยแนบพารามิเตอร์ดังนี้
      try {
        const response = await api.post("/machine/addplan", {
          machineIds: this.selectedMachines,
          year: this.receivedYear,
          org: this.receivedOrg.costctr,
        });


        alert(
          `เพิ่มเครื่องจักรกลเรียบร้อยแล้ว จำนวน ${response.data.added} รายการ`,
        );

        this.$router.push({
          name: "CreateForm",
        });
      } catch (error) {
        console.error(error);

        if (error.response?.status === 409) {
          alert("เครื่องจักรกลที่เลือกถูกสร้างแผนแล้วทั้งหมด");
          this.fetchMarchine();
          return;
        }

        alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล");
      }
    },
  },
};
</script>

<style scoped>
.pagination {
  margin-top: 10px;
}

.pagination button {
  margin: 0 5px;
}

.error {
  color: red;
  font-size: 12px;
}
</style>


<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="text-left">
        <router-link
          to="/create-form"
          class="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-lg"
        >
          Back
        </router-link>
      </div>

      <div v-if="machines.length > 0">
        <div class="bg-white shadow-md rounded my-6 p-4">
          <h1 class="text-green-800 text-3xl font-bold mb-2">
            เพิ่มเครื่องจักรกล
            {{
              showAllMachine
                ? "ทุกหน่วยงาน"
                : `หน่วยงาน ${receivedOrg?.newdept}`
            }}
          </h1>

          <h1 class="text-green-800 text-3xl font-bold mb-2">
            ปี {{ receivedYear }}
          </h1>

          <!--เอาค่าที่ค้นหาในช่องค้นหายัดเข้าตัวแปร searchmachines ที่กำหนดไว้ด้านบน-->
          <!--searchmachines จะถูกนำไป filter ข้อมูลต่อไป-->
          <input
            v-model="searchmachines"
            id="SearchCar"
            placeholder="ค้นหาเครื่องจักรกล"
            class="border text-center rounded py-2 px-4 mb-4"
          />

          <!--การกำหนด @submit.prevent="handleSubmit" ที่ form-->
          <!--หมายความว่าหากมีการกดปุ่มเกิดขึ้นที่ form นี้ ให้เรียกการทำงานของ handleSubmit-->
          <form @submit.prevent="handleSubmit">
            <div class="overflow-x-auto">
              <table class="min-w-full bg-white">
                <thead class="bg-orange-300 text-white">
                  <tr>
                    <th class="w-1/12 text-center py-2">เลือก</th>
                    <th class="w-3/12 text-center py-2">
                      หมายเลขเครื่องจักรกล
                    </th>
                    <th class="w-3/12 text-center py-2">หน่วยงาน</th>
                    <th class="w-3/12 text-center py-2">อายุการใช้งาน (ปี)</th>
                    <th class="w-2/12 text-center py-2">ตรวจปีล่าสุด</th>
                  </tr>
                </thead>

                <tbody>
                  <tr v-if="paginatedMachines.length === 0">
                    <td colspan="5" class="text-center py-4 text-gray-500">
                      ไม่พบข้อมูล
                    </td>
                  </tr>

                  <!--วนลูปสร้างรายการเครื่องจักรที่ดึงมาได้-->
                  <!--กำหนดตัวแปร "machine" เอาไว้วนลูปข้อมูลทีละรายการ-->
                  <tr
                    v-for="machine in paginatedMachines"
                    :key="machine.egatid"
                    class="even:bg-gray-100"
                  >
                    <td class="text-center py-2">
                      <input
                        type="checkbox"
                        v-model="selectedMachines"
                        :value="machine.egatid"
                      />
                    </td>

                    <td class="text-center py-2">{{ machine.egatid }}</td>
                    <td class="text-center py-2">{{ machine.newdept }}</td>

                    <td class="text-center py-2">
                      {{ getMachineAge(machine.recvdd) }}
                    </td>

                    <td class="text-center py-2">
                      {{ machine.lastCheckYear || "-" }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!--กรณีมีข้อมูล จะเกิดหน้ารายการของข้อมูลตามมา-->
            <!--paginatedMachines แทนหน้าของรายการข้อมูล-->
            <div v-if="paginatedMachines.length !== 0" class="pagination">
              <button
                type="button"
                @click="prevPage"
                :disabled="currentPage === 1"
              >
                Previous
              </button>

              <span>Page {{ currentPage }} of {{ totalPages }}</span>

              <button
                type="button"
                @click="nextPage"
                :disabled="currentPage === totalPages"
              >
                Next
              </button>
            </div>

            <button
              v-if="paginatedMachines.length !== 0"
              type="submit"
              class="inline-block bg-green-500 hover:bg-green-600 text-white px-4 py-2 focus:outline-none rounded-lg"
            >
              Submit
            </button>
          </form>
        </div>
      </div>

      <div v-else>
        <h1 class="text-green-800 text-3xl font-bold mb-2">
          เครื่องจักรกลหน่วยงาน {{ receivedOrg?.newdept }} ถูกสร้างแผนครบแล้ว
        </h1>
      </div>
    </div>
  </div>
</template>

