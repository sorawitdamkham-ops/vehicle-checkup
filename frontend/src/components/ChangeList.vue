<!-- รายการ "สิ่งที่เปลี่ยน (เดิม → ใหม่)" ในพรีวิวนำเข้าข้อมูล ใช้ทั้ง 3 แท็บ (ยานพาหนะ / หน่วยงาน / ผู้ใช้งาน)
     แต่ละแถวเปลี่ยนไม่เท่ากัน จึงแสดงบรรทัดละ 1 ฟิลด์ เปลี่ยนกี่ฟิลด์ก็ยาวเท่านั้น
     ค่าเดิมสีเทาขีดฆ่า ค่าใหม่สีกรมท่าตัวหนา
     labeled = มือถือ: ป้ายชื่อฟิลด์เป็นคอลัมน์ซ้ายลงท้าย " :" กว้างเท่าป้ายที่ยาวสุด ค่าจึงอยู่ชิดป้าย / ไม่ระบุ = ในตาราง "ฟิลด์: เดิม → ใหม่" -->
<script>
export default {
    name: "ChangeList",
    props: {
        // [{ label, before, after }]
        changes: { type: Array, default: () => [] },
        labeled: { type: Boolean, default: false },
    },
    methods: {
        show(v) {
            return v === null || v === undefined || v === "" ? "(ว่าง)" : v;
        },
    },
};
</script>

<template>
    <div v-if="labeled" class="grid grid-cols-[fit-content(9rem)_1fr] gap-x-2 gap-y-1 text-left">
        <template v-for="(c, i) in changes" :key="i">
            <span class="text-xs text-slate-500">{{ c.label }} :</span>
            <span class="break-words min-w-0">
                <span class="text-slate-400 line-through">{{ show(c.before) }}</span>
                <span class="text-slate-400"> → </span>
                <b class="text-navy">{{ show(c.after) }}</b>
            </span>
        </template>
    </div>
    <ul v-else class="space-y-0.5 text-left">
        <li v-for="(c, i) in changes" :key="i">
            <span class="text-slate-600">{{ c.label }}:</span>
            <span class="text-slate-400 line-through ml-1">{{ show(c.before) }}</span>
            <span class="text-slate-400"> → </span>
            <b class="text-navy">{{ show(c.after) }}</b>
        </li>
    </ul>
</template>
