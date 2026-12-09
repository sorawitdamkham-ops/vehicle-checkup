<!-- แท็บ "หน่วยงาน" ของเมนูนำเข้าข้อมูล (ImportData.vue) นำเข้าผังองค์กรจากไฟล์ Excel
     ทำงาน 2 จังหวะแบบเดียวกับนำเข้ารถ: ตรวจสอบ (ไม่เขียน) -> อ่านผล -> ยืนยัน (เขียนจริง)
     ตอนยืนยันส่งไฟล์เดิมไปอีกรอบ เซิร์ฟเวอร์คิดใหม่จากฐานข้อมูล ณ ตอนนั้น (POST /import/orgs)

     ตรรกะทั้งหมดอยู่หลังบ้านที่ backend/services/orgImport.js ใช้ร่วมกับคำสั่ง npm run import:orgs
     หน่วยงานที่ไม่มีในไฟล์ไม่ถูกลบหรือปิดใช้งาน และการนำเข้าไม่แตะสถานะเปิด/ปิดใช้งาน -->
<script>
import Swal, { swalSummary } from "@/utils/swal";
import api from "@/services/api";
import ChangeList from "@/components/ChangeList.vue";

const LEVELS = ["สายงาน", "ผช.", "ฝ่าย", "กอง", "แผนก"];

