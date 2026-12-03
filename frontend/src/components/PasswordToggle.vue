<!-- ปุ่มรูปลูกตา สลับแสดง/ซ่อนรหัสผ่าน วางทับมุมขวาของช่องกรอก
     ใช้คู่กับ <input :type="shown ? 'text' : 'password'"> ในหน้าที่เรียกใช้

     หลักการ: ช่องรหัสผ่านซ่อนตัวอักษรเพราะ type="password"
     แค่สลับ type เป็น "text" ตัวอักษรก็จะแสดง ค่าที่พิมพ์ไว้ไม่หายเพราะผูกกับ v-model ตัวเดิม

     - เป็นปุ่ม type="button" ไม่งั้นกดแล้วจะส่งฟอร์ม (ปุ่มในฟอร์มค่าเริ่มต้นคือ submit)
     - @mousedown.prevent กันปุ่มแย่งโฟกัสจากช่องกรอก
       บนมือถือถ้าช่องกรอกเสียโฟกัส คีย์บอร์ดจะหุบลงทุกครั้งที่กดลูกตา
     - aria-label / aria-pressed บอกโปรแกรมอ่านหน้าจอว่าปุ่มนี้ทำอะไร และตอนนี้แสดงอยู่หรือไม่
     - ไอคอน: ซ่อนอยู่ = ลูกตา (กดเพื่อดู) / แสดงอยู่ = ลูกตามีขีด (กดเพื่อซ่อน) -->
<script>
export default {
  name: "PasswordToggle",
  props: {
    shown: { type: Boolean, default: false },
    // id ของช่องกรอกที่ปุ่มนี้ควบคุม
    target: { type: String, required: true },
  },
  emits: ["toggle"],
};
</script>

<template>
  <button type="button" :aria-label="shown ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'" :aria-pressed="shown"
    :aria-controls="target" :title="shown ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'"
    @mousedown.prevent @click="$emit('toggle')">
    <!-- ลูกตามีขีด = กำลังแสดง กดเพื่อซ่อน -->
    <svg v-if="shown" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.6"
      stroke="currentColor" aria-hidden="true">
      <path stroke-linecap="round" stroke-linejoin="round"
        d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
    </svg>
    <!-- ลูกตา = กำลังซ่อน กดเพื่อดู -->
    <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.6"
      stroke="currentColor" aria-hidden="true">
      <path stroke-linecap="round" stroke-linejoin="round"
        d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
      <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    </svg>
  </button>
</template>
