<script>
import IframeComponent from "@/components/IframeComponent.vue";

export default {
  name: "SaveDataHistory",

  components: {
    IframeComponent,
  },

  computed: {
    receivedmachineid() {
      return this.$route.query.machineid;
    },

    iframeUrl() {
      return `https://logistic.egat.co.th/app/vehicle/detail.php?detail=${this.receivedmachineid}`;
    },
  },

  methods: {
    goBack() {
      this.$router.go(-1);
    },
  },
};
</script>

<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="text-left mb-6">
        <button
          @click="goBack"
          class="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-lg"
        >
          ย้อนกลับ
        </button>
      </div>

      <div class="bg-white rounded-xl shadow-lg overflow-hidden">
        <div class="border-b px-6 py-5">
          <h1 class="text-3xl font-bold text-green-800">ประวัติการตรวจสภาพ</h1>

          <p class="text-gray-500 mt-2">
            แสดงข้อมูล {{ receivedmachineid }} จากระบบค้นหาข้อมูลเครื่องจักรกล
          </p>
        </div>

        <div class="p-6">
          <IframeComponent :iframeSrc="iframeUrl" />
        </div>
      </div>
    </div>
  </div>
</template>