export default {
    name: "OrgImportPanel",
    components: { ChangeList },
    data() {
        return {
            file: null,
            result: null, // ผลจากเฟสตรวจสอบ
            written: null, // ผลจากเฟสยืนยัน
            busy: false,
            error: "",
            levels: LEVELS,
        };
    },
    computed: {
        s() {
            return this.result ? this.result.summary : null;
        },
        willAdd() {
            return this.s ? this.s.organize.new + this.s.unit.new : 0;
        },
        willChange() {
            return this.s ? this.s.organize.changed + this.s.unit.changed : 0;
        },
        unchanged() {
            return this.s ? this.s.organize.same + this.s.unit.same : 0;
        },
        skipped() {
            if (!this.result) return 0;
            const n = this.result.notes;
            return this.s.duplicate + n.missing_org.length + n.name_taken.length;
        },
        // ปัญหาที่ทำให้แถวถูกข้าม
        problems() {
            if (!this.result) return [];
            const n = this.result.notes;
            return [
                {
                    label: "ไม่มีฝ่ายต้นสังกัดทั้งในไฟล์และในระบบ จึงข้ามแถวนี้",
                    rows: n.missing_org.map((x) => `${x.code} ${x.abbr || ""} (ต้องการฝ่าย ${x.orgid})`),
                },
                {
                    label: "ชื่อซ้ำกับหน่วยงานอื่นใต้หน่วยแม่เดียวกัน จึงข้ามแถวนี้",
                    rows: n.name_taken.map((x) => `${x.code} "${x.name}" ชนกับ ${x.owner}`),
                },
                {
                    label: "รหัสซ้ำกันในไฟล์ (ใช้แถวแรก ข้ามแถวหลัง)",
                    rows: n.duplicate_in_file.map(
                        (x) => `${x.code} แถว ${x.excelRow} ${x.abbr || ""} ซ้ำกับแถว ${x.firstSeenRow} ${x.firstSeenAbbr || ""}`,
                    ),
                },
            ].filter((x) => x.rows.length);
        },
        // ข้อสังเกตที่ไม่ขวางการนำเข้า แถวยังเข้าได้แต่ถูกปรับบางอย่าง
        remarks() {
            if (!this.result) return [];
            const n = this.result.notes;
            return [
                {
                    label: "แผนกที่รหัสบอกว่ามีกองคั่น แต่ไม่มีกองนั้นจริง จึงให้ขึ้นตรงกับฝ่าย",
                    rows: n.orphan_department.map((x) => `${x.code} ${x.abbr || ""} (กอง ${x.parentCode})`),
                },
                {
                    label: "ตัวย่อซ้ำกับหน่วยงานอื่น จึงนำเข้าโดยไม่มีตัวย่อ",
                    rows: n.abbr_taken.map((x) => `${x.code} ตัวย่อ ${x.abbr} (ถูกใช้โดย ${x.owner})`),
                },
                {
                    label: "ชื่อยาวเกิน 128 ตัวอักษร จึงตัดท้าย",
                    rows: n.name_too_long.map((x) => `${x.code} (${x.length} ตัว)`),
                },
                {
                    label: "ตัวย่อยาวเกิน 20 ตัวอักษร จึงนำเข้าโดยไม่มีตัวย่อ",
                    rows: n.abbr_too_long.map((x) => `${x.code} ${x.abbr}`),
                },
            ].filter((x) => x.rows.length);
        },
        // ไม่มีอะไรต้องเขียน เพราะอะไร (ใช้เลือกข้อความในส่วนยืนยัน)
        //   same        ทุกแถวเหมือนเดิม ไม่มีแถวถูกข้าม
        //   allSkipped  ไม่มีแถวที่ใช้ได้เลย
        //   partSkipped บางแถวเหมือนเดิม ที่เหลือถูกข้ามเพราะมีปัญหา
        // รหัสที่ไม่ใช่ 7 หลักไม่นับเป็นปัญหา เพราะเป็นปกติของไฟล์ผังองค์กร
        noWorkReason() {
            if (!this.result || this.willAdd + this.willChange > 0) return null;
            if (!this.unchanged) return "allSkipped";
            return this.skipped ? "partSkipped" : "same";
        },
        canConfirm() {
            return !!this.result && !this.written && !this.busy && this.willAdd + this.willChange > 0;
        },
    },
    methods: {
        onFilePick(event) {
            this.file = event.target.files[0] || null;
            // เปลี่ยนไฟล์แล้วผลเดิมใช้ไม่ได้ ต้องกดตรวจสอบใหม่
            this.result = null;
            this.written = null;
            this.error = "";
        },

        async send(confirm) {
            if (!this.file) return;

            this.busy = true;
            this.error = "";

            try {
                const formData = new FormData();
                formData.append("file", this.file);
                formData.append("confirm", confirm ? "true" : "false");

                const res = await api.post("/import/orgs", formData, {
                    headers: { "Content-Type": "multipart/form-data" },
                });

                this.result = res.data;
                if (confirm) this.written = res.data.written;
            } catch (e) {
                this.error = e.response?.data?.message || "ดำเนินการไม่สำเร็จ";
            } finally {
                this.busy = false;
            }
        },

        async confirmImport() {
            const confirm = await Swal.fire({
                title: "ยืนยันนำเข้าหน่วยงาน?",
                html: swalSummary({
                    rows: [
                        { label: "เพิ่มหน่วยงานใหม่", value: `${this.willAdd} หน่วยงาน` },
                        { label: "แก้ไขหน่วยงานเดิม", value: `${this.willChange} หน่วยงาน` },
                    ],
                    notes: ["หน่วยงานที่ไม่มีในไฟล์คงไว้ตามเดิม ไม่ลบ"],
                }),
                icon: "question",
                showCancelButton: true,
                confirmButtonText: "ยืนยันนำเข้า",
                cancelButtonText: "ยกเลิก",
            });

            if (!confirm.isConfirmed) return;
            await this.send(true);
        },
    },
};
</script>

