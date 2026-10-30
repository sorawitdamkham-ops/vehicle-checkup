<!--เลือกหน่วยงานเจ้าของรถ ใช้ในเมนูสร้างแผนตรวจสภาพ (CreateForm)-->
<!--
  เดิมดึงจาก /org ซึ่งคืน chk_organize ทั้งตาราง (142 แถวหลังนำเข้าผังองค์กรจริง)
  และเป็นระดับฝ่าย/ผช. เท่านั้น ทำให้เลือกละเอียดระดับกอง/แผนกไม่ได้
  ทั้งที่รถจำนวนไม่น้อยเป็นของกอง/แผนก ผู้ใช้ต้องไปสืบก่อนว่าหน่วยงานของตัวเอง
  อยู่ใต้ฝ่ายไหน และพอเลือกฝ่ายแล้วรถของทุกหน่วยงานในฝ่ายจะปนกันมา

  ตอนนี้ดึงจาก /org/vehicle-owners ซึ่งถามจากตารางรถว่า "มีรถอยู่ที่หน่วยงานไหน"
  จึงเหลือเฉพาะหน่วยงานที่มีรถจริง ปน ผช./ฝ่าย/กอง/แผนก ในลิสต์เดียว
  เลือกครั้งเดียว และตัวเลือกไม่ทับกัน

  ป้ายตัวเลือกเป็น "ตัวย่อ (จำนวนที่เหลือ)" เท่านั้น ไม่มีชื่อเต็มและไม่มีหัวกลุ่มฝ่าย
  เพราะชื่อหน่วยงานของ กฟผ. ยาวจนขอบทะลุกล่อง และคนเรียกกันด้วยตัวย่อ
  รายละเอียดที่เหลืออยู่ใน title ของ option เอาเมาส์ชี้จะเห็นเอง

  ตัวเลขในวงเล็บคือ "รถที่ยังสร้างแผนของปีที่เลือกได้" ไม่ใช่จำนวนรถที่มี
  เพราะกฎคือ 1 คันสร้างแผนได้ครั้งเดียวต่อปี จึงต้องรู้ปีก่อนจะตอบได้
  เหลือ 0 = ปีนั้นวางแผนครบแล้ว ตัวเลือกจะถูกปิดไม่ให้เลือก
  ยังแสดงไว้ไม่ซ่อน เพราะถ้าหายไปผู้ใช้จะสงสัยว่าหน่วยงานของตัวเองไปไหน
  และการเห็น (0) บอกข้อมูลที่มีค่าว่า "ปีนี้ตรวจครบแล้ว"
-->
<script>
import api from "@/services/api";

