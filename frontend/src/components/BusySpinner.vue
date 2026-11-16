<!-- วงกลมหมุนเล็ก ๆ ใส่ในปุ่มระหว่างรอหลังบ้าน (เช่น ขั้นตอนที่ส่งอีเมล ราว 2 วินาที)
     ใช้สีตัวอักษรของปุ่ม (currentColor) จึงเข้ากับปุ่มทุกสีโดยไม่ต้องตั้งค่า
     วิธีใช้ในปุ่มที่มีข้อความ: ให้ปุ่มเป็น inline-flex items-center justify-center gap-2
       <BusySpinner v-if="busy" /> {{ busy ? "กำลังดำเนินการ..." : "ลงนาม" }}
     ปุ่มที่มีแต่ไอคอน: สลับไอคอนเป็นตัวนี้ขนาดเท่าไอคอนเดิม เช่น size="size-6" -->
<template>
  <svg :class="[size, 'shrink-0 animate-spin']" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3" class="opacity-25" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
  </svg>
</template>

<script>
export default {
  name: "BusySpinner",
  props: {
    // คลาสขนาดของ Tailwind ต้องเขียนเต็มคำ (ไม่ประกอบจากตัวเลข) ไม่งั้น Tailwind หาไม่เจอ
    size: { type: String, default: "w-4 h-4" },
  },
};
</script>
