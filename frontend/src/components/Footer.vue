<!--footer แสดงอยู่ส่วนล่างของโปรเจค-->
<script>
import pkg from "../../package.json";

export default {
  name: "Footer",
  data() {
    return {
      version: pkg.version,
    };
  },
};
</script>

<template>
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 11px และแถบเตี้ยลง จอ PC คงขนาดเดิม
       วงเล็บ Version ไม่ให้ขาดกลางคำ ถ้าบรรทัดไม่พอจะขึ้นบรรทัดใหม่ทั้งก้อน -->
  <footer class="bg-gray-800 text-white py-2 lg:py-4 text-[11px] lg:text-base leading-snug">
    <div class="container mx-auto text-center px-4">
      <p>
        &copy; 2026 ฝ่ายบริหารและจัดการทรัพยากร All rights reserved.
        <span class="whitespace-nowrap">(Version {{ version }})</span>
      </p>
    </div>
  </footer>
</template>

