<!-- แท็บ "ยานพาหนะ" ของเมนูนำเข้าข้อมูล (views/ImportData.vue) นำเข้ารายการรถจากไฟล์ Excel
     ทำงาน 2 จังหวะ: ตรวจสอบ (ไม่เขียน) -> อ่านผล -> ยืนยัน (เขียนจริง) ผ่าน POST /import/vehicles

     เบราว์เซอร์ถือ object ไฟล์ไว้ในตัวแปรอยู่แล้ว การส่งไฟล์ซ้ำตอนยืนยัน
     จึงเกิดเบื้องหลัง ผู้ใช้ไม่ต้องเลือกไฟล์ใหม่
     ที่ทำแบบนี้เพราะ HTTP ไม่จำสถานะ ถ้าไม่ส่งไฟล์ไปด้วยเซิร์ฟเวอร์จะไม่รู้ว่ายืนยันอะไร

     ตรรกะอยู่หลังบ้านที่ backend/services/vehicleImport.js
     รถที่จับคู่ได้ (ด้วยหมายเลขคัสซี) และข้อมูลเหมือนเดิมทุกช่อง จะไม่ถูกเขียนทับ -->
<script>
import Swal, { swalSummary } from "@/utils/swal";
import api from "@/services/api";
import ChangeList from "@/components/ChangeList.vue";

