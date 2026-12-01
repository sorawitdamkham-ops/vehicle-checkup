<!-- การ์ดจำนวนรถ: "ทั้งหมด" + ครบทุกสถานะ (แสดงแม้เป็น 0)
     clickable = กดการ์ดเพื่อกรองตาราง (9.2) / ไม่ clickable = ดูอย่างเดียว (9.1) -->
<script>
import { statusColor } from "@/utils/statusPalette";

export default {
  name: "StatusCards",
  props: {
    statuses: { type: Array, required: true },
    counts: { type: Object, required: true },
    total: { type: Number, required: true },
    clickable: { type: Boolean, default: false },
    // สถานะที่กำลังกรองอยู่ null = ทั้งหมด
    active: { type: Number, default: null },
    // ปิดไฮไลต์การ์ด "ทั้งหมด" ตอนกำลังกรองด้วยอย่างอื่น (เช่น ผ่าน/ไม่ผ่าน)
    otherFilter: { type: Boolean, default: false },
  },
  emits: ["select"],
  computed: {
    // กลุ่มที่รวมหลายสถานะ บอกไว้ใต้การ์ดว่ารวมอะไรบ้าง (หลังบ้านรวม 7 สถานะเหลือ 5 กลุ่ม)
    mergedNotes() {
      return this.statuses
        .filter((s) => Array.isArray(s.include_names) && s.include_names.length > 1)
        .map((s) => `${s.name} = ${s.include_names.join(" + ")}`);
    },
  },
  methods: {
    groupTitle(s) {
      return Array.isArray(s.include_names) && s.include_names.length > 1
        ? `รวม ${s.include_names.join(", ")}`
        : undefined;
    },
    statusColor,
    isActive(id) {
      if (!this.clickable) return false;
      if (id === null) return this.active === null && !this.otherFilter;
      return this.active === id;
    },
    pick(id) {
      if (this.clickable) this.$emit("select", id);
    },
  },
};
</script>

<template>
  <div>
  <div class="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
    <component :is="clickable ? 'button' : 'div'" :type="clickable ? 'button' : undefined"
      class="rounded-lg border px-2 py-1.5 lg:px-3 lg:py-2 text-left transition-colors"
      :class="[
        isActive(null) || !clickable ? 'bg-navy border-navy text-white' : 'bg-white border-line text-navy hover:bg-mist',
        clickable ? 'focus:outline-none focus-visible:ring-2 focus-visible:ring-gold' : '',
      ]"
      @click="pick(null)">
      <div class="text-lg lg:text-2xl font-semibold leading-tight text-center">{{ total }}</div>
      <div class="text-xs opacity-90 text-center">ทั้งหมด</div>
    </component>

    <component :is="clickable ? 'button' : 'div'" v-for="s in statuses" :key="s.id"
      :type="clickable ? 'button' : undefined" :title="groupTitle(s)"
      class="rounded-lg border bg-white px-2 py-1.5 lg:px-3 lg:py-2 text-left transition-colors"
      :class="[
        isActive(s.id) ? 'border-navy ring-2 ring-navy/20 bg-mist' : 'border-line',
        clickable ? 'hover:bg-mist focus:outline-none focus-visible:ring-2 focus-visible:ring-gold' : '',
      ]"
      @click="pick(s.id)">
      <div class="text-lg lg:text-2xl font-semibold leading-tight text-navy text-center">{{ counts[s.id] || 0 }}</div>
      <div class="text-xs text-slate-600 flex items-center justify-center gap-1.5 leading-snug">
        <span class="w-2.5 h-2.5 rounded-full shrink-0 mt-1" :style="{ backgroundColor: statusColor(s.id) }"></span>
        <span>{{ s.name }}</span>
      </div>
    </component>
  </div>
  <p v-if="mergedNotes.length" class="mt-1.5 text-xs text-slate-500 text-left">
    <span v-for="(n, i) in mergedNotes" :key="i" class="inline-block mr-3">{{ n }}</span>
  </p>
  </div>
</template>
