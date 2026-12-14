<!-- กล่อง "ผลการตรวจของรถที่เสร็จสิ้นแล้ว" ผ่าน/ไม่ผ่านเกณฑ์
     ผ่าน/ไม่ผ่านเป็นส่วนย่อยของ "เสร็จสิ้น" เท่านั้น จึงแยกกล่องจากการ์ดสถานะ
     และเขียนจำนวนเสร็จสิ้นกำกับไว้ในหัวกล่อง
     clickable = กดเพื่อกรองตาราง (9.2) -->
<script>
import { RESULT_COLORS } from "@/utils/statusPalette";

export default {
  name: "ResultSummary",
  props: {
    result: { type: Object, required: true }, // { done, pass, fail, unknown }
    clickable: { type: Boolean, default: false },
    active: { type: String, default: null }, // 'pass' | 'fail' | null
  },
  emits: ["select"],
  data() {
    return { colors: RESULT_COLORS };
  },
  computed: {
    items() {
      const done = this.result.done || 0;
      const pct = (n) => (done ? Math.round((n / done) * 100) : 0);
      return [
        { key: "pass", label: "ผ่านเกณฑ์", n: this.result.pass || 0, pct: pct(this.result.pass || 0), color: RESULT_COLORS.pass },
        { key: "fail", label: "ไม่ผ่านเกณฑ์", n: this.result.fail || 0, pct: pct(this.result.fail || 0), color: RESULT_COLORS.fail },
      ];
    },
  },
  methods: {
    pick(key) {
      if (!this.clickable) return;
      this.$emit("select", this.active === key ? null : key);
    },
  },
};
</script>

<template>
  <div class="rounded-lg border border-line bg-white p-3 lg:p-4">
    <p class="text-xs lg:text-sm text-slate-600 mb-2">
      ผลการตรวจของยานพาหนะที่เสร็จสิ้นแล้ว <b class="text-navy">{{ result.done }}</b> คัน
    </p>

    <!-- แถบสัดส่วน -->
    <div class="flex h-3 gap-[2px] rounded-full overflow-hidden bg-mist" aria-hidden="true">
      <template v-for="i in items" :key="i.key">
        <div v-if="i.n" :style="{ flexGrow: i.n, backgroundColor: i.color }"></div>
      </template>
    </div>

    <div class="mt-3 flex flex-wrap gap-2 justify-center">
      <component :is="clickable ? 'button' : 'div'" v-for="i in items" :key="i.key"
        :type="clickable ? 'button' : undefined"
        class="inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 lg:px-3 lg:py-1.5 text-xs lg:text-sm transition-colors" :class="[
          active === i.key ? 'border-navy ring-2 ring-navy/20 bg-mist' : 'border-line',
          clickable ? 'hover:bg-mist focus:outline-none focus-visible:ring-2 focus-visible:ring-gold' : '',
        ]" @click="pick(i.key)">
        <span class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: i.color }"></span>
        <span :style="{ color: i.color }" class="font-medium">{{ i.label }}</span>
        <b class="text-navy">{{ i.n }}</b> คัน
        <span class="text-slate-500">({{ i.pct }}%)</span>
      </component>
    </div>

    <p v-if="result.unknown" class="mt-2 text-xs text-slate-500">
      อีก {{ result.unknown }} คันปิดงานแล้วแต่ไม่มีผลผ่าน/ไม่ผ่านในระบบ
    </p>
  </div>
</template>