export default {
  name: "OrgDropdown",
  props: {
    // ปีของแผนที่กำลังจะสร้าง จำเป็นต่อการนับว่าเหลือรถกี่คัน
    year: { type: [String, Number], default: "" },
  },
  emits: ["org-selected"],
  data() {
    return {
      groups: [],
      // ค่าใน <select> เก็บเป็นข้อความ "orgid|unit_id" เพราะ option value
      // เป็นข้อความได้อย่างเดียว เอา object ใส่ตรง ๆ ไม่ได้
      selectedKey: "",
      loading: false,
      error: "",
    };
  },
  computed: {
    hasYear() {
      return !!String(this.year || "").trim();
    },
    allOptions() {
      return this.groups.flatMap((g) => g.options);
    },
    totalAvailable() {
      return this.allOptions.reduce((s, o) => s + o.available, 0);
    },
  },
  watch: {
    // เปลี่ยนปีแล้วตัวเลขในวงเล็บต้องเปลี่ยนตาม ไม่งั้นจะแสดงเลขของปีเก่า
    year: {
      immediate: true,
      handler() {
        this.selectedKey = "";
        this.$emit("org-selected", null);
        if (this.hasYear) this.fetchOwners();
        else this.groups = [];
      },
    },
  },
  methods: {
    keyOf(option) {
      return `${option.orgid}|${option.unit_id === null ? "" : option.unit_id}`;
    },

    async fetchOwners() {
      this.loading = true;
      this.error = "";

      try {
        const res = await api.get("/org/vehicle-owners", {
          params: { year: this.year },
        });
        this.groups = res.data.groups || [];
      } catch (e) {
        this.error = e.response?.data?.message || "โหลดรายการหน่วยงานไม่สำเร็จ";
        this.groups = [];
      } finally {
        this.loading = false;
      }
    },

    // ป้ายในกล่อง: ตัวย่อ + จำนวนที่เหลือ
    // ไม่ใส่ชื่อเต็มเพราะชื่อหน่วยงานของ กฟผ. ยาวจนขอบทะลุกล่อง
    // และคนเรียกกันด้วยตัวย่อมากกว่า ชื่อเต็มเอาไปไว้ใน title แทน
    labelOf(option) {
      return `${option.abbr} (${option.available})`;
    },

    titleOf(option) {
      const path = option.parent_abbr ? ` · อยู่ใต้ ${option.parent_abbr}` : "";
      const type = option.unit_type ? `${option.unit_type} ` : "";
      return `${type}${option.name}${path} · มีรถ ${option.owned} คัน ยังสร้างแผนได้ ${option.available} คัน`;
    },

    emitSelectedOrg() {
      const option = this.allOptions.find((o) => this.keyOf(o) === this.selectedKey);
      if (!option) {
        this.$emit("org-selected", null);
        return;
      }

      // ส่ง costctr ไปด้วยชื่อเดิม เพราะหน้าถัดไป (CreateFormSelect) อ่านชื่อนี้
      // และเพิ่ม unit_id เข้าไป เพื่อให้หน้านั้นกรองรถได้ตรงกับเลขในวงเล็บ
      this.$emit("org-selected", {
        costctr: option.orgid,
        unit_id: option.unit_id,
        abbr: option.abbr,
        name: option.name,
        unit_type: option.unit_type,
        available: option.available,
      });
    },
  },
};
</script>

<template>
  <div>
    <p v-if="!hasYear" class="text-sm text-orange-700">
      กรุณาเลือกปีด้านบนก่อน จึงจะทราบว่าแต่ละหน่วยงานเหลือรถให้สร้างแผนกี่คัน
    </p>

    <template v-else>
      <p v-if="error" class="mb-2 p-2 rounded bg-red-100 text-red-800 text-sm">{{ error }}</p>

      <select
        id="orgDropdown"
        v-model="selectedKey"
        @change="emitSelectedOrg"
        :disabled="loading || !groups.length"
        class="border rounded px-2 py-1 w-full disabled:bg-gray-100"
        required
      >
        <option value="">
          {{ loading ? "กำลังโหลด..." : "--เลือกหน่วยงาน--" }}
        </option>

        <!-- ลิสต์แบนตัวเดียว ไม่ใส่หัวกลุ่มชื่อฝ่าย เพราะกินพื้นที่และไม่ได้ช่วยเลือก
             ยังเรียงตามฝ่ายอยู่ หน่วยงานของฝ่ายเดียวกันจึงติดกัน
             ส่วนรายละเอียด (ระดับ ชื่อเต็ม กองที่สังกัด) อยู่ใน title
             เอาเมาส์ชี้จะโผล่มาเองโดยไม่กินความกว้างของกล่อง -->
        <option
          v-for="o in allOptions"
          :key="keyOf(o)"
          :value="keyOf(o)"
          :disabled="o.available === 0"
          :title="titleOf(o)"
        >
          {{ labelOf(o) }}
        </option>
      </select>

      <p v-if="!loading && !groups.length && !error" class="mt-2 text-sm text-gray-500">
        ยังไม่มีหน่วยงานที่มีรถในระบบ ต้องเพิ่มรถที่เมนูจัดการข้อมูลก่อน
      </p>

      <p v-else-if="!loading && groups.length" class="mt-2 text-xs text-gray-500">
        เลขในวงเล็บคือจำนวนรถที่ยังสร้างแผนปี {{ year }} ได้ ·
        รวมทุกหน่วยงาน {{ totalAvailable }} คัน ·
        หน่วยงานที่เหลือ 0 คันแปลว่าปีนี้วางแผนครบแล้ว จึงเลือกไม่ได้
      </p>
    </template>
  </div>
</template>
