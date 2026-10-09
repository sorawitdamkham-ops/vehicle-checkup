<script>
import api from "@/services/api";

export default {
  name: "CreateFormEdit",

  data() {
    return {
      machines: [],
      searchmachines: "",
    };
  },

  created() {
    this.fetchData();
  },

  computed: {
    receivedOrg() {
      return this.$route.query.org;
    },

    receivedOrgName() {
      return this.$route.query.orgname;
    },

    receivedYear() {
      return this.$route.query.year;
    },

    filterMachines() {
      const keyword = this.searchmachines.toLowerCase().trim();

      return this.machines
        .filter((machine) => {
          const machineid = machine.machineid?.toLowerCase() || "";
          const newdept = machine.detail?.newdept?.toLowerCase() || "";

          return machineid.includes(keyword) || newdept.includes(keyword);
        })
        .sort((a, b) => {
          const machineA = a.machineid || "";
          const machineB = b.machineid || "";
          return machineA.localeCompare(machineB);
        });
    },
  },

  methods: {
    async fetchData() {
      try {
        const response = await api.get("/plan/data/machine", {
          params: {
            year: this.receivedYear,
            orgid: this.receivedOrg,
          },
        });

        this.machines = response.data.map((machine) => ({
          ...machine,
          selected: false,
        }));
      } catch (error) {
        console.error("Error fetching machines:", error);
        alert("Error fetching machine data. Please try again later.");
      }
    },

    getMachineAge(recvdd) {
      if (!recvdd || typeof recvdd !== "string") return "-";

      const parts = recvdd.split("/");
      if (parts.length !== 3) return "-";

      const buddhistYear = parseInt(parts[2], 10);
      if (Number.isNaN(buddhistYear)) return "-";

      const currentThaiYear = new Date().getFullYear() + 543;
      const age = currentThaiYear - buddhistYear;

      if (age < 0 || age >= 100) return "-";

      return age;
    },

    async deleteSelected() {
      try {
        const selectedMachines = this.machines.filter(
          (machine) => machine.selected,
        );

        const planIds = selectedMachines.map((machine) => machine.id);

        if (planIds.length === 0) {
          alert("กรุณาเลือกเครื่องจักรกลที่ต้องการลบ");
          return;
        }

        const response = await api.delete("/plan/delete-machines", {
          params: {
            id: planIds,
          },
        });

        if (response.status === 200) {
          this.machines = this.machines.filter((machine) => !machine.selected);
          alert("ดำเนินการลบข้อมูลแล้ว");
        }
      } catch (error) {
        console.error("Error deleting machines:", error);
        alert("ไม่สามารถลบข้อมูลได้");
      }
    },
  },
};
</script>

<style scoped></style>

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

      <div class="bg-white shadow-md rounded my-6 p-4">
        <h1 class="text-green-800 text-3xl font-bold mb-2">
          แก้ไขเครื่องจักรกลหน่วยงาน {{ receivedOrgName }} ปี {{ receivedYear }}
        </h1>

        <input
          v-model="searchmachines"
          type="text"
          placeholder="ค้นหาเครื่องจักรกล"
          class="border rounded text-center py-2 px-4 mb-4"
        />

        <div class="overflow-x-auto">
          <table class="min-w-full bg-white">
            <thead class="bg-orange-300 text-white">
              <tr>
                <th class="w-1/12 text-center py-2">เลือก</th>
                <th class="w-1/12 text-center py-2">ลำดับ</th>
                <th class="w-3/12 text-center py-2">หมายเลขเครื่องจักรกล</th>
                <th class="w-3/12 text-center py-2">อายุการใช้งาน (ปี)</th>
                <th class="w-2/12 text-center py-2">ตรวจปีล่าสุด</th>
              </tr>
            </thead>

            <tbody>
              <tr v-if="filterMachines.length === 0">
                <td colspan="5" class="text-center py-4 text-gray-500">
                  ไม่พบข้อมูล
                </td>
              </tr>

              <tr
                v-for="(item, index) in filterMachines"
                :key="item.id"
                class="even:bg-gray-100"
              >
                <td class="text-center py-2">
                  <input type="checkbox" v-model="item.selected" />
                </td>

                <td class="text-center py-2">{{ index + 1 }}</td>

                <td class="text-center py-2">
                  {{ item.machineid || "-" }}
                </td>

                <td class="text-center py-2">
                  {{ getMachineAge(item.detail?.recvdd) }}
                </td>

                <td class="text-center py-2">
                  {{ item.lastCheckYear || "-" }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="flex justify-center gap-2">
      <button
        @click="deleteSelected"
        class="bg-red-500 text-white px-4 py-2 hover:bg-red-600 focus:outline-none rounded-lg"
      >
        ลบเครื่องจักร
      </button>

      <router-link
        to="/create-form"
        class="bg-green-500 text-white px-4 py-2 hover:bg-green-600 focus:outline-none rounded-lg"
      >
        ยืนยัน
      </router-link>
    </div>
  </div>
</template>


