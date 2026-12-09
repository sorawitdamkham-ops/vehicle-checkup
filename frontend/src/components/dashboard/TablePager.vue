<!-- ปุ่มเปลี่ยนหน้าของตาราง (แดชบอร์ด) แสดงช่วงหน้ารอบหน้าปัจจุบัน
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
    return { sizeOptions: PAGE_SIZE_OPTIONS };
  },
  computed: {
    // แสดงหน้าแรก หน้าสุดท้าย และ 2 หน้ารอบหน้าปัจจุบัน ที่เหลือเป็น "…"
    pages() {
      const n = this.pageCount;
      const cur = this.page;
      const keep = new Set([1, n, cur - 2, cur - 1, cur, cur + 1, cur + 2].filter((p) => p >= 1 && p <= n));
      const out = [];
      let prev = 0;
      [...keep].sort((a, b) => a - b).forEach((p) => {
        if (p - prev > 1) out.push(null);
        out.push(p);
        prev = p;
      });
      return out;
    },
    from() {
      return this.totalRows ? (this.page - 1) * this.pageSize + 1 : 0;
    },
    to() {
      return Math.min(this.page * this.pageSize, this.totalRows);
    },
  },
  methods: {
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
  <div class="flex flex-wrap items-center justify-center sm:justify-between gap-2 text-xs lg:text-sm">
    <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-slate-500">
      <span>แสดง {{ from }}-{{ to }} จาก {{ totalRows }} รายการ</span>
      <label v-if="sizeChoice !== null" class="inline-flex items-center gap-1.5">
        <span>แถวต่อหน้า</span>
        <select :value="sizeChoice" @change="$emit('update:sizeChoice', Number($event.target.value))"
          class="bg-white border border-line text-navy rounded px-1.5 py-0.5 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
          <option v-for="n in sizeOptions" :key="n" :value="n">{{ sizeLabel(n) }}</option>
        </select>
      </label>
    </div>

    <nav v-if="pageCount > 1" class="flex items-center gap-1" aria-label="เปลี่ยนหน้า">
      <button type="button" :disabled="page === 1" @click="go(page - 1)"
        class="px-2.5 py-1 rounded border border-line text-navy disabled:opacity-40 hover:bg-mist">
        &lsaquo; ก่อนหน้า
      </button>
      <template v-for="(p, i) in pages" :key="i">
        <span v-if="p === null" class="px-1 text-slate-400">…</span>
        <button v-else type="button" @click="go(p)" :aria-current="p === page ? 'page' : undefined"
          class="min-w-[2rem] px-2 py-1 rounded border"
          :class="p === page ? 'bg-navy border-navy text-white' : 'border-line text-navy hover:bg-mist'">
          {{ p }}
        </button>
      </template>
      <button type="button" :disabled="page === pageCount" @click="go(page + 1)"
        class="px-2.5 py-1 rounded border border-line text-navy disabled:opacity-40 hover:bg-mist">
        ถัดไป &rsaquo;
      </button>
    </nav>
  </div>
</template>
