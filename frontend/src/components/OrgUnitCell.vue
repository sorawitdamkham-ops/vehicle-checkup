<!-- หน่วยงานของรถ 1 คัน พร้อมฝ่ายที่สังกัด ใช้ทุกหน้าที่แสดงรถ
     หน่วยงาน = สังกัดจริงชั้นที่ลึกที่สุด (แผนก/กอง/ฝ่าย) ฝ่าย = ฝ่ายที่หน่วยงานนั้นอยู่
     owner มาจากหลังบ้าน (backend/services/unitLabel.js) { unit, org }

     ในตาราง (ค่าปกติ)   หบบ-ห. ตัวเข้ม  บรรทัดล่าง อหท. ตัวเล็กสีเทา
     inline (มือถือ/ข้อมูลรถ)   หบบ-ห. (อหท.) บรรทัดเดียว
     รถที่ขึ้นตรงกับฝ่าย หน่วยงานกับฝ่ายเป็นค่าเดียวกัน แสดงครั้งเดียว -->
<script>
export default {
    name: "OrgUnitCell",
    props: {
        owner: { type: Object, default: null },
        inline: { type: Boolean, default: false },
    },
    computed: {
        unit() {
            return this.owner?.unit || "-";
        },
        org() {
            const org = this.owner?.org;
            return org && org !== this.owner.unit ? org : "";
        },
    },
};
</script>

<template>
    <span v-if="inline">{{ unit }}<span v-if="org" class="font-normal text-slate-500"> ({{ org }})</span></span>
    <span v-else class="inline-block leading-snug">
        <span class="block whitespace-nowrap">{{ unit }}</span>
        <span v-if="org" class="block whitespace-nowrap text-xs text-slate-500">{{ org }}</span>
    </span>
</template>