<template>
    <div>
        <!-- ขั้นเลือกไฟล์ -->
        <section class="bg-white rounded-lg shadow p-3 lg:p-5 mb-4">
            <h2 class="font-bold text-sm lg:text-lg mb-3">1. เลือกไฟล์ Excel ผังองค์กร</h2>

            <input type="file" accept=".xlsx,.xlsm" @change="onFilePick" class="block w-full text-[13px] lg:text-sm border rounded p-2" />

            <p class="mt-2 text-xs text-gray-500">
                ไฟล์ .xlsx ขนาดไม่เกิน 10 MB · หัวตาราง 2 บรรทัด ข้อมูลเริ่มแถวที่ 4 ·
                คอลัมน์ A รหัส Cost Center, B ชื่อย่อ, C ชื่อเต็ม ·
                ระบบแยกระดับ (สายงาน ผช. ฝ่าย กอง แผนก) และหาหน่วยแม่จากรหัส 7 หลักเอง
            </p>

            <button type="button" :disabled="!file || busy" @click="send(false)"
                class="mt-3 bg-slate-700 hover:bg-slate-800 disabled:opacity-50 text-white rounded px-4 py-2 text-[13px] lg:text-sm font-medium">
                {{ busy && !written ? "กำลังตรวจสอบ..." : "ตรวจสอบไฟล์" }}
            </button>

            <p class="mt-2 text-xs text-gray-500">การตรวจสอบไม่เขียนฐานข้อมูล ดูผลก่อนแล้วค่อยกดยืนยัน</p>

            <p v-if="error" class="mt-3 p-2 rounded bg-red-100 text-red-800 text-[13px] lg:text-sm">{{ error }}</p>
        </section>

        <!-- ผลการตรวจ -->
        <section v-if="result" class="bg-white rounded-lg shadow p-3 lg:p-5 mb-4">
            <h2 class="font-bold text-sm lg:text-lg mb-1">2. ผลการตรวจ</h2>
            <p class="text-xs text-gray-500 mb-3">
                ชีต "{{ result.file.sheet_name }}" · อ่านได้ {{ result.file.rows_read }} แถว ·
                ในระบบตอนนี้ ฝ่ายและหน่วยที่สูงกว่า {{ result.existing.organize }} · กองและแผนก {{ result.existing.unit }}
            </p>

            <div class="grid grid-cols-4 gap-1.5 lg:gap-3 mb-3">
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-green-700">{{ willAdd }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight">เพิ่มใหม่</div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-blue-700">{{ willChange }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">แก้ไข</span><span class="hidden md:inline">แก้ไขชื่อ/ตัวย่อ/สังกัด</span></div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-gray-500">{{ unchanged }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">เหมือนเดิม</span><span class="hidden md:inline">เหมือนเดิม (ไม่เขียนซ้ำ)</span></div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold" :class="skipped ? 'text-red-700' : 'text-gray-400'">{{ skipped }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">ข้าม</span><span class="hidden md:inline">ข้าม (มีปัญหา)</span></div>
                </div>
            </div>

            <p class="mb-4 text-xs text-gray-600">
                รหัส 7 หลักที่ใช้ได้ {{ s.valid }} ·
                <template v-for="(lv, i) in levels" :key="lv">{{ i ? " · " : "" }}{{ lv }} {{ s.by_level[lv] || 0 }}</template>
                <template v-if="s.direct_to_division"> (แผนกที่ขึ้นตรงกับฝ่าย {{ s.direct_to_division }})</template>
            </p>

            <!-- ปัญหาที่ทำให้แถวถูกข้าม -->
            <div v-for="(p, i) in problems" :key="`p${i}`" class="mb-3 p-3 rounded bg-red-50 border border-red-200">
                <p class="text-[13px] lg:text-sm font-semibold text-red-800">{{ p.label }} ({{ p.rows.length }})</p>
                <ul class="mt-1 text-xs text-red-700 list-disc pl-5 space-y-0.5">
                    <li v-for="(r, k) in p.rows.slice(0, 10)" :key="k">{{ r }}</li>
                </ul>
                <p v-if="p.rows.length > 10" class="mt-1 text-xs text-red-600">... และอีก {{ p.rows.length - 10 }} แถว</p>
            </div>

            <!-- ข้อสังเกตที่ไม่ขวางการนำเข้า -->
            <div v-for="(p, i) in remarks" :key="`r${i}`" class="mb-3 p-3 rounded bg-amber-50 border border-amber-200">
                <p class="text-[13px] lg:text-sm font-semibold text-amber-800">{{ p.label }} ({{ p.rows.length }})</p>
                <p class="mt-1 text-xs text-amber-700">
                    {{ p.rows.slice(0, 12).join(", ") }}
                    <span v-if="p.rows.length > 12">... และอีก {{ p.rows.length - 12 }} รายการ</span>
                </p>
            </div>

            <!-- รหัสที่ไม่ใช่ 7 หลัก เป็นเรื่องปกติของไฟล์นี้ (ศูนย์ต้นทุนเครื่องจักร/สายส่ง) จึงแจ้งแบบข้อมูลทั่วไป -->
            <p v-if="s.bad_code" class="mb-3 text-xs text-gray-500">
                ข้ามรหัสที่ไม่ใช่รหัสหน่วยงาน 7 หลัก {{ s.bad_code }} แถว (เช่น ศูนย์ต้นทุนของเครื่องจักรหรือสายส่ง) ซึ่งเป็นปกติของไฟล์นี้
            </p>

            <p class="mb-4 p-3 rounded bg-mist border border-line text-xs text-navy">
                หน่วยงานที่มีในระบบแต่ไม่มีในไฟล์จะคงไว้ตามเดิม ไม่ลบและไม่ปิดใช้งาน ·
                การนำเข้าไม่เปลี่ยนสถานะเปิด/ปิดใช้งานของหน่วยงานเดิม
            </p>

            <!-- ตัวอย่างแถว ให้ตรวจตาว่าแปลรหัสถูกไหม -->
            <details v-if="result.sample_new.length" class="mb-3">
                <summary class="text-[13px] lg:text-sm font-semibold cursor-pointer">
                    ตัวอย่างหน่วยงานที่จะเพิ่ม ({{ result.sample_new.length }} จาก {{ willAdd }})
                </summary>
                <!-- มือถือ (ต่ำกว่า 768px): การ์ดทีละรายการ ป้ายกำกับ " :" แบบหน้าอื่น -->
                <ul class="md:hidden mt-2 space-y-2">
                    <li v-for="(o, i) in result.sample_new" :key="'m' + i"
                        class="border border-line rounded-lg bg-white text-left overflow-hidden">
                        <p class="px-3 py-2 text-[13px] font-semibold text-navy">
                            {{ o.abbr || o.costctr }} <span class="text-xs font-normal text-slate-500">({{ o.costctr }})</span>
                        </p>
                        <div class="border-t border-line px-3 py-2 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                            <span class="text-xs text-slate-500">ระดับ :</span>
                            <span class="text-navy break-words min-w-0">{{ o.level }}</span>
                            <span class="text-xs text-slate-500">ชื่อเต็ม :</span>
                            <span class="text-navy break-words min-w-0">{{ o.name }}</span>
                            <span class="text-xs text-slate-500">อยู่ใต้กอง :</span>
                            <span class="text-navy break-words min-w-0">{{ o.parent || "-" }}</span>
                        </div>
                    </li>
                </ul>
                <div class="hidden md:block mt-2 overflow-x-auto">
                    <table class="w-full text-xs border">
                        <thead class="bg-gray-100">
                            <tr>
                                <th class="border px-2 py-1 text-left">รหัส</th>
                                <th class="border px-2 py-1 text-left">ระดับ</th>
                                <th class="border px-2 py-1 text-left">ตัวย่อ</th>
                                <th class="border px-2 py-1 text-left">ชื่อเต็ม</th>
                                <th class="border px-2 py-1 text-left">อยู่ใต้กอง</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="o in result.sample_new" :key="o.costctr">
                                <td class="border px-2 py-1">{{ o.costctr }}</td>
                                <td class="border px-2 py-1">{{ o.level }}</td>
                                <td class="border px-2 py-1">{{ o.abbr || "-" }}</td>
                                <td class="border px-2 py-1">{{ o.name }}</td>
                                <td class="border px-2 py-1">{{ o.parent || "-" }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </details>

            <details v-if="result.sample_changed.length" class="mb-3">
                <summary class="text-[13px] lg:text-sm font-semibold cursor-pointer">
                    ตัวอย่างหน่วยงานที่จะแก้ไข ({{ result.sample_changed.length }} จาก {{ willChange }})
                </summary>
                <!-- มือถือ (ต่ำกว่า 768px): การ์ดทีละรายการ บรรทัดละ 1 ฟิลด์ที่เปลี่ยน (เปลี่ยนกี่ฟิลด์การ์ดก็ยาวเท่านั้น) -->
                <ul class="md:hidden mt-2 space-y-2">
                    <li v-for="(o, i) in result.sample_changed" :key="'m' + i"
                        class="border border-line rounded-lg bg-white text-left overflow-hidden">
                        <p class="px-3 py-2 text-[13px] font-semibold text-navy">
                            {{ o.costctr }} <span class="text-xs font-normal text-slate-500">{{ o.level }}</span>
                        </p>
                        <div class="border-t border-line px-3 py-2">
                            <p class="mb-1 text-xs font-semibold text-slate-600">สิ่งที่เปลี่ยน (เดิม → ใหม่)</p>
                            <ChangeList :changes="o.changes" labeled />
                        </div>
                    </li>
                </ul>
                <div class="hidden md:block mt-2 overflow-x-auto">
                    <table class="w-full text-xs border">
                        <thead class="bg-gray-100">
                            <tr>
                                <th class="border px-2 py-1 text-left">รหัส</th>
                                <th class="border px-2 py-1 text-left">ระดับ</th>
                                <th class="border px-2 py-1 text-left">สิ่งที่เปลี่ยน (เดิม → ใหม่)</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="o in result.sample_changed" :key="o.costctr">
                                <td class="border px-2 py-1">{{ o.costctr }}</td>
                                <td class="border px-2 py-1">{{ o.level }}</td>
                                <td class="border px-2 py-1"><ChangeList :changes="o.changes" /></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </details>
        </section>

        <!-- ยืนยัน -->
        <section v-if="result" class="bg-white rounded-lg shadow p-3 lg:p-5">
            <h2 class="font-bold text-sm lg:text-lg mb-3">3. ยืนยันนำเข้า</h2>

            <div v-if="written" class="p-3 rounded bg-green-50 border border-green-200">
                <p class="font-semibold text-green-800">{{ result.message }}</p>
                <ul class="mt-1 text-[13px] lg:text-sm text-green-800 list-disc pl-5">
                    <li>ฝ่ายและหน่วยที่สูงกว่า: เพิ่ม {{ written.orgInserted }} · แก้ไข {{ written.orgUpdated }}</li>
                    <li>กองและแผนก: เพิ่ม {{ written.unitInserted }} · แก้ไข {{ written.unitUpdated }}</li>
                </ul>
                <p class="mt-2 text-xs text-green-700">
                    นำเข้าไฟล์เดิมซ้ำได้ ระบบจับคู่ด้วยรหัส Cost Center จึงแก้แถวเดิม ไม่สร้างซ้ำ
                </p>
            </div>

            <p v-else-if="noWorkReason === 'allSkipped'" class="p-3 rounded bg-red-50 border border-red-200 text-[13px] lg:text-sm text-red-800">
                ไม่มีแถวที่นำเข้าได้ ไฟล์นี้อาจไม่ใช่ไฟล์ผังองค์กร หรือมีปัญหาตามรายการด้านบน
                กรุณาแก้ไฟล์แล้วตรวจสอบใหม่
            </p>
            <p v-else-if="noWorkReason === 'partSkipped'" class="p-3 rounded bg-amber-50 border border-amber-200 text-[13px] lg:text-sm text-amber-800">
                ไม่มีข้อมูลใหม่หรือข้อมูลที่ต้องแก้ แถวที่เหลือ {{ skipped }} แถวถูกข้ามเพราะมีปัญหา
                (ดูรายการด้านบน)
            </p>
            <p v-else-if="noWorkReason === 'same'" class="p-3 rounded bg-mist border border-line text-[13px] lg:text-sm text-navy">
                ข้อมูลในระบบตรงกับไฟล์นี้แล้ว ไม่มีอะไรต้องนำเข้า
            </p>

            <template v-else>
                <button type="button" :disabled="!canConfirm" @click="confirmImport"
                    class="w-full bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded px-4 py-2.5 font-medium">
                    {{ busy ? "กำลังนำเข้า..." : "ยืนยันนำเข้า" }}
                </button>
                <p class="mt-2 text-xs text-gray-500">
                    ระบบจะอ่านไฟล์ใหม่อีกครั้งแล้วเขียนในคราวเดียว
                    ถ้าพังกลางทางจะย้อนกลับทั้งหมด ไม่เหลือข้อมูลค้างครึ่ง ๆ
                </p>
            </template>
        </section>
    </div>
</template>
