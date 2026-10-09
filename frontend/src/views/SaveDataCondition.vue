<script>
import api from "@/services/api";

export default {
  name: "EvaluationCriteria",
  data() {
    return {
      inspectioncond: "",
    };
  },
  created() {
    this.fetchinspectioncond();
  },
  computed: {
    inspectionsubitem() {
      return this.$route.query.inspectionsubitems;
    },
  },
  methods: {
    goBack() {
      this.$router.go(-1);
    },
    async fetchinspectioncond() {
      try {
        const response = await api.get(
          `/inspection/cond/${this.inspectionsubitem}`,
        );
        this.inspectioncond = response.data;
      } catch (error) {
        console.error("Error fetching inspection data:", error);
      }
    },
    cond_level(cond_level) {
      switch (cond_level) {
        case 5:
          return `ดีเยี่ยม<br>(ร้อยละ: 100-80)`;
        case 4:
          return "ดี<br>(ร้อยละ: 79-60)";
        case 3:
          return "พอใช้<br>(ร้อยละ: 59-40)";
        case 2:
          return "ชำรุด<br>(ร้อยละ: 39-20)";
        case 1:
          return "ไม่สามารถซ่อมได้<br>(ร้อยละ: 19-0)";
        default:
          return "ไม่มีเกณฑ์";
      }
    },
    statusColor(cond_level) {
      switch (cond_level) {
        case 5:
          return "bg-green-700";
        case 4:
          return "bg-green-600";
        case 3:
          return "bg-green-500";
        case 2:
          return "bg-green-400";
        case 1:
          return "bg-green-300";
        default:
          return "bg-green-200";
      }
    },
  },
};
</script>

<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="p-4 bg-white">
        <div class="text-left">
          <button
            @click="goBack"
            class="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-lg"
          >
            ย้อนกลับ
          </button>
        </div>
        <h2 class="text-2xl font-bold mb-4">
          เกณฑ์การประเมินผลตรวจสภาพเครื่องจักรกล กฟผ.
        </h2>
        <tr v-for="item in inspectioncond" :key="item.cond_id">
          <td
            :class="statusColor(item.cond_level)"
            class="py-2 px-4 border"
            style="min-width: 150px"
          >
            <h3 class="font-bold" v-html="cond_level(item.cond_level)"></h3>
          </td>
          <td class="py-2 px-4 border">{{ item.cond_detail }}</td>
        </tr>
      </div>
    </div>
  </div>
</template>


