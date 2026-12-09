<!-- แท็บ "ผู้ใช้งาน" ของเมนูนำเข้าข้อมูล (views/ImportData.vue) นำเข้ารายชื่อผู้ใช้งานประจำปี
     ทำงาน 2 จังหวะ: ตรวจสอบ (ไม่เขียน) -> อ่านผล -> ยืนยัน (เขียนจริง) ผ่าน POST /import/users

     ตรรกะอยู่หลังบ้านที่ backend/services/userImport.js
     - จับคู่ด้วยรหัสพนักงาน คนเดิมแก้เฉพาะช่องที่เปลี่ยน คนที่ไม่อยู่ในไฟล์ไม่ถูกลบ
     - ไม่แตะรหัสผ่าน สถานะล็อก และสถานะเปิด/ปิดบัญชีของคนเดิม
     - คนใหม่ไม่มีรหัสผ่าน ตั้งเองผ่าน "สร้างรหัสผ่านครั้งแรก" (OTP ทางอีเมล)
     - ทุกคนในไฟล์ได้สิทธิ์ใช้งานของปีที่เลือก
     - แสดงรายชื่อที่จะได้/เสียสิทธิ์ superadmin ให้เห็นชัดก่อนยืนยัน -->
<script>
import Swal, { swalSummary } from "@/utils/swal";
import api from "@/services/api";
import ChangeList from "@/components/ChangeList.vue";

const thisYear = new Date().getFullYear() + 543;

