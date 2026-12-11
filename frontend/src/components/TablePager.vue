<!-- ปุ่มเปลี่ยนหน้าของตาราง ใช้ทุกตารางในระบบ (ตรรกะอยู่ที่ utils/tablePaging.js) แก้หน้าตาที่นี่ที่เดียว
     แสดงช่วงหน้ารอบหน้าปัจจุบัน ไม่มีข้อมูลเลยจะไม่แสดง
     และช่องเลือกจำนวนแถวต่อหน้า 20 / 50 / 100 / ทั้งหมด (v-model:size-choice, 0 = ทั้งหมด)
     ข้อมูลทั้งหมดอยู่ในหน้าเว็บแล้ว เปลี่ยนจำนวนแถวจึงไม่ต้องโหลดจากหลังบ้านใหม่ -->
<script>
import { PAGE_SIZE_OPTIONS } from "@/utils/pageSizePref";

export default {
  name: "TablePager",
  props: {
    page: { type: Number, required: true }, // เริ่มที่ 1
    pageCount: { type: Number, required: true },
    totalRows: { type: Number, required: true },
    pageSize: { type: Number, required: true }, // จำนวนแถวที่ตัดจริง (ทั้งหมด = จำนวนแถว)
    sizeChoice: { type: Number, default: null }, // ค่าที่ผู้ใช้เลือก null = ไม่แสดงช่องเลือก
  },
  emits: ["update:page", "update:sizeChoice"],
  data() {
    return {
      sizeOptions: PAGE_SIZE_OPTIONS,
      // มือถือแสดงเลขหน้ารอบปัจจุบันข้างละ 1 และปุ่มลูกศรไม่มีคำ จะได้อยู่แถวเดียว / จอใหญ่ข้างละ 2
      layouts: [
        { key: "mobile", around: 1, show: "flex sm:hidden" },
        { key: "wide", around: 2, show: "hidden sm:flex" },
      ],
    };
  },
  computed: {
    from() {
      return this.totalRows ? (this.page - 1) * this.pageSize + 1 : 0;
    },
    to() {
      return Math.min(this.page * this.pageSize, this.totalRows);
    },
  },
  methods: {
    // แสดงหน้าแรก หน้าสุดท้าย และหน้ารอบหน้าปัจจุบันข้างละ around ที่เหลือเป็น "…"
    pagesAround(around) {
      const out = [];
      let prev = 0;
      for (let p = 1; p <= this.pageCount; p++) {
        if (p !== 1 && p !== this.pageCount && Math.abs(p - this.page) > around) continue;
        if (p - prev > 1) out.push(null);
        out.push(p);
        prev = p;
      }
      return out;
    },
    go(p) {
      if (p >= 1 && p <= this.pageCount && p !== this.page) this.$emit("update:page", p);
    },
    sizeLabel(n) {
      return n === 0 ? "ทั้งหมด" : String(n);
    },
  },
};
</script>

<template>
  <!-- ปุ่มและช่องเลือกสูง 36px จนถึงแท็บเล็ต ให้กดด้วยนิ้วง่าย จอ PC เตี้ยลงตามปกติ
       ระยะห่างจากตาราง (!mt-3) ตั้งที่นี่ ทุกหน้าจะได้เท่ากัน ไม่ขึ้นกับ space-y ของหน้านั้น -->
  <div v-if="totalRows" class="!mt-3 flex flex-wrap items-center justify-center sm:justify-between gap-2 text-xs lg:text-sm">
    <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-slate-500">
      <span>แสดง {{ from }}-{{ to }} จาก {{ totalRows }} รายการ</span>
      <label v-if="sizeChoice !== null" class="inline-flex items-center gap-1.5">
        <span>แถวต่อหน้า</span>
        <select :value="sizeChoice" @change="$emit('update:sizeChoice', Number($event.target.value))"
          class="bg-white border border-line text-navy rounded min-h-[36px] lg:min-h-0 px-1.5 py-0.5 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
          <option v-for="n in sizeOptions" :key="n" :value="n">{{ sizeLabel(n) }}</option>
        </select>
      </label>
    </div>

    <template v-if="pageCount > 1">
      <nav v-for="l in layouts" :key="l.key" :class="l.show" class="items-center gap-1" aria-label="เปลี่ยนหน้า">
        <button type="button" :disabled="page === 1" @click="go(page - 1)" aria-label="ก่อนหน้า"
          class="min-w-[2rem] min-h-[36px] lg:min-h-0 px-2 sm:px-2.5 py-1 rounded border border-line text-navy disabled:opacity-40 hover:bg-mist">
          &lsaquo;<span class="hidden sm:inline"> ก่อนหน้า</span>
        </button>
        <template v-for="(p, i) in pagesAround(l.around)" :key="i">
          <span v-if="p === null" class="sm:px-1 text-slate-400">…</span>
          <button v-else type="button" @click="go(p)" :aria-current="p === page ? 'page' : undefined"
            class="min-w-[2rem] min-h-[36px] lg:min-h-0 px-2 py-1 rounded border"
            :class="p === page ? 'bg-navy border-navy text-white' : 'border-line text-navy hover:bg-mist'">
            {{ p }}
          </button>
        </template>
        <button type="button" :disabled="page === pageCount" @click="go(page + 1)" aria-label="ถัดไป"
          class="min-w-[2rem] min-h-[36px] lg:min-h-0 px-2 sm:px-2.5 py-1 rounded border border-line text-navy disabled:opacity-40 hover:bg-mist">
          <span class="hidden sm:inline">ถัดไป </span>&rsaquo;
        </button>
      </nav>
    </template>
  </div>
</template>
