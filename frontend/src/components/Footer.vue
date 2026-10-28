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
  <footer class="bg-gray-800 text-white py-4">
    <div class="container mx-auto text-center">
      <p>
        &copy; 2026 ฝ่ายบริหารและจัดการทรัพยากร All rights reserved. (Version
        {{ version }})
      </p>
    </div>
  </footer>
</template>

