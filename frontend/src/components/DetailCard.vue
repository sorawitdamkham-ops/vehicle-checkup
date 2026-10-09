<!--การ์ดแสดงรายละเอียดต่างๆของเครื่องจักรขณะทำแบบฟอร์ม-->
<script>
export default {
  props: {
    title: String,
    value: String
  }
}
</script>

<style scoped>
</style>

<template>
  <div class="bg-gray-100 p-4 rounded-lg shadow-md">
    <h3 class="text-lg font-semibold mb-2">{{ title }}</h3>
    <p class="text-gray-700">{{ value }}</p>
  </div>
</template>