export default {
    name: "VehicleImportPanel",
    components: { ChangeList },
    data() {
        return {
            file: null,
            result: null,      // ผลจากเฟสตรวจสอบ
            written: null,     // ผลจากเฟสยืนยัน
            retireMissing: false,
            busy: false,
            error: "",
            showMissing: false,
        };
    },
    computed: {
        // ปัญหาที่ทำให้บางแถวถูกข้าม ต่างจากข้อสังเกตที่ไม่ได้ขวางการนำเข้า
        problems() {
            if (!this.result) return [];
            const n = this.result.notes;
            return [
                {
                    label: "ไม่มีหมายเลขคัสซี จึงจับคู่กับยานพาหนะในระบบไม่ได้ กรุณาเติมในไฟล์แล้วตรวจสอบใหม่",
                    rows: n.no_chassis,
                },
                { label: "หมายเลขคัสซีซ้ำกันในไฟล์", rows: n.duplicate_in_file },
                { label: "ตัวย่อสังกัดไม่ตรงกับผังองค์กร", rows: n.unknown_org },
                { label: "ข้อมูลไม่ผ่านการตรวจ", rows: n.invalid },
                { label: "ทะเบียนซ้ำกับยานพาหนะคันอื่นในระบบ", rows: n.plate_taken },
                { label: "เลข กฟผ. ซ้ำกับยานพาหนะคันอื่นในระบบ", rows: n.asset_taken },
            ].filter((x) => x.rows.length);
        },
        remarks() {
            if (!this.result) return [];
            const n = this.result.notes;
            return [
                { label: "ยานพาหนะที่เปลี่ยนทะเบียนหรือเลข กฟผ. (อัปเดตบนยานพาหนะคันเดิม)", rows: n.identity_changed },
                {
                    label: "ยานพาหนะที่ระงับการใช้งานชั่วคราวแต่มีในไฟล์ (ไม่เปลี่ยนสถานะให้ ถ้าจะใช้งานให้เปลี่ยนที่หน้าจัดการยานพาหนะ)",
                    rows: n.paused_but_in_file,
                },
                {
                    label: "ยานพาหนะที่บันทึกว่าจำหน่ายแล้วแต่มีในไฟล์ (ไม่เปลี่ยนสถานะให้)",
                    rows: n.disposed_but_in_file,
                },
            ].filter((x) => x.rows.length);
        },
        // มีอะไรต้องเขียนไหม (รถที่เหมือนเดิมทุกช่องไม่นับ เพราะไม่ถูกเขียนทับ)
        hasWork() {
            if (!this.result) return false;
            const s = this.result.summary;
            return s.willInsert + s.willUpdate > 0 || (this.retireMissing && s.missingCount > 0);
        },
        // ไม่มีอะไรต้องเขียน เพราะอะไร (ใช้เลือกข้อความในส่วนยืนยัน)
        //   same        ทุกแถวเหมือนเดิม ไม่มีแถวถูกข้าม
        //   allSkipped  ไม่มีแถวที่ใช้ได้เลย เช่น เลือกไฟล์ผิดชนิด
        //   partSkipped บางแถวเหมือนเดิม ที่เหลือถูกข้ามเพราะมีปัญหา
        noWorkReason() {
            if (!this.result || this.hasWork) return null;
            const s = this.result.summary;
            if (!s.unchanged) return "allSkipped";
            return s.skipped ? "partSkipped" : "same";
        },
        canConfirm() {
            return !!this.result && !this.written && !this.busy && this.hasWork;
        },
    },
    methods: {
        onFilePick(event) {
            this.file = event.target.files[0] || null;
            // เปลี่ยนไฟล์แล้วผลเดิมใช้ไม่ได้ ต้องกดตรวจสอบใหม่
            this.result = null;
            this.written = null;
            this.error = "";
            this.retireMissing = false;
        },

        async send(confirm) {
            if (!this.file) return;

            this.busy = true;
            this.error = "";

            try {
                const formData = new FormData();
                formData.append("file", this.file);
                formData.append("confirm", confirm ? "true" : "false");
                formData.append("retire_missing", this.retireMissing ? "true" : "false");

                const res = await api.post("/import/vehicles", formData, {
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
            const s = this.result.summary;
            const retire = this.retireMissing && s.missingCount;

            const confirm = await Swal.fire({
                title: "ยืนยันนำเข้าข้อมูล?",
                html: swalSummary({
                    rows: [
                        { label: "เพิ่มยานพาหนะใหม่", value: `${s.willInsert} คัน` },
                        { label: "แก้ไขยานพาหนะเดิม", value: `${s.willUpdate} คัน` },
                    ],
                    alerts: retire
                        ? [{ type: "warn", text: `ตั้งเป็นระงับการใช้งานชั่วคราว ${s.missingCount} คัน (ไม่อยู่ในไฟล์)` }]
                        : [],
                    notes: retire ? [] : ["ยานพาหนะที่ไม่มีในไฟล์คงไว้ตามเดิม"],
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
            <h2 class="font-bold text-sm lg:text-lg mb-3">1. เลือกไฟล์ Excel</h2>

            <input type="file" accept=".xlsx,.xlsm" @change="onFilePick"
                class="block w-full text-[13px] lg:text-sm border rounded p-2" />

            <p class="mt-2 text-xs text-gray-500">
                ไฟล์ .xlsx ขนาดไม่เกิน 10 MB · หัวตาราง 2 บรรทัด ข้อมูลเริ่มแถวที่ 4 ·
                คอลัมน์: สังกัด, เลข กฟผ., ทะเบียนยานพาหนะ, จังหวัด, ชื่อยานพาหนะ,
                หมายเลขเครื่องยนต์, หมายเลขคัสซี, ลักษณะ/ประเภท, วันจดทะเบียน, สี (คอลัมน์ K)
            </p>

            <button type="button" :disabled="!file || busy" @click="send(false)"
                class="mt-3 bg-slate-700 hover:bg-slate-800 disabled:opacity-50 text-white rounded px-4 py-2 text-[13px] lg:text-sm font-medium">
                {{ busy && !written ? "กำลังตรวจสอบ..." : "ตรวจสอบไฟล์" }}
            </button>

            <p class="mt-2 text-xs text-gray-500">
                การตรวจสอบไม่เขียนฐานข้อมูล ดูผลก่อนแล้วค่อยกดยืนยัน
            </p>

            <p v-if="error" class="mt-3 p-2 rounded bg-red-100 text-red-800 text-[13px] lg:text-sm">{{ error }}</p>
        </section>

        <!-- ผลการตรวจ -->
        <section v-if="result" class="bg-white rounded-lg shadow p-3 lg:p-5 mb-4">
            <h2 class="font-bold text-sm lg:text-lg mb-1">2. ผลการตรวจ</h2>
            <p class="text-xs text-gray-500 mb-3">
                ชีต "{{ result.file.sheet_name }}" · อ่านได้ {{ result.file.rows_read }} แถว ·
                ยานพาหนะในฐานข้อมูลตอนนี้ {{ result.existing_count }} คัน
            </p>

            <div class="grid grid-cols-4 gap-1.5 lg:gap-3 mb-4">
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-green-700">{{ result.summary.willInsert }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight">เพิ่มใหม่</div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-blue-700">{{ result.summary.willUpdate }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">แก้ไข</span><span class="hidden md:inline">แก้ไขยานพาหนะเดิม</span></div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold text-gray-500">{{ result.summary.unchanged }}</div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">เหมือนเดิม</span><span class="hidden md:inline">เหมือนเดิม (ไม่เขียนซ้ำ)</span></div>
                </div>
                <div class="border rounded px-1 py-1.5 lg:p-3 text-center">
                    <div class="text-lg lg:text-2xl font-bold" :class="result.summary.skipped ? 'text-red-700' : 'text-gray-400'">
                        {{ result.summary.skipped }}
                    </div>
                    <div class="text-[11px] lg:text-xs text-gray-600 leading-tight"><span class="md:hidden">ข้าม</span><span class="hidden md:inline">ข้าม (มีปัญหา)</span></div>
                </div>
            </div>
            <p v-if="result.summary.movedOrg" class="-mt-2 mb-4 text-xs text-orange-700">
                ในจำนวนที่แก้ไข มียานพาหนะย้ายสังกัด {{ result.summary.movedOrg }} คัน
            </p>

            <!-- ปัญหาที่ทำให้แถวถูกข้าม -->
            <div v-for="(p, i) in problems" :key="`p${i}`"
                class="mb-3 p-3 rounded bg-red-50 border border-red-200">
                <p class="text-[13px] lg:text-sm font-semibold text-red-800">{{ p.label }} ({{ p.rows.length }})</p>
                <ul class="mt-1 text-xs text-red-700 list-disc pl-5 space-y-0.5">
                    <li v-for="(r, k) in p.rows.slice(0, 10)" :key="k">
                        แถว {{ r.excelRow }}
                        <span v-if="r.asset_no"> · {{ r.asset_no }}</span>
                        <span v-if="r.chassis_no"> · คัสซี {{ r.chassis_no }}</span>
                        <span v-if="!r.asset_no && !r.chassis_no && r.plate && !r.ownerAsset"> · {{ r.plate }}</span>
                        <span v-if="r.detail"> · {{ r.detail }}</span>
                        <span v-if="r.orgAbbr"> · สังกัด "{{ r.orgAbbr }}"</span>
                        <span v-if="r.ownerAsset"> · {{ r.plate }} (ของ {{ r.ownerAsset }})</span>
                        <span v-if="r.errors"> · {{ r.errors.join(", ") }}</span>
                    </li>
                </ul>
                <p v-if="p.rows.length > 10" class="mt-1 text-xs text-red-600">
                    ... และอีก {{ p.rows.length - 10 }} แถว
                </p>
            </div>

            <!-- ข้อสังเกตที่ไม่ขวางการนำเข้า -->
            <div v-for="(p, i) in remarks" :key="`r${i}`"
                class="mb-3 p-3 rounded bg-amber-50 border border-amber-200">
                <p class="text-[13px] lg:text-sm font-semibold text-amber-800">{{ p.label }} ({{ p.rows.length }})</p>
                <p class="mt-1 text-xs text-amber-700">
                    {{ p.rows.slice(0, 12).map((r) => r.text || r.asset_no || r.plate).join(", ") }}
                    <span v-if="p.rows.length > 12">... และอีก {{ p.rows.length - 12 }} คัน</span>
                </p>
            </div>

            <!-- ยานพาหนะที่ไม่อยู่ในไฟล์ -->
            <div v-if="result.summary.missingCount"
                class="mb-4 p-3 rounded bg-orange-50 border border-orange-200">
                <p class="text-[13px] lg:text-sm font-semibold text-orange-900">
                    ยานพาหนะ {{ result.summary.missingCount }} คันอยู่ในฐานข้อมูลแต่ไม่อยู่ในไฟล์นี้
                </p>
                <p class="mt-1 text-xs text-orange-800">
                    การไม่อยู่ในไฟล์ไม่ได้แปลว่ายานพาหนะถูกจำหน่าย ไฟล์อาจเป็นบัญชีบางส่วน
                    ระบบจึงไม่เปลี่ยนสถานะให้เอง
                </p>

                <button type="button" @click="showMissing = !showMissing"
                    class="mt-2 text-xs underline text-orange-900">
                    {{ showMissing ? "ซ่อนรายชื่อ" : `ดูรายชื่อทั้ง ${result.summary.missingCount} คัน` }}
                </button>

                <ul v-if="showMissing"
                    class="mt-2 max-h-56 overflow-y-auto text-xs text-orange-900 bg-white border rounded p-2 space-y-0.5">
                    <li v-for="m in result.missing" :key="m.vehicle_id">
                        {{ m.asset_no || "(ไม่มีเลข กฟผ.)" }} · {{ m.plate }} · {{ m.orgid }}
                    </li>
                </ul>

                <label class="mt-3 flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" v-model="retireMissing" :disabled="!!written" class="mt-0.5 shrink-0" />
                    <span class="text-[13px] lg:text-sm text-orange-900">
                        ตั้งยานพาหนะ {{ result.summary.missingCount }} คันนี้เป็น "ระงับการใช้งานชั่วคราว"
                        <span class="block text-xs">
                            ติ๊กเฉพาะเมื่อมั่นใจว่าไฟล์นี้เป็นบัญชียานพาหนะทั้งหมด ไม่ใช่บางส่วน ·
                            ยานพาหนะที่ระงับการใช้งานชั่วคราวจะไม่โผล่ในรายการสร้างแผนตรวจ
                            แต่ประวัติการตรวจเดิมยังอยู่ครบ และเปลี่ยนกลับเป็นใช้งานได้ที่หน้าจัดการยานพาหนะ
                        </span>
                    </span>
                </label>
            </div>

            <!-- ตัวอย่างแถว ให้ตรวจตาว่า map ถูกไหม -->
            <details v-if="result.sample_inserts.length" class="mb-3">
                <summary class="text-[13px] lg:text-sm font-semibold cursor-pointer">
                    ตัวอย่างยานพาหนะที่จะเพิ่ม ({{ result.sample_inserts.length }} จาก {{ result.summary.willInsert }})
                </summary>
                <!-- มือถือ (ต่ำกว่า 768px): การ์ดทีละรายการ ป้ายกำกับ " :" แบบหน้าอื่น -->
                <ul class="md:hidden mt-2 space-y-2">
                    <li v-for="(v, i) in result.sample_inserts" :key="'m' + i"
                        class="border border-line rounded-lg bg-white text-left overflow-hidden">
                        <p class="px-3 py-2 text-[13px] font-semibold text-navy">
                            {{ v.asset_no || "-" }} <span class="text-xs font-normal text-slate-500">{{ v.plate_no }} {{ v.plate_province }}</span>
                        </p>
                        <div class="border-t border-line px-3 py-2 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                            <span class="text-xs text-slate-500">ชื่อยานพาหนะ :</span>
                            <span class="text-navy break-words min-w-0">{{ v.brand || "-" }}</span>
                            <span class="text-xs text-slate-500">แบบตรวจ :</span>
                            <span class="text-navy break-words min-w-0">แบบ {{ v.form_id }}</span>
                            <span class="text-xs text-slate-500">ฝ่าย :</span>
                            <span class="text-navy break-words min-w-0">{{ v.orgid }}</span>
                            <span class="text-xs text-slate-500">กอง/แผนก :</span>
                            <span class="text-navy break-words min-w-0">{{ v.unit_id || "-" }}</span>
                            <span class="text-xs text-slate-500">วันจดทะเบียน :</span>
                            <span class="text-navy break-words min-w-0">{{ v.first_use_date || "-" }}</span>
                            <span class="text-xs text-slate-500">สี :</span>
                            <span class="text-navy break-words min-w-0">{{ v.color || "-" }}</span>
                        </div>
                    </li>
                </ul>
                <div class="hidden md:block mt-2 overflow-x-auto">
                    <table class="w-full text-xs border">
                        <thead class="bg-gray-100">
                            <tr>
                                <th class="border px-2 py-1 text-left">เลข กฟผ.</th>
                                <th class="border px-2 py-1 text-left">ทะเบียน</th>
                                <th class="border px-2 py-1 text-left">ชื่อยานพาหนะ</th>
                                <th class="border px-2 py-1 text-left">แบบตรวจ</th>
                                <th class="border px-2 py-1 text-left">ฝ่าย</th>
                                <th class="border px-2 py-1 text-left">กอง/แผนก</th>
                                <th class="border px-2 py-1 text-left">วันจดทะเบียน</th>
                                <th class="border px-2 py-1 text-left">สี</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(v, i) in result.sample_inserts" :key="i">
                                <td class="border px-2 py-1">{{ v.asset_no }}</td>
                                <td class="border px-2 py-1">{{ v.plate_no }} {{ v.plate_province }}</td>
                                <td class="border px-2 py-1">{{ v.brand }}</td>
                                <td class="border px-2 py-1">แบบ {{ v.form_id }}</td>
                                <td class="border px-2 py-1">{{ v.orgid }}</td>
                                <td class="border px-2 py-1">{{ v.unit_id || "-" }}</td>
                                <td class="border px-2 py-1">{{ v.first_use_date }}</td>
                                <td class="border px-2 py-1">{{ v.color || "-" }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </details>

            <details v-if="result.sample_updates.length" class="mb-3">
                <summary class="text-[13px] lg:text-sm font-semibold cursor-pointer">
                    ตัวอย่างยานพาหนะที่จะแก้ไข ({{ result.sample_updates.length }} จาก {{ result.summary.willUpdate }})
                </summary>
                <!-- มือถือ (ต่ำกว่า 768px): การ์ดทีละรายการ บรรทัดละ 1 ฟิลด์ที่เปลี่ยน (เปลี่ยนกี่ฟิลด์การ์ดก็ยาวเท่านั้น) -->
                <ul class="md:hidden mt-2 space-y-2">
                    <li v-for="(v, i) in result.sample_updates" :key="'m' + i"
                        class="border border-line rounded-lg bg-white text-left overflow-hidden">
                        <p class="px-3 py-2 text-[13px] font-semibold text-navy">
                            {{ v.asset_no || "-" }} <span class="text-xs font-normal text-slate-500">{{ v.plate_no }} {{ v.plate_province }}</span>
                        </p>
                        <div class="border-t border-line px-3 py-2">
                            <p class="mb-1 text-xs font-semibold text-slate-600">สิ่งที่เปลี่ยน (เดิม → ใหม่)</p>
                            <ChangeList :changes="v.changes" labeled />
                        </div>
                    </li>
                </ul>
                <div class="hidden md:block mt-2 overflow-x-auto">
                    <table class="w-full text-xs border">
                        <thead class="bg-gray-100">
                            <tr>
                                <th class="border px-2 py-1 text-left">เลข กฟผ.</th>
                                <th class="border px-2 py-1 text-left">ทะเบียน</th>
                                <th class="border px-2 py-1 text-left">สิ่งที่เปลี่ยน (เดิม → ใหม่)</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(v, i) in result.sample_updates" :key="i">
                                <td class="border px-2 py-1">{{ v.asset_no }}</td>
                                <td class="border px-2 py-1">{{ v.plate_no }} {{ v.plate_province }}</td>
                                <td class="border px-2 py-1"><ChangeList :changes="v.changes" /></td>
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
                    <li>เพิ่มใหม่ {{ written.inserted }} คัน</li>
                    <li>แก้ไข {{ written.updated }} คัน</li>
                    <li v-if="written.retired">ตั้งเป็นระงับการใช้งานชั่วคราว {{ written.retired }} คัน</li>
                </ul>
                <p class="mt-2 text-xs text-green-700">
                    นำเข้าไฟล์เดิมซ้ำได้ ระบบจับคู่ด้วยหมายเลขคัสซี จึงแก้แถวเดิม ไม่สร้างซ้ำ
                    และไม่เขียนทับยานพาหนะที่ข้อมูลเหมือนเดิม
                </p>
            </div>

            <p v-else-if="noWorkReason === 'allSkipped'" class="p-3 rounded bg-red-50 border border-red-200 text-[13px] lg:text-sm text-red-800">
                ไม่มีแถวที่นำเข้าได้ ไฟล์นี้อาจไม่ใช่ไฟล์ยานพาหนะ หรือมีปัญหาตามรายการด้านบน
                กรุณาแก้ไฟล์แล้วตรวจสอบใหม่
            </p>
            <p v-else-if="noWorkReason === 'partSkipped'" class="p-3 rounded bg-amber-50 border border-amber-200 text-[13px] lg:text-sm text-amber-800">
                ไม่มีข้อมูลใหม่หรือข้อมูลที่ต้องแก้ แถวที่เหลือ {{ result.summary.skipped }} แถวถูกข้ามเพราะมีปัญหา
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
