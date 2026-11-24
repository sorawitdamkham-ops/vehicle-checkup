<!-- ช่องเลือกหน่วยงานแบบพิมพ์ค้นหาได้ ใช้แทน <select> ที่ตัวเลือกยาวจนตาลาย
     ตัวมันเป็นแค่ "โครง" ไม่ยิง API เอง แต่ละหน้าดึงรายการของตัวเองแล้วส่งเข้ามาทาง options
     ใช้ผ่าน v-model เหมือน <select> และส่ง change ตามหลังทุกครั้งที่เลือก
     หน้าที่เคยใช้ @change="..." จึงทำงานต่อได้โดยไม่ต้องแก้

     options: [{ value, abbr, name, code, label?, title?, disabled? }]
       แถวในรายการแสดงเป็น "ตัวย่อ (รหัส)" หรือ label ถ้าหน้านั้นอยากได้ป้ายของตัวเอง
       ค้นหาได้จาก ตัวย่อ ชื่อเต็ม และรหัส เจอเฉพาะแถวที่ตรงเอง ไม่ดึงหน่วยงานข้างใต้มาด้วย
     emptyLabel: ป้ายของตัวเลือกว่าง เช่น "ทุกหน่วยงาน" (null = ไม่มีตัวเลือกว่าง)

     หมายเหตุ: หลายหน้าวางช่องนี้ไว้ใน <label> ซึ่งพอคลิกข้างในจะโฟกัส input ให้เอง
     ถ้าไม่กัน คลิกเลือกแล้วรายการจะเด้งเปิดซ้ำ จึงใส่ @click.prevent ที่รายการ -->
<script>
let uid = 0;

export default {
  name: "OrgSelect",
  props: {
    modelValue: { type: [String, Number], default: "" },
    options: { type: Array, default: () => [] },
    emptyLabel: { type: String, default: null },
    emptyValue: { type: [String, Number], default: "" },
    placeholder: { type: String, default: "พิมพ์ตัวย่อ ชื่อ หรือรหัสเพื่อค้นหา" },
    disabled: { type: Boolean, default: false },
  },
  emits: ["update:modelValue", "change"],
  data() {
    uid += 1;
    return { listId: `org-select-${uid}`, query: "", open: false, cursor: 0 };
  },
  computed: {
    // ตัวเลือกว่างอยู่บนสุดเสมอ แต่ซ่อนตอนกำลังพิมพ์ค้นหา
    items() {
      const q = this.query.trim().toLowerCase();
      const rows = q
        ? this.options.filter((o) =>
          [o.abbr, o.name, o.code].some((v) => String(v || "").toLowerCase().includes(q)))
        : this.options;
      const empty = this.emptyLabel !== null && !q
        ? [{ value: this.emptyValue, labelText: this.emptyLabel, isEmpty: true }]
        : [];
      return [...empty, ...rows.map((o) => ({ ...o, labelText: this.labelOf(o) }))];
    },
    selected() {
      return this.options.find((o) => String(o.value) === String(this.modelValue)) || null;
    },
    // ข้อความในช่องตอนไม่ได้พิมพ์ = หน่วยงานที่เลือกอยู่
    displayText() {
      if (this.selected) return this.labelOf(this.selected);
      if (this.emptyLabel !== null && String(this.modelValue ?? "") === String(this.emptyValue)) return this.emptyLabel;
      return "";
    },
  },
  methods: {
    labelOf(o) {
      if (o.label) return o.label;
      return o.code ? `${o.abbr || o.name} (${o.code})` : o.abbr || o.name || "";
    },
    show() {
      if (this.disabled) return;
      this.open = true;
      this.query = "";
      // เปิดมาให้ชี้ที่ตัวที่เลือกอยู่ จะได้เห็นตำแหน่งในรายการ
      const i = this.items.findIndex((it) => String(it.value) === String(this.modelValue));
      this.cursor = i >= 0 ? i : 0;
      this.$nextTick(() => this.scrollToCursor());
    },
    close() {
      this.open = false;
      this.query = "";
    },
    onInput(e) {
      this.query = e.target.value;
      this.open = true;
      this.cursor = this.items.findIndex((it) => !it.disabled);
      if (this.cursor < 0) this.cursor = 0;
    },
    move(step) {
      if (!this.open) {
        this.show();
        return;
      }
      const n = this.items.length;
      if (!n) return;
      // ข้ามตัวเลือกที่ปิดอยู่ (เช่น หน่วยงานที่เหลือรถ 0 คัน)
      for (let k = 1; k <= n; k += 1) {
        const i = (this.cursor + step * k + n * k) % n;
        if (!this.items[i].disabled) {
          this.cursor = i;
          break;
        }
      }
      this.$nextTick(() => this.scrollToCursor());
    },
    scrollToCursor() {
      const el = this.$refs.list?.children?.[this.cursor];
      if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
    },
    choose(item) {
      if (!item || item.disabled) return;
      this.close();
      this.$refs.input.blur();
      if (String(item.value) === String(this.modelValue)) return;
      this.$emit("update:modelValue", item.value);
      this.$emit("change", item.value);
    },
  },
};
</script>

<template>
  <div class="relative text-left" @focusout="(e) => { if (!$el.contains(e.relatedTarget)) close(); }">
    <input ref="input" type="text" autocomplete="off" role="combobox" :aria-expanded="open"
      :aria-controls="listId" :disabled="disabled" :value="open ? query : displayText"
      :placeholder="open ? placeholder : (displayText || placeholder)" :title="selected ? selected.name : ''"
      class="w-full bg-mist border border-line text-navy rounded-lg pl-3 pr-8 py-2 text-left focus:outline-none focus:bg-white focus:border-navy focus:ring-2 focus:ring-navy/15 disabled:bg-gray-100 disabled:text-slate-600 disabled:cursor-not-allowed"
      @focus="show" @input="onInput" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="open ? choose(items[cursor]) : show()" @keydown.esc="close" />

    <!-- ลูกศรบอกว่าเป็นช่องเลือก กดทะลุไปที่ input ได้ -->
    <svg class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" viewBox="0 0 20 20"
      fill="currentColor" aria-hidden="true">
      <path fill-rule="evenodd"
        d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
        clip-rule="evenodd" />
    </svg>

    <ul v-if="open" :id="listId" ref="list" role="listbox"
      class="absolute z-30 mt-1 w-full max-h-72 overflow-y-auto bg-white border border-line rounded-lg shadow-lg text-[13px] lg:text-sm"
      @click.prevent>
      <li v-if="!items.length" class="px-3 py-2 text-slate-500">ไม่พบหน่วยงาน</li>
      <li v-for="(it, i) in items" :key="it.isEmpty ? '__empty__' : String(it.value)" role="option"
        :aria-selected="String(it.value) === String(modelValue)" :aria-disabled="!!it.disabled" tabindex="-1"
        :title="it.title || it.name || ''" class="px-3 py-2" :class="[
          it.disabled ? 'text-slate-400 cursor-not-allowed' : 'text-navy cursor-pointer',
          i === cursor && !it.disabled ? 'bg-mist' : '',
          String(it.value) === String(modelValue) ? 'font-semibold' : '',
          it.isEmpty ? 'text-slate-600' : '',
        ]" @mousedown.prevent="choose(it)" @mouseenter="!it.disabled && (cursor = i)">
        {{ it.labelText }}
      </li>
    </ul>
  </div>
</template>
