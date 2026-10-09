<!--หน้าหลังจากการกดปุ่ม"บันทึกการตรวจสภาพ"ที่เมนูกำลังตรวจ-->

<script>
import DetailCard from "@/components/DetailCard.vue";
import defaultImage from "@/assets/no_image.jpg";
import api from "@/services/api";

export default {
  name: "SaveData",
  components: { DetailCard },
  data() {
    return {
      api,
      machines: "",
      activeTab: "รอตรวจ",
      inspectiondate: "",
      defaultImageUrl: defaultImage,
      inspectionitems: [
        {
          detail_id: 1,
          summary_score: 0,
        },
      ],
      inspectionscore: "",
      inspectionresult: "",
      subtype: "",
      totalScore: 100,
      currentresult: "",
      mile: "",
      planid: "",
      general: "",
      summaryResult: "",
      uploadedFiles: "",
    };
  },
  computed: {
    
    // นี่ไม่ใช่การประกาศตัวแปร boolean
    // เป็นการประกาศฟังก์ชัน แค่ตัดคำว่า function ด้านหน้าออก
    // เป็นการบอกว่า ถ้าใครก็ตามที่เรียกใช้ฟังก์ชัน receivedmachineid() ให้ return ค่า machineid ให้ไป
    receivedmachineid() {
      return this.$route.query.machineid;
    },
    receivedinspectionid() {
      return this.$route.query.inspectionid;
    },
    filteredItems() {
      if (this.activeTab === "ทั้งหมด") {
        return this.items;
      }
      return this.items.filter((item) => item.status === this.activeTab);
    },
    imageUrl() {
      return `https://logistic.egat.co.th/app/vehicle/images/veh/${this.receivedmachineid}.jpg`;
    },
    machineAge() {
      if (!this.machines.recvdd) return null;

      const currentYear = new Date().getFullYear();
      const [day, month, yearBE] = this.machines.recvdd.split("/").map(Number);
      const gregorianYear = yearBE - 543;
      const recvddDate = new Date(gregorianYear, month - 1, day);
      const age = currentYear - recvddDate.getFullYear();

      return age;
    },
    totalSummaryScore() {
      const results = this.inspectionitems?.[0]?.result;

      if (!Array.isArray(results)) {
        return 0;
      }

      return results.reduce((sum, item) => {
        return sum + Number(item.score_received || 0);
      }, 0);
    },
  },
  async created() {
    this.fetchMachineDetail();
    this.fetchinspectionitem();
  },

  methods: {
    async fetchMachineDetail() {
      this.subtype = this.receivedmachineid.slice(0, 2);
      try {
        const response = await api.get(
          `/detail/machine/${this.receivedmachineid}`,
        );
        this.machines = response.data;
      } catch (error) {
        console.error("Error fetching machine data:", error);
      }
    },

    async fetchinspectionitem() {
      try {
        const response = await api.get(
          `/inspection/result/${this.receivedinspectionid}`,
        );

        this.inspectionitems = response.data;
        this.planid = this.inspectionitems[0].plan_id;
        this.mile = this.inspectionitems[0].mile;
        this.currentresult = this.inspectionitems[0].currentresult;
        this.general = this.inspectionitems[0].general;
        this.summaryResult = this.inspectionitems[0].summary_result;
        this.inspectiondate = this.inspectionitems[0].inspection_date;
      } catch (error) {
        console.error("Error fetching inspection data:", error);
      }
    },

    updateScore(item) {
      api
        .put(`/inspection/updatescore/${item.detail_id}`, {
          score_received: item.score_received,
        })
        .then((response) => {
          const updatedItem = this.inspectionitems.find(
            (i) => i.detail_id === item.detail_id,
          );
          if (updatedItem) {
            this.$set(updatedItem, "summary_score", item.score_received);
          }
        })
        .catch((error) => {
          console.error("Error updating score:", error);
        });
    },

    async updateRemark(item) {
      try {
        if (typeof item.remark !== "string") {
          throw new Error("Remark must be a string");
        }

        await api.put(`/inspection/updateremark/${item.detail_id}`, {
          remark: item.remark,
        });
      } catch (error) {
        console.error("Error updating remark:", error);
      }
    },
    async updateInspection() {
      try {
        const response = await api.put(
          `/inspection/updateinspection/${this.receivedinspectionid}`,
          {
            currentresult: this.currentresult,
            mile: this.mile,
            general: this.general,
            summary_result: this.summaryResult,
            inspectiondate: this.inspectiondate,
          },
        );
      } catch (error) {
        console.error("Error updating inspection:", error);
      }
    },

    async handleFileUpload(event) {
      const file = event.target.files[0];
      if (!file) {
        console.error("No file selected");
        return;
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("inspection_id", this.receivedinspectionid);

      try {
        const response = await api.put(
          `/inspection/attach/${this.receivedinspectionid}`,
          formData,
          {
            headers: {
              "Content-Type": "multipart/form-data",
            },
          },
        );
      } catch (error) {
        console.error("Error uploading file:", error);
      }
    },

    statusColor(status) {
      switch (status) {
        case "รอตรวจ":
          return "bg-yellow-400";
        case "กำลังตรวจ":
          return "bg-blue-400";
        case "เสร็จสิ้น":
          return "bg-green-400";
        default:
          return "bg-gray-400";
      }
    },
    goBack() {
      this.$router.go(-1);
    },
    goitemDetail(detail_id, item_id) {
      this.$router.push({
        name: "SaveDataDetail",
        query: {
          detailid: detail_id,
          inspectionitems: item_id,
          inspectionid: this.receivedinspectionid,
        },
      });
    },

    // เมื่อ push ไปหน้าใหม่ให้แนบพารามิเตอร์เหล่านี้ไปให้หน้าใหม่ด้วย
    submitForm() {
      this.$router.push({
        name: "SaveDataImage",
        query: {
          machineid: this.receivedmachineid,
          inspectionid: this.receivedinspectionid,
          planid: this.planid,
        },
      });
    },
    
    // กำหนดให้รูปภาพ default กรณีที่ไม่มีรูปภาพ
    setDefaultImage(event) {
      event.target.src = this.defaultImageUrl;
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
      <div class="bg-white shadow-md rounded-xl my-6 p-6">
        <!--เรียกใช้ฟังก์ชันนี้เพราะต้องการค่า machineid ที่ฟังก์ชันนี้ return มาให้-->
        <h1 class="text-green-800 text-3xl font-bold mb-6">
          ข้อมูลเครื่องจักรกล {{ receivedmachineid }}
        </h1>
        <div class="flex justify-center mb-8">
          <picture class="rounded-lg overflow-hidden block">
            <img
              :src="imageUrl"
              @error="setDefaultImage"
              class="h-auto max-w-lg transition-all duration-150 rounded-lg cursor-pointer hover:scale-125 ease-in"
            />
          </picture>
        </div>

        <!--การ์ด(component)แสดงข้อมูลของเครื่องจักร-->
        <div
          class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 text-center rounded-lg"
        >
        <!--ยัด tile, value(เหมือนพารามิเตอร์)เข้าไปเพื่อแสดง-->
          <DetailCard
            title="เครื่องจักรประเภท"
            :value="this.machines.budgetdesc || '-'"
          />
          <DetailCard title="หมายเลข กฟผ." :value="machines.egatid || '-'" />
          <DetailCard
            title="หมายเลขทะเบียน"
            :value="machines.eqip_lic || '-'"
          />
          <DetailCard title="อายุการใช้งาน" :value="machineAge || '-'" />
          <DetailCard title="หน่วยงานที่ใช้" :value="machines.newdept || '-'" />
          <DetailCard title="สถานที่ใช้" :value="machines.newdept || '-'" />
          <DetailCard
            title="ยี่ห้อ/ รุ่น"
            :value="machines.carr_body_mk_ml || '-'"
          />
          <DetailCard
            title="หมายเลขเครื่องจักรกล"
            :value="machines.carr_body_chassis_nbr || '-'"
          />
          <DetailCard
            title="ยี่ห้อเครื่องยนต์"
            :value="machines.carr_eng_mk_ml || '-'"
          />
          <DetailCard
            title="หมายเลขเครื่องยนต์"
            :value="machines.carr_eng_chassis_nbr || '-'"
          />
          <DetailCard
            title="ตำแหน่งตัวตอก CHASSIS"
            :value="machines.carr_srl_pos || '-'"
          />
          <DetailCard
            title="ตำแหน่งตัวตอก ENGINE"
            :value="machines.carr_eng_srl_pos || '-'"
          />
          <DetailCard title="Spec Code" :value="machines.speccode || '-'" />
          <DetailCard title="อุปกรณ์ส่วนควบ" :value="machines.equip || '-'" />
          <DetailCard
            title="ผลการตรวจสภาพครั้งล่าสุด"
            :value="machines.eqip_cond_67 || '-'"
          />
          <DetailCard
            title="ผลการตรวจสภาพก่อนส่งล่าสุด"
            :value="machines.eqip_cond_66 || '-'"
          />
        </div>
      </div>

      <!--ส่วนการให้คะแนนเครื่องจักร-->
      <div class="bg-white shadow-md rounded-xl my-6 p-6">
        <h1 class="text-green-800 text-3xl font-bold mb-6">
          บันทึกผลการตรวจสภาพเครื่องจักรกล
        </h1>
        <div class="p-4 bg-white">
          <div class="overflow-x-auto">
            <table class="min-w-full bg-white border-collapse">
              <thead>
                <tr class="bg-green-700 text-white">
                  <th class="py-2 px-4 border">รายละเอียดการตรวจ</th>
                  <th class="py-2 px-4 border">คะแนนรวม</th>
                  <th class="py-2 px-4 border">คะแนนที่ได้</th>
                  <th class="py-2 px-4 border">รายละเอียดย่อย</th>
                  <th class="py-2 px-4 border">หมายเหตุ/ข้อคิดเห็น</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-if="inspectionitems.length && inspectionitems[0].result"
                  v-for="item in inspectionitems[0].result"
                  :key="item.detail_id"
                >
                  <td class="py-2 px-4 border">{{ item.items.item_name }}</td>
                  <td class="py-2 px-4 border text-center">
                    {{ item.items.total_score }}
                  </td>
                  <td class="py-2 px-4 border text-center">
                    <input
                      type="number"
                      v-model="item.score_received"
                      class="w-full text-center border border-gray-300 rounded"
                      @change="updateScore(item)"
                    />
                  </td>
                  <td class="py-2 px-4 border text-center">
                    <button
                      @click="goitemDetail(item.detail_id, item.items.item_id)"
                      class="inline-block text-blue-500 hover:underline"
                    >
                      🔍
                    </button>
                  </td>
                  <td class="py-2 px-4 border text-center">
                    <input
                      v-model="item.remark"
                      class="w-full text-center border border-gray-300 rounded"
                      @change="updateRemark(item)"
                      type="text"
                    />
                  </td>
                </tr>

                <tr v-else>
                  <td colspan="5" class="text-center py-4">
                    No inspection items found.
                  </td>
                </tr>
                <tr class="font-bold">
                  <td class="py-2 px-4 border">ผลประเมินภาพรวม</td>
                  <td class="py-2 px-4 border text-center">100</td>
                  <td class="py-2 px-4 border text-center">
                    {{ totalSummaryScore }}
                  </td>
                  <td class="py-2 px-4 border text-center"></td>
                  <td class="py-2 px-4 border text-center"></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="grid grid-cols-2 gap-4 mt-4">
            <div class="bg-gray-100 p-4 border rounded">
              <h2 class="text-center font-bold mb-2">ผลการตรวจสภาพปัจจุบัน</h2>
              <textarea
                v-model="currentresult"
                @change="updateInspection(item)"
                class="w-full p-2 border rounded"
                rows="2"
                placeholder="-"
              ></textarea>
              <h2 class="text-center font-bold mb-2">
                รายละเอียด เลขไมล์ / ชั่วโมง การใช้งาน
              </h2>
              <textarea
                v-model="mile"
                @change="updateInspection(item)"
                class="w-full p-2 border rounded mb-2"
                rows="2"
                placeholder="-"
              ></textarea>
            </div>
            <div class="bg-gray-100 p-4 border rounded">
              <h2 class="text-center font-bold mb-2">สภาพโดยทั่วไป</h2>
              <textarea
                v-model="general"
                @change="updateInspection(item)"
                class="w-full p-2 border rounded"
                rows="6"
                placeholder="-"
              ></textarea>
            </div>
          </div>
          <div class="grid grid-cols-2 mt-4 gap-4">
            <div class="mb-2">
              <label class="block text-left font-bold mb-1"
                >สรุปผลการตรวจสอบ</label
              >
              <div class="flex items-center mt-4">
                <div class="flex items-center mr-4">
                  <input
                    type="radio"
                    id="usable"
                    name="status"
                    value="usable"
                    class="mr-2"
                    v-model="summaryResult"
                    @change="updateInspection"
                  />
                  <label for="usable" class="text-left">ใช้งานได้</label>
                </div>
                <div class="flex items-center mr-4">
                  <input
                    type="radio"
                    id="repair"
                    name="status"
                    value="repair"
                    class="mr-2"
                    v-model="summaryResult"
                    @change="updateInspection"
                  />
                  <label for="repair" class="text-left"
                    >ชำรุดควรซ่อมให้ดีก่อนนำไปใช้งาน</label
                  >
                </div>
                <div class="flex items-center mr-4">
                  <input
                    type="radio"
                    id="unuseble"
                    name="status"
                    value="unusable"
                    class="mr-2"
                    v-model="summaryResult"
                    @change="updateInspection"
                  />
                  <label for="repair" class="text-left">ชำรุด</label>
                </div>
              </div>
            </div>
            <div class="mb-2">
              <div class="flex items-center">
                <label class="font-bold mr-2">วันที่ตรวจสภาพ</label>
                <input
                  type="date"
                  v-model="inspectiondate"
                  class="border p-2 rounded w-1/2"
                  @change="updateInspection"
                />
              </div>
            </div>
          </div>
          <div class="flex justify-between items-center mt-4">
            <h2 class="text-left font-bold mb-2">
              แนบเอกสารตรวจสภาพเครื่องจักรกล
            </h2>
          </div>
          <div>
            <div>
              <input
                class="block text-sm text-gray-900 border border-gray-300 rounded-lg cursor-pointer bg-gray-50 dark:text-gray-400 focus:outline-none"
                id="file_input"
                type="file"
                @change="handleFileUpload"
              />
            </div>
            <div v-if="inspectionitems && inspectionitems[0].attach_doc">
              <div v-if="inspectionitems[0].attach_doc.endsWith('.pdf')">
                <a
                  :href="`/${inspectionitems[0].attach_doc}`"
                  target="_blank"
                  class="text-blue-500 underline block text-left"
                >
                  เอกสารแนบ
                </a>
              </div>
              <div v-else>
                <div class="flex justify-center items-center">
                  <a
                    :href="`/${inspectionitems[0].attach_doc}`"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <img
                      :src="`/${inspectionitems[0].attach_doc}`"
                      alt="Uploaded File"
                      class="h-48 w-auto border rounded object-contain"
                    />
                  </a>
                </div>
              </div>
            </div>
          </div>

          <button
            @click="submitForm"
            class="bg-orange-500 hover:bg-orange-600 text-white py-2 px-4 rounded-lg"
          >
            หน้าถัดไป
          </button>
        </div>
      </div>
    </div>
  </div>
</template>


