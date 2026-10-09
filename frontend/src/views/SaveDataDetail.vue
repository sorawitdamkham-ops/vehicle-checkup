<!--หน้าที่เปิดเมื่อกดอีโมจิแว่นขยายตอนกำลังให้คะแนนในคอลัมน์รายละเอียดย่อย-->

<script>
import api from "@/services/api";

export default {
  name: "Sign",
  components: {},
  data() {
    return {
      inspectionsubitems: [],
      selectedScores: [],
    };
  },
  created() {
    this.fetchinspectionsubitem();
  },
  computed: {
    receiveddetailid() {
      return this.$route.query.detailid;
    },
    receiveditem() {
      return this.$route.query.inspectionitems;
    },
  },
  methods: {
    goBack() {
      this.$router.go(-1);
    },
    goitemCond(index) {
      this.$router.push({
        name: "SaveDataCondition",
        query: { inspectionsubitems: this.inspectionsubitems[index].cond },
      });
    },
    async fetchinspectionsubitem() {
      try {
        const response = await api.get(
          `/inspection/subitem/${this.receiveditem}?detail_id=${this.receiveddetailid}`,
        );

        this.inspectionsubitems = response.data;
        this.selectedScores = this.inspectionsubitems.map((item) => {
          return item.subitems?.level_score ?? 0;
        });
      } catch (error) {
        console.error("Error fetching inspection data:", error);
      }
    },

    async updateSubInspection(index) {
      try {
        const subitemId = this.inspectionsubitems[index].subitem_id;
        const levelScore = parseInt(this.selectedScores[index]) || 0;
        const detailId = this.receiveddetailid;
        const response = await api.put(
          `/inspection/updatesubinspection/${subitemId}`,
          { level_score: levelScore, detail_id: detailId },
        );

      } catch (error) {
        console.error("Error updating subinspection:", error);
      }
    },
  },
};
</script>

<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="text-left">
        <button
          @click="goBack"
          class="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-lg"
        >
          ย้อนกลับ
        </button>
      </div>
      <div class="p-4 bg-white">
        <h2 class="text-2xl font-bold mb-4">รายละเอียดย่อย</h2>
        <div class="overflow-x-auto">
          <table class="min-w-full bg-white border-collapse">
            <thead>
              <tr class="bg-orange-500 text-white">
                <th class="py-2 px-4 border">รายละเอียด</th>
                <th class="py-2 px-4 border">เกณฑ์</th>
                <th class="py-2 px-4 border">ผลตรวจเครื่องจักรกล</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, index) in inspectionsubitems" :key="index">
                <td class="py-2 px-4 border">{{ item.subitem_name }}</td>
                <td class="py-2 px-4 border text-center">
                  <button @click="goitemCond(index)">
                    <span class="text-red-500">❗</span>
                  </button>
                </td>
                <td class="py-2 px-4 border">
                  <select
                    id="subitemScore"
                    v-model="selectedScores[index]"
                    class="w-full bg-white border border-gray-300 rounded-lg"
                    @change="updateSubInspection(index)"
                  >
                    <option value="5">ดีเยี่ยม</option>
                    <option value="4">ดี</option>
                    <option value="3">พอใช้</option>
                    <option value="2">ชำรุด</option>
                    <option value="1">ไม่สามารถซ่อมได้</option>
                    <option value="0">ไม่มีผลการตรวจสอบ</option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="text-sm text-gray-600 mt-2">
          <span class="text-red-500">❗</span>
          *เกณฑ์การประเมินผลตรวจสภาพเครื่องจักรกล กฟผ.
        </p>
        <button
          class="bg-green-500 hover:bg-green-600 text-white py-2 px-4 rounded-lg mt-4"
          @click="goBack()"
        >
          บันทึกผล
        </button>
      </div>
    </div>
  </div>
</template>


