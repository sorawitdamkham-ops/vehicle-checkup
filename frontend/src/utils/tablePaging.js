// แบ่งหน้าของตาราง ใช้คู่กับ components/TablePager.vue ทุกหน้าที่เป็นรายการข้อมูล
// ทุกตารางจึงนับหน้า จำจำนวนแถว และกลับไปหน้า 1 ด้วยกฎเดียวกัน
//
// ใช้
//   mixins: [tablePaging({ rows: "filteredItems", resetOn: ["activeTab", "searchKeyword"] })]
//     rows    ชื่อ data/computed ที่เป็นแถวทั้งหมดหลังกรองแล้ว
//     resetOn ชื่อค่าที่เปลี่ยนแล้วต้องกลับไปหน้า 1 (แท็บ ปี คำค้น)
//
//   <div ref="listTop" class="scroll-mt-20"> หัวรายการ (เปลี่ยนหน้าแล้วเลื่อนมาตรงนี้ เว้น 80px ให้แถบเมนู)
//   v-for="(item, i) in pagedRows"  ลำดับ = pageStart + i + 1
//   <TablePager :page="page" :page-count="pageCount" :total-rows="rowCount" :page-size="perPage"
//     v-model:size-choice="pageSize" @update:page="goPage" />
//
// ข้อมูลทั้งหมดอยู่ในหน้าเว็บแล้ว การเปลี่ยนหน้าหรือจำนวนแถวไม่โหลดจากหลังบ้านใหม่
import { loadPageSize, savePageSize, rowsPerPage } from "@/utils/pageSizePref";

export function tablePaging({ rows, resetOn = [] }) {
  return {
    data() {
      return {
        page: 1,
        pageSize: loadPageSize(), // แถวต่อหน้าที่เลือก 0 = ทั้งหมด (จำไว้ในเครื่อง ใช้ร่วมกันทุกตาราง)
      };
    },
    computed: {
      rowCount() {
        return this[rows].length;
      },
      // จำนวนแถวที่ตัดจริง ("ทั้งหมด" = ทุกแถวที่กรองแล้ว)
      perPage() {
        return rowsPerPage(this.pageSize, this.rowCount);
      },
      pageCount() {
        return Math.max(1, Math.ceil(this.rowCount / this.perPage));
      },
      // ลำดับของแถวแรกในหน้านี้ (เริ่ม 0) ใช้นับลำดับต่อจากหน้าก่อน
      pageStart() {
        return (this.page - 1) * this.perPage;
      },
      pagedRows() {
        return this[rows].slice(this.pageStart, this.pageStart + this.perPage);
      },
    },
    watch: {
      // เปลี่ยนจำนวนแถวต่อหน้า: จำไว้ และกลับไปหน้า 1 (หน้าเดิมอาจไม่มีแล้ว)
      pageSize(value) {
        savePageSize(value);
        this.page = 1;
      },
      // รายการสั้นลง (เช่น ลบรถ หรือแก้แล้วหลุดตัวกรอง) ไม่ให้ค้างในหน้าที่ไม่มีแล้ว
      pageCount(count) {
        if (this.page > count) this.page = count;
      },
    },
    created() {
      resetOn.forEach((name) => this.$watch(name, () => { this.page = 1; }));
    },
    methods: {
      // ผู้ใช้กดเปลี่ยนหน้า: เลื่อนกลับไปหัวรายการ (บนมือถือการ์ดยาว ไม่อย่างนั้นจะค้างอยู่ท้ายหน้า)
      goPage(page) {
        this.page = page;
        this.$nextTick(() => {
          this.$refs.listScroll?.scrollTo(0, 0); // ตารางที่เลื่อนในกรอบของตัวเอง
          this.$refs.listTop?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      },
    },
  };
}
