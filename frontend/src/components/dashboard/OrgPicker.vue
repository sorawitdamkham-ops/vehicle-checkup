<!-- ช่อง "ดูฝ่าย" ของแดชบอร์ด (รายการเป็นระดับฝ่ายหรือ ผช. ไม่มีกอง/แผนก)
     พิมพ์ตัวย่อ ชื่อ หรือรหัส แล้วเลือกจากรายการ
     เลือกแล้วส่ง orgid ออกไป หน้าแม่เป็นคนพาไปหน้า 9.2 -->
<script>
const MAX_SHOWN = 50;

export default {
  name: "OrgPicker",
  props: {
    options: { type: Array, required: true }, // [{ orgid, abbr, name, level }]
    current: { type: String, default: "" }, // orgid ที่กำลังดูอยู่
    inputId: { type: String, default: "org-picker" },
  },
  emits: ["pick"],
  data() {
    return { text: "", open: false, cursor: 0 };
  },
  computed: {
    matches() {
      const q = this.text.trim().toLowerCase();
      const list = q
        ? this.options.filter((o) =>
          [o.abbr, o.name, o.orgid].some((v) => String(v || "").toLowerCase().includes(q)))
        : this.options;
      return list.slice(0, MAX_SHOWN);
    },
  },
  watch: {
    text() {
      this.cursor = 0;
    },
  },
  methods: {
    labelOf(o) {
      return o.abbr ? `${o.abbr} ${o.name}` : o.name;
    },
    show() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    move(step) {
      if (!this.open) this.open = true;
      const n = this.matches.length;
      if (n) this.cursor = (this.cursor + step + n) % n;
    },
    choose(o) {
      if (!o) return;
      this.text = "";
      this.open = false;
      this.$refs.input.blur();
      if (o.orgid !== this.current) this.$emit("pick", o.orgid);
    },
  },
};
</script>

<template>
  <div class="relative w-full" @focusout="(e) => { if (!$el.contains(e.relatedTarget)) close(); }">
    <label :for="inputId" class="sr-only">ดูฝ่าย</label>
    <input :id="inputId" ref="input" v-model="text" type="text" autocomplete="off"
      placeholder="ดูฝ่าย: พิมพ์ตัวย่อ ชื่อ หรือรหัส เช่น อหท."
      role="combobox" :aria-expanded="open" :aria-controls="inputId + '-list'"
      class="w-full text-[13px] lg:text-base bg-white border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
      @focus="show" @input="show"
      @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="choose(matches[cursor])" @keydown.esc="close" />

    <ul v-if="open" :id="inputId + '-list'" role="listbox"
      class="absolute z-30 mt-1 w-full max-h-72 overflow-y-auto bg-white border border-line rounded-lg shadow-lg text-[13px] lg:text-sm">
      <li v-if="!matches.length" class="px-3 py-2 text-slate-500">ไม่พบฝ่าย</li>
      <li v-for="(o, i) in matches" :key="o.orgid" role="option" :aria-selected="i === cursor"
        tabindex="-1"
        class="px-3 py-2 cursor-pointer flex items-baseline gap-2"
        :class="[i === cursor ? 'bg-mist' : '', o.orgid === current ? 'font-semibold' : '']"
        @mousedown.prevent="choose(o)" @mouseenter="cursor = i">
        <span class="text-navy shrink-0">{{ o.abbr || o.orgid }}</span>
        <span class="text-slate-600 truncate">({{ o.orgid }})</span>
        <span v-if="o.level === 'ผช.'" class="ml-auto shrink-0 text-xs px-1.5 rounded bg-mist text-navy border border-line">ผช.</span>
      </li>
    </ul>
  </div>
</template>