export default {
    name: "UserImportPanel",
    components: { ChangeList },
    data() {
        return {
            file: null,
            year: thisYear,
            years: [thisYear - 1, thisYear, thisYear + 1],
            result: null,
            written: null,
            busy: false,
            error: "",
        };
    },
    computed: {
        s() {
            return this.result ? this.result.summary : null;
        },
        hasWork() {
            return !!this.s && this.s.willInsert + this.s.willUpdate + this.s.grantYear > 0;
        },
        noWorkReason() {
            if (!this.result || this.hasWork) return null;
            if (!this.s.unchanged) return "allSkipped";
            return this.s.skipped ? "partSkipped" : "same";
        },
        canConfirm() {
            return !!this.result && !this.written && !this.busy && this.hasWork;
        },
        problems() {
            if (!this.result) return [];
            const n = this.result.notes;
            const who = (x) => `แถว ${x.excelRow} · ${x.usercode || "(ไม่มีรหัส)"} ${x.name || ""}`;
            return [
                { label: "สังกัดไม่ถูกต้อง (ใช้ตัวย่อ และช่องที่ใหญ่กว่าต้องเป็นหน่วยแม่จริง)", rows: n.unknown_org.map((x) => `${who(x)} · ${x.detail}`) },
                { label: "สิทธิ์การใช้งานต้องเป็น admin หรือ superadmin", rows: n.unknown_role.map((x) => `${who(x)} · "${x.value}"`) },
                { label: "ข้อมูลไม่ผ่านการตรวจ", rows: n.invalid.map((x) => `${who(x)} · ${x.errors.join(", ")}`) },
                { label: "รหัสพนักงานซ้ำในไฟล์ (ใช้แถวแรก)", rows: n.duplicate_in_file.map((x) => `${who(x)} · ซ้ำกับแถว ${x.firstRow}`) },
            ].filter((x) => x.rows.length);
        },
        remarks() {
            if (!this.result) return [];
            const n = this.result.notes;
            const who = (x) => `${x.usercode} ${x.name || ""}`;
            return [
                { label: "บัญชีถูกปิดใช้งานอยู่ (อัปเดตข้อมูลให้ แต่ไม่เปิดบัญชีให้เอง)", rows: n.inactive.map(who) },
                { label: "ไฟล์ระบุให้คุณเป็น admin แต่ลดสิทธิ์ตัวเองไม่ได้ (คงเป็น superadmin)", rows: n.self_demote.map(who) },
            ].filter((x) => x.rows.length);
        },
    },
    methods: {
        onFilePick(event) {
            this.file = event.target.files[0] || null;
            this.result = null;
            this.written = null;
            this.error = "";
        },

        onYearChange() {
            // เปลี่ยนปีแล้วจำนวนที่ต้องให้สิทธิ์เปลี่ยน ต้องตรวจใหม่
            this.result = null;
            this.written = null;
        },

        async send(confirm) {
            if (!this.file) return;
            this.busy = true;
            this.error = "";
            try {
                const formData = new FormData();
                formData.append("file", this.file);
                formData.append("year", String(this.year));
                formData.append("confirm", confirm ? "true" : "false");
                const res = await api.post("/import/users", formData, {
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
            const ok = await Swal.fire({
                title: "ยืนยันนำเข้าผู้ใช้งาน?",
                html: swalSummary({
                    rows: [
                        { label: "เพิ่มผู้ใช้ใหม่", value: `${this.s.willInsert} คน` },
                        { label: "แก้ไขผู้ใช้เดิม", value: `${this.s.willUpdate} คน` },
                        // ชื่อสั้นให้พอดีจอมือถือ รายละเอียดอยู่บรรทัดรอง
                        { label: `ให้สิทธิ์ปี ${this.result.year}`, value: `${this.s.grantYear} คน`, sub: "เฉพาะคนที่ยังไม่มีสิทธิ์" },
                        { label: "ได้สิทธิ์ superadmin", value: this.s.gainSuper ? `${this.s.gainSuper} คน` : null },
                    ],
                    alerts: this.s.loseSuper
                        ? [{ type: "danger", text: `ถูกลดจาก superadmin เป็น admin ${this.s.loseSuper} คน` }]
                        : [],
                    notes: ["คนที่ไม่อยู่ในไฟล์คงไว้ตามเดิม ไม่ลบ"],
                }),
                icon: "question",
                showCancelButton: true,
                confirmButtonText: "ยืนยันนำเข้า",
                cancelButtonText: "ยกเลิก",
            });
            if (!ok.isConfirmed) return;
            await this.send(true);
        },
    },
};
</script>

<template>
    <div>
        <!-- ขั้นเลือกไฟล์ -->
        <section class="bg-white rounded-lg shadow p-3 lg:p-5 mb-4">
            <h2 class="font-bold text-sm lg:text-lg mb-3">1. เลือกปีและไฟล์ Excel รายชื่อผู้ใช้งาน</h2>

            <label class="block mb-3 max-w-xs">
                <span class="text-[13px] lg:text-sm text-slate-600">รายชื่อของปี (พ.ศ.) ทุกคนในไฟล์จะได้สิทธิ์ใช้งานปีนี้</span>
                <select v-model.number="year" @change="onYearChange"
                    class="mt-1 w-full bg-white border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy">
                    <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
                </select>
            </label>

            <input type="file" accept=".xlsx,.xlsm" @change="onFilePick" class="block w-full text-[13px] lg:text-sm border rounded p-2" />

            <p class="mt-2 text-xs text-gray-500">
                ไฟล์ .xlsx ขนาดไม่เกิน 10 MB · หัวตารางแถวที่ 1 ข้อมูลเริ่มแถวที่ 2 ·
                คอลัมน์: รหัสพนักงาน, ชื่อ-สกุล, อีเมล, ฝ่าย/ผช./สายงาน, กอง, แผนก (ตัวย่อ), ตำแหน่ง, เบอร์มือถือ,
                สิทธิ์การใช้งาน (admin / superadmin) · ลำดับคอลัมน์สลับได้ ระบบหาจากชื่อหัวตาราง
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
            <h2 class="font-bold text-sm lg:text-lg mb-1">2. ผลการตรวจ (รายชื่อปี {{ result.year }})</h2>
            <p class="text-xs text-gray-500 mb-3">
                ชีต "{{ result.file.sheet_name }}" · อ่านได้ {{ result.file.rows_read }} แถว ·
                ผู้ใช้ในระบบตอนนี้ {{ result.existing_count }} คน
            </p>

            <div class="grid grid-cols-4 gap-1.5 lg:gap-3 mb-3">
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-green-700">{{ s.willInsert }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight">เพิ่มใหม่</div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-blue-700">{{ s.willUpdate }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">แก้ไข</span><span class="hidden md:inline">แก้ไขผู้ใช้เดิม</span></div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-gray-500">{{ s.unchanged }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">เหมือนเดิม</span><span class="hidden md:inline">เหมือนเดิม (ไม่เขียนซ้ำ)</span></div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold" :class="s.skipped ? 'text-red-700' : 'text-gray-400'">{{ s.skipped }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">ข้าม</span><span class="hidden md:inline">ข้าม (มีปัญหา)</span></div>
                </div>
            </div>
            <p class="mb-4 text-xs text-gray-600">
                จะให้สิทธิ์ใช้งานปี {{ result.year }} เพิ่ม {{ s.grantYear }} คน (คนที่มีสิทธิ์ปีนี้อยู่แล้วไม่นับ) ·
                ผู้ใช้ในระบบที่ไม่อยู่ในไฟล์ {{ s.notInFile }} คน คงไว้ตามเดิม
            </p>

            <!-- สิทธิ์ superadmin ต้องเห็นชัดก่อนกดยืนยัน -->
            <div v-if="result.gain_super.length || result.lose_super.length"
                class="mb-4 p-3 rounded bg-mist border border-navy/40 text-[13px] lg:text-sm text-navy">
                <p class="font-semibold mb-1">การเปลี่ยนแปลงสิทธิ์ superadmin (ตรวจให้แน่ใจก่อนยืนยัน)</p>
                <p v-if="result.gain_super.length">
                    จะได้สิทธิ์ superadmin:
                    {{ result.gain_super.map((u) => `${u.usercode} ${u.name}${u.isNew ? " (คนใหม่)" : ""}`).join(", ") }}
                </p>
                <p v-if="result.lose_super.length" class="text-red-700">
                    จะถูกลดเป็น admin: {{ result.lose_super.map((u) => `${u.usercode} ${u.name}`).join(", ") }}
                </p>
            </div>

            <div v-for="(p, i) in problems" :key="`p${i}`" class="mb-3 p-3 rounded bg-red-50 border border-red-200">
                <p class="text-[13px] lg:text-sm font-semibold text-red-800">{{ p.label }} ({{ p.rows.length }})</p>
                <ul class="mt-1 text-xs text-red-700 list-disc pl-5 space-y-0.5">
                    <li v-for="(r, k) in p.rows.slice(0, 10)" :key="k">{{ r }}</li>
                </ul>
                <p v-if="p.rows.length > 10" class="mt-1 text-xs text-red-600">... และอีก {{ p.rows.length - 10 }} แถว</p>
            </div>

            <div v-for="(p, i) in remarks" :key="`r${i}`" class="mb-3 p-3 rounded bg-amber-50 border border-amber-200">
                <p class="text-[13px] lg:text-sm font-semibold text-amber-800">{{ p.label }} ({{ p.rows.length }})</p>
                <p class="mt-1 text-xs text-amber-700">
                    {{ p.rows.slice(0, 12).join(", ") }}
                    <span v-if="p.rows.length > 12">... และอีก {{ p.rows.length - 12 }} คน</span>
                </p>
            </div>

            <details v-if="result.sample_inserts.length" class="mb-3">
                <summary class="text-[13px] lg:text-sm font-semibold cursor-pointer">
                    ตัวอย่างผู้ใช้ที่จะเพิ่ม ({{ result.sample_inserts.length }} จาก {{ s.willInsert }})
                </summary>
                <!-- มือถือ (ต่ำกว่า 768px): การ์ดทีละรายการ ป้ายกำกับ " :" แบบหน้าอื่น -->
                <ul class="md:hidden mt-2 space-y-2">
                    <li v-for="(u, i) in result.sample_inserts" :key="'m' + i"
                        class="border border-line rounded-lg bg-white text-left overflow-hidden">
                        <p class="px-3 py-2 text-[13px] font-semibold text-navy">
                            {{ u.usercode }} <span class="text-xs font-normal text-slate-500">{{ u.name }}</span>
                        </p>
                        <div class="border-t border-line px-3 py-2 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                            <span class="text-xs text-slate-500">สังกัด :</span>
                            <span class="text-navy break-words min-w-0">{{ u.org_label || "-" }}</span>
                            <span class="text-xs text-slate-500">ตำแหน่ง :</span>
                            <span class="text-navy break-words min-w-0">{{ u.position || "-" }}</span>
                            <span class="text-xs text-slate-500">อีเมล :</span>
                            <span class="text-navy break-words min-w-0"><span class="break-all">{{ u.email || "-" }}</span></span>
                            <span class="text-xs text-slate-500">สิทธิ์ :</span>
                            <span class="text-navy break-words min-w-0">{{ u.role }}</span>
                        </div>
                    </li>
                </ul>
                <div class="hidden md:block mt-2 overflow-x-auto">
                    <table class="w-full text-xs border">
                        <thead class="bg-gray-100">
                            <tr>
                                <th class="border px-2 py-1 text-left">รหัสพนักงาน</th>
                                <th class="border px-2 py-1 text-left">ชื่อ-สกุล</th>
                                <th class="border px-2 py-1 text-left">สังกัด</th>
                                <th class="border px-2 py-1 text-left">ตำแหน่ง</th>
                                <th class="border px-2 py-1 text-left">อีเมล</th>
                                <th class="border px-2 py-1 text-left">สิทธิ์</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="u in result.sample_inserts" :key="u.usercode">
                                <td class="border px-2 py-1">{{ u.usercode }}</td>
                                <td class="border px-2 py-1">{{ u.name }}</td>
                                <td class="border px-2 py-1">{{ u.org_label }}</td>
                                <td class="border px-2 py-1">{{ u.position || "-" }}</td>
                                <td class="border px-2 py-1">{{ u.email || "-" }}</td>
                                <td class="border px-2 py-1">{{ u.role }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </details>

            <details v-if="result.sample_updates.length" class="mb-3">
                <summary class="text-[13px] lg:text-sm font-semibold cursor-pointer">
                    ตัวอย่างผู้ใช้ที่จะแก้ไข ({{ result.sample_updates.length }} จาก {{ s.willUpdate }})
                </summary>
                <!-- มือถือ (ต่ำกว่า 768px): การ์ดทีละรายการ บรรทัดละ 1 ฟิลด์ที่เปลี่ยน (เปลี่ยนกี่ฟิลด์การ์ดก็ยาวเท่านั้น) -->
                <ul class="md:hidden mt-2 space-y-2">
                    <li v-for="(u, i) in result.sample_updates" :key="'m' + i"
                        class="border border-line rounded-lg bg-white text-left overflow-hidden">
                        <p class="px-3 py-2 text-[13px] font-semibold text-navy">
                            {{ u.usercode }} <span class="text-xs font-normal text-slate-500">{{ u.name }}</span>
                        </p>
                        <div class="border-t border-line px-3 py-2">
                            <p class="mb-1 text-xs font-semibold text-slate-600">สิ่งที่เปลี่ยน (เดิม → ใหม่)</p>
                            <ChangeList :changes="u.changes" labeled />
                        </div>
                    </li>
                </ul>
                <div class="hidden md:block mt-2 overflow-x-auto">
                    <table class="w-full text-xs border">
                        <thead class="bg-gray-100">
                            <tr>
                                <th class="border px-2 py-1 text-left">รหัสพนักงาน</th>
                                <th class="border px-2 py-1 text-left">ชื่อ-สกุล</th>
                                <th class="border px-2 py-1 text-left">สิ่งที่เปลี่ยน (เดิม → ใหม่)</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="u in result.sample_updates" :key="u.usercode">
                                <td class="border px-2 py-1">{{ u.usercode }}</td>
                                <td class="border px-2 py-1">{{ u.name }}</td>
                                <td class="border px-2 py-1"><ChangeList :changes="u.changes" /></td>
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
                    <li>เพิ่มใหม่ {{ written.inserted }} คน · แก้ไข {{ written.updated }} คน</li>
                    <li>ให้สิทธิ์ใช้งานปี {{ result.year }} เพิ่ม {{ written.yearGranted }} คน</li>
                </ul>
                <p class="mt-2 text-xs text-green-700">
                    ผู้ใช้ใหม่ยังไม่มีรหัสผ่าน ให้กด "สร้างรหัสผ่านครั้งแรก" ที่หน้าเข้าสู่ระบบ แล้วรับ OTP ทางอีเมล
                </p>
            </div>

            <p v-else-if="noWorkReason === 'allSkipped'" class="p-3 rounded bg-red-50 border border-red-200 text-[13px] lg:text-sm text-red-800">
                ไม่มีแถวที่นำเข้าได้ ไฟล์นี้อาจไม่ใช่ไฟล์ผู้ใช้งาน หรือมีปัญหาตามรายการด้านบน กรุณาแก้ไฟล์แล้วตรวจสอบใหม่
            </p>
            <p v-else-if="noWorkReason === 'partSkipped'" class="p-3 rounded bg-amber-50 border border-amber-200 text-[13px] lg:text-sm text-amber-800">
                ไม่มีข้อมูลใหม่หรือข้อมูลที่ต้องแก้ แถวที่เหลือ {{ s.skipped }} แถวถูกข้ามเพราะมีปัญหา (ดูรายการด้านบน)
            </p>
            <p v-else-if="noWorkReason === 'same'" class="p-3 rounded bg-mist border border-line text-[13px] lg:text-sm text-navy">
                ข้อมูลในระบบตรงกับไฟล์นี้แล้ว และทุกคนมีสิทธิ์ปี {{ result.year }} แล้ว ไม่มีอะไรต้องนำเข้า
            </p>

            <template v-else>
                <button type="button" :disabled="!canConfirm" @click="confirmImport"
                    class="w-full bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded px-4 py-2.5 font-medium">
                    {{ busy ? "กำลังนำเข้า..." : "ยืนยันนำเข้า" }}
                </button>
                <p class="mt-2 text-xs text-gray-500">
                    ระบบจะอ่านไฟล์ใหม่อีกครั้งแล้วเขียนในคราวเดียว ถ้าพังกลางทางจะย้อนกลับทั้งหมด
                </p>
            </template>
        </section>
    </div>
</template>
