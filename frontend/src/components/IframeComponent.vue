<!--น่าจะเป็นส่วนเอาไว้แสดงรูปภาพหรือไฟล์ประวัติการตรวจสภาพ-->
<script>
export default {
  name: 'IframeComponent',
  props: {
    iframeSrc: {
      type: String,
      required: true
    }
  }
};
</script>

<template>
  <div>
    <iframe
      :src="iframeSrc"
      class="w-full h-screen border"
      frameborder="0"
      allowfullscreen
    ></iframe>
  </div>
</template>

