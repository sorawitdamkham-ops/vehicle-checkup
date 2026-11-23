<!-- เมนู "แก้ไขเกณฑ์คะแนน" (เฉพาะ superadmin)
     แก้ได้ 4 อย่างต่อแบบตรวจ: ช่วงอายุรถ ช่วงเลขไมล์ เกณฑ์ไม่ควรใช้งานต่อ อายุที่ต้องตรวจ ตรอ.
     หมวด ข้อย่อย และคะแนนเต็มแก้ที่นี่ไม่ได้ เพราะพิมพ์อยู่ในแบบฟอร์ม PDF (ดู edit_vehicle_inspection.txt)

     อายุรถกรอกเป็น "ปีเต็ม" แล้วแปลงเป็นเดือน (x12) ตอนบันทึก เพราะฐานข้อมูลและสูตรคำนวณใช้เดือน
     (ผู้แก้ไม่ต้องคูณ 12 เอง เกณฑ์จริงของ กฟผ. เป็นปีเต็มทั้งหมด)

     ช่วงคะแนนแก้เป็น "ขอบบน + คะแนน" ทีละแถว ขอบล่างคำนวณจากแถวก่อนหน้าให้เอง
     ช่วงจึงต่อกันพอดีเสมอ ไม่มีช่องว่างหรือซ้อนกัน แถวสุดท้ายเป็น "ขึ้นไป" เสมอ
     หลังบ้านตรวจซ้ำอีกชั้น (backend/services/criteriaService.js)

     เกณฑ์ใหม่มีผลกับรอบตรวจที่กด "เริ่มตรวจ" หลังบันทึกเท่านั้น
     รอบที่เริ่มไปแล้วมีสำเนาเกณฑ์ของตัวเอง คะแนนจึงไม่ขยับ -->
<script>
import Swal from "sweetalert2";
import api from "@/services/api";
import BusySpinner from "@/components/BusySpinner.vue";

const TYPES = ["AGE", "MILEAGE"];
const MONTHS_PER_YEAR = 12;

// ค่าในหน้าแก้ไขของอายุเป็นปี ค่าในฐานข้อมูลเป็นเดือน
const toYears = (months) => (months === null ? null : Number(months) / MONTHS_PER_YEAR);
const toMonths = (years) => (years === null || years === "" ? years : Number(years) * MONTHS_PER_YEAR);

// แถวจากหลังบ้าน (over/up_to) -> แถวในหน้าแก้ไข (up_to + score) เรียงจากช่วงแรก
// อายุแปลงเดือน -> ปี ให้กรอกง่าย
function toRows(bands, type) {
    return bands
        .filter((b) => b.band_type === type)
        .sort((a, b) => (a.over_value ?? -1) - (b.over_value ?? -1))
        .map((b) => ({ up_to: type === "AGE" ? toYears(b.up_to_value) : b.up_to_value, score: b.score }));
}

// แถวในหน้าแก้ไข -> ช่วงที่ส่งให้หลังบ้าน ขอบล่างของแต่ละแถว = ขอบบนของแถวก่อน
// อายุแปลงปี -> เดือน กลับก่อนส่ง
function toBands(rows, type) {
    const conv = type === "AGE" ? toMonths : (v) => v;
    return rows.map((r, i) => ({
        over_value: i === 0 ? null : conv(rows[i - 1].up_to),
        up_to_value: i === rows.length - 1 ? null : conv(r.up_to),
        score: r.score,
    }));
}

const draftOf = (form) => ({
    unfit_threshold: form.unfit_threshold,
    tor_years: toYears(form.tor_min_age_months),
    AGE: toRows(form.bands, "AGE"),
    MILEAGE: toRows(form.bands, "MILEAGE"),
});

export default {
    name: "CriteriaManage",
    components: { BusySpinner },
    data() {
        return {
            forms: [],
            logs: [],
            formId: null,
            draft: null,
            savedJson: "",
            loading: true,
            saving: false,
            error: "",
            serverErrors: [],
            sections: [
                { type: "AGE", title: "ช่วงอายุรถ", unit: "ปี" },
                { type: "MILEAGE", title: "ช่วงเลขไมล์", unit: "กม." },
            ],
        };
    },
    computed: {
        form() {
            return this.forms.find((f) => f.form_id === this.formId) || null;
        },
        dirty() {
            return !!this.draft && JSON.stringify(this.draft) !== this.savedJson;
        },
        // ตรวจเบื้องต้นในหน้าเว็บ ให้รู้ตัวก่อนกดบันทึก (หลังบ้านตรวจจริงอีกชั้น)
        problems() {
            if (!this.draft || !this.form) return [];
            const out = [];
            const { band_max: bandMax, total_max: totalMax } = this.form.limits;
            const num = (v) => v !== "" && v !== null && Number.isFinite(Number(v));

            TYPES.forEach((type) => {
                const name = type === "AGE" ? "ช่วงอายุรถ" : "ช่วงเลขไมล์";
                const rows = this.draft[type];
                rows.forEach((r, i) => {
                    const last = i === rows.length - 1;
                    const prev = i === 0 ? null : rows[i - 1].up_to;
                    if (!last && (!num(r.up_to) || !Number.isInteger(Number(r.up_to)) || Number(r.up_to) < 0)) {
                        out.push(`${name} แถว ${i + 1}: กรอกขอบบนเป็นจำนวนเต็ม${type === "AGE" ? " (ปีเต็ม)" : ""}`);
                    } else if (!last && prev !== null && Number(r.up_to) <= Number(prev)) {
                        out.push(`${name} แถว ${i + 1}: ขอบบนต้องมากกว่า ${prev}`);
                    }
                    if (!num(r.score) || Number(r.score) < 0 || Number(r.score) > bandMax) {
                        out.push(`${name} แถว ${i + 1}: คะแนนต้องอยู่ระหว่าง 0-${bandMax}`);
                    }
                });
            });
            const t = this.draft.unfit_threshold;
            if (!num(t) || Number(t) < 0 || Number(t) > totalMax) out.push(`เกณฑ์ไม่ควรใช้งานต่อ ต้องอยู่ระหว่าง 0-${totalMax}`);
            const y = this.draft.tor_years;
            if (!num(y) || !Number.isInteger(Number(y)) || Number(y) < 1 || Number(y) > 50) {
                out.push("อายุที่ต้องตรวจ ตรอ. ต้องเป็นปีเต็ม 1-50 ปี");
            }
            return out;
        },
    },
    created() {
        this.load();
    },
    methods: {
        async load(keepFormId) {
            this.loading = true;
            this.error = "";
            try {
                const res = await api.get("/criteria");
                this.forms = res.data.forms || [];
                this.logs = res.data.logs || [];
                const id = keepFormId ?? this.formId ?? this.forms[0]?.form_id ?? null;
                this.pick(id, true);
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดเกณฑ์คะแนนไม่สำเร็จ";
            } finally {
                this.loading = false;
            }
        },

        async pick(id, force = false) {
            if (!force && id === this.formId) return;
            if (!force && this.dirty) {
                const ok = await Swal.fire({
                    title: "ยังไม่ได้บันทึก",
                    text: "สิ่งที่แก้ไว้ในแบบตรวจนี้จะหายไป ต้องการเปลี่ยนแบบตรวจหรือไม่?",
                    icon: "warning",
                    showCancelButton: true,
                    confirmButtonText: "เปลี่ยน",
                    cancelButtonText: "อยู่ต่อ",
                });
                if (!ok.isConfirmed) return;
            }
            this.formId = id;
            this.serverErrors = [];
            this.draft = this.form ? draftOf(this.form) : null;
            this.savedJson = JSON.stringify(this.draft);
        },

        tabClass(id) {
            // มือถือ: ปุ่มเล็ก ไม่ตัดบรรทัด เลื่อนซ้ายขวาในแถวเดียว / PC ขนาดเดิม
            const base = "shrink-0 whitespace-nowrap px-3 py-1.5 lg:px-4 lg:py-2 rounded-lg text-xs lg:text-base font-medium transition-colors ";
            return this.formId === id ? base + "bg-navy text-gold shadow-sm" : base + "bg-blue-200 text-navy hover:bg-blue-300";
        },

        shortTitle(f) {
            const m = /ประเภท\s*(\d+)\s*\(([^)]+)\)/.exec(f.form_title || "");
            return m ? `แบบ ${m[1]} (${m[2]})` : f.form_title;
        },

        // ขอบล่างที่แสดงในตาราง
        fromText(type, i) {
            if (i === 0) return "ตั้งแต่ 0";
            const prev = this.draft[type][i - 1].up_to;
            return prev === "" || prev === null ? "-" : `มากกว่า ${this.fmtValue(type, prev)}`;
        },

        fmtValue(type, v) {
            const n = Number(v);
            return type === "MILEAGE" ? `${n.toLocaleString("th-TH")} กม.` : `${n} ปี`;
        },

        // แทรกช่วงใหม่ก่อนแถวสุดท้าย ("ขึ้นไป" ต้องอยู่ท้ายเสมอ)
        addRow(type) {
            const rows = this.draft[type];
            const prev = rows.length > 1 ? rows[rows.length - 2].up_to : null;
            rows.splice(rows.length - 1, 0, { up_to: prev === null ? "" : Number(prev) + 1, score: "" });
        },

        removeRow(type, i) {
            this.draft[type].splice(i, 1);
        },

        reset() {
            this.draft = JSON.parse(this.savedJson);
            this.serverErrors = [];
        },

        async save() {
            if (this.problems.length || !this.dirty) return;

            const ok = await Swal.fire({
                title: "บันทึกเกณฑ์คะแนน?",
                html:
                    `<div>${this.shortTitle(this.form)}</div>` +
                    "<div style='margin-top:6px'>มีผลกับรอบตรวจที่กด \"เริ่มตรวจ\" หลังจากนี้เท่านั้น</div>" +
                    "<div>รอบตรวจที่เริ่มไปแล้วยังใช้เกณฑ์เดิม คะแนนไม่เปลี่ยน</div>",
                icon: "question",
                showCancelButton: true,
                confirmButtonColor: "#16a34a",
                confirmButtonText: "บันทึก",
                cancelButtonText: "ยกเลิก",
            });
            if (!ok.isConfirmed) return;

            this.saving = true;
            this.serverErrors = [];
            try {
                const res = await api.put(`/criteria/${this.formId}`, {
                    unfit_threshold: this.draft.unfit_threshold,
                    tor_min_age_months: toMonths(this.draft.tor_years),
                    bands: { AGE: toBands(this.draft.AGE, "AGE"), MILEAGE: toBands(this.draft.MILEAGE, "MILEAGE") },
                });
                await this.load(this.formId);
                Swal.fire({ icon: "success", title: res.data.message, confirmButtonText: "ตกลง" });
            } catch (e) {
                this.serverErrors = e.response?.data?.errors || [];
                Swal.fire({
                    icon: "error",
                    title: "บันทึกไม่สำเร็จ",
                    text: e.response?.data?.message || "เกิดข้อผิดพลาด",
                    confirmButtonText: "ตกลง",
                });
            } finally {
                this.saving = false;
            }
        },

        formTitleOf(id) {
            const f = this.forms.find((x) => x.form_id === id);
            return f ? this.shortTitle(f) : `แบบ ${id}`;
        },

        thaiDateTime(v) {
            if (!v) return "-";
            return new Date(v).toLocaleString("th-TH", {
                day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
            });
        },
    },
};
</script>

<template>
    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อ 16px หัวกล่อง 14px คำอธิบาย 12px / จอ PC คงขนาดเดิม -->
    <div class="min-h-screen bg-mist text-left text-[13px] lg:text-base">
        <div class="container mx-auto p-4 max-w-5xl">
            <div class="bg-white border border-line rounded-xl shadow-sm my-4 lg:my-6">
                <div class="h-1 bg-gold rounded-t-xl"></div>
                <div class="p-3 lg:p-5">
                    <h1 class="text-navy text-base lg:text-3xl font-bold">แก้ไขเกณฑ์คะแนน</h1>
                    <p class="mt-1 lg:mt-2 text-xs lg:text-sm text-slate-600">
                        เกณฑ์ใหม่มีผลกับรอบตรวจที่กด "เริ่มตรวจ" หลังบันทึกเท่านั้น
                        รอบตรวจที่เริ่มไปแล้วใช้เกณฑ์ชุดเดิมของตัวเอง คะแนนจึงไม่เปลี่ยน
                    </p>
                    <p class="mt-1 text-xs text-slate-500">
                        หมวด ข้อย่อย และคะแนนเต็มของแต่ละหมวด แก้ที่หน้านี้ไม่ได้ เพราะพิมพ์อยู่ในแบบฟอร์มรายงาน PDF
                    </p>
                </div>
            </div>

            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>
            <p v-if="loading && !forms.length" class="text-slate-500">กำลังโหลดข้อมูล...</p>

            <template v-if="draft && form">
                <!-- เลือกแบบตรวจ -->
                <div class="flex flex-nowrap md:flex-wrap overflow-x-auto gap-2 mb-4">
                    <button v-for="f in forms" :key="f.form_id" type="button" :class="tabClass(f.form_id)"
                        @click="pick(f.form_id)">
                        {{ shortTitle(f) }}
                    </button>
                </div>

                <!-- ช่วงอายุ / ช่วงเลขไมล์ -->
                <section v-for="sec in sections" :key="sec.type"
                    class="bg-white border border-line rounded-xl shadow-sm mb-4 overflow-hidden">
                    <h2 class="bg-mist border-b border-line px-3 py-2 lg:px-5 lg:py-2.5 text-sm lg:text-base font-semibold text-navy">
                        {{ sec.title }} ({{ sec.unit }})
                        <span class="ml-2 text-xs font-normal text-slate-500">คะแนน 0-{{ form.limits.band_max }}</span>
                    </h2>
                    <!-- มือถือ (ต่ำกว่า 768px): ยังเป็นตาราง เพราะแต่ละช่วงต่อจากช่วงก่อนหน้า ตารางเห็นเป็นขั้นบันไดชัดกว่าการ์ด
                         รวม "ตั้งแต่" กับ "ไม่เกิน" เป็นคอลัมน์ "ช่วง" (บรรทัดบน = ขอบล่างที่ระบบคิดให้ / บรรทัดล่าง = ช่องกรอก)
                         ช่องกรอกยืดเต็มคอลัมน์ ปุ่มลบเป็น ✕ ตารางจึงพอดีจอ / แท็บเล็ตขึ้นไป 4 คอลัมน์เหมือนเดิม -->
                    <div class="p-3 lg:p-5">
                        <div class="overflow-x-auto">
                            <table class="w-full lg:text-sm border border-line">
                                <thead class="bg-mist text-navy text-xs lg:text-sm">
                                    <tr>
                                        <th class="hidden md:table-cell border border-line px-3 py-2 text-left font-medium">ตั้งแต่</th>
                                        <th class="border border-line px-2 md:px-3 py-1.5 md:py-2 text-left font-medium">
                                            <span class="md:hidden">ช่วง</span><span class="hidden md:inline">ไม่เกิน</span> ({{ sec.unit }})
                                        </th>
                                        <th class="border border-line px-2 md:px-3 py-1.5 md:py-2 text-left font-medium w-20 md:w-36">คะแนน</th>
                                        <th class="border border-line px-1 md:px-3 py-1.5 md:py-2 w-9 md:w-16"><span class="sr-only">ลบ</span></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="(r, i) in draft[sec.type]" :key="i">
                                        <td class="hidden md:table-cell border border-line px-3 py-2 text-slate-600 whitespace-nowrap">
                                            {{ fromText(sec.type, i) }}
                                        </td>
                                        <td class="border border-line px-2 md:px-3 py-1.5 md:py-2">
                                            <p class="md:hidden text-xs text-slate-600 mb-1">{{ fromText(sec.type, i) }}</p>
                                            <span v-if="i === draft[sec.type].length - 1" class="text-slate-600">ขึ้นไป (ไม่มีเพดาน)</span>
                                            <div v-else class="flex items-center gap-2">
                                                <span class="md:hidden text-xs text-slate-600 shrink-0">ไม่เกิน</span>
                                                <input v-model.number="r.up_to" type="number" min="0" step="1"
                                                    class="w-full min-w-0 md:w-36 bg-mist border border-line text-navy rounded-lg px-2 py-1 focus:outline-none focus:bg-white focus:border-navy" />
                                                <span class="hidden md:inline text-xs text-slate-500">{{ sec.unit }}</span>
                                            </div>
                                        </td>
                                        <td class="border border-line px-2 md:px-3 py-1.5 md:py-2">
                                            <input v-model.number="r.score" type="number" min="0" :max="form.limits.band_max" step="0.01"
                                                class="w-full min-w-0 md:w-24 bg-mist border border-line text-navy rounded-lg px-2 py-1 focus:outline-none focus:bg-white focus:border-navy" />
                                        </td>
                                        <td class="border border-line px-1 md:px-3 py-1.5 md:py-2 text-center">
                                            <button v-if="i !== draft[sec.type].length - 1 && draft[sec.type].length > 1" type="button"
                                                @click="removeRow(sec.type, i)" :aria-label="'ลบช่วงที่ ' + (i + 1)"
                                                class="text-red-700 hover:underline">
                                                <span class="md:hidden inline-flex items-center justify-center w-7 h-7 rounded-md border border-red-200 text-sm leading-none">✕</span>
                                                <span class="hidden md:inline text-xs">ลบ</span>
                                            </button>
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                        <button type="button" @click="addRow(sec.type)"
                            class="mt-3 w-full md:w-auto min-h-[36px] md:min-h-0 px-3 py-1.5 rounded-lg border border-navy text-navy text-[13px] lg:text-sm hover:bg-mist">
                            + เพิ่มช่วง
                        </button>
                        <p class="mt-2 text-xs text-slate-500">
                            ช่วงถัดไปเริ่มต่อจากช่วงก่อนหน้าให้เอง ไม่ต้องกรอกขอบล่าง · แถวสุดท้ายเป็น "ขึ้นไป" เสมอ
                            <template v-if="sec.type === 'AGE'"> · คะแนนหมวดอายุ/ระยะทาง ใช้ค่าที่ต่ำกว่าระหว่างคะแนนอายุกับคะแนนเลขไมล์</template>
                        </p>
                    </div>
                </section>

                <!-- เกณฑ์อื่น -->
                <section class="bg-white border border-line rounded-xl shadow-sm mb-4 overflow-hidden">
                    <h2 class="bg-mist border-b border-line px-3 py-2 lg:px-5 lg:py-2.5 text-sm lg:text-base font-semibold text-navy">เกณฑ์อื่น</h2>
                    <div class="p-3 lg:p-5 grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-5 lg:text-sm">
                        <label class="block">
                            <span class="text-slate-600">เกณฑ์ "ไม่ควรใช้งานต่อ" (คะแนนรวมต่ำกว่า)</span>
                            <input v-model.number="draft.unfit_threshold" type="number" min="0" :max="form.limits.total_max" step="0.01"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:bg-white focus:border-navy" />
                            <span class="mt-1 block text-xs text-slate-500">คะแนนเต็มรวม {{ form.limits.total_max }}</span>
                        </label>
                        <label class="block">
                            <span class="text-slate-600">รถอายุเกินกี่ปีต้องตรวจ ตรอ. (ปีเต็ม)</span>
                            <input v-model.number="draft.tor_years" type="number" min="1" max="50" step="1"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:bg-white focus:border-navy" />
                        </label>
                    </div>
                </section>

                <!-- ปัญหาที่ต้องแก้ก่อนบันทึก -->
                <div v-if="problems.length || serverErrors.length" class="mb-4 p-3 rounded bg-red-50 border border-red-200">
                    <p class="text-[13px] lg:text-sm font-semibold text-red-800">ต้องแก้ก่อนบันทึก</p>
                    <ul class="mt-1 text-xs text-red-700 list-disc pl-5 space-y-0.5">
                        <li v-for="(p, i) in [...problems, ...serverErrors]" :key="i">{{ p }}</li>
                    </ul>
                </div>

                <!-- ปุ่ม -->
                <!-- มือถือ: 2 ปุ่มครึ่งต่อครึ่งในแถวเดียว / PC กึ่งกลางเหมือนเดิม -->
                <div class="grid grid-cols-2 md:flex md:flex-wrap md:justify-center gap-2 md:gap-3 mb-6 lg:mb-8">
                    <button type="button" :disabled="!dirty || saving" @click="reset"
                        class="min-h-[36px] px-3 md:px-5 py-1.5 lg:py-2 rounded-lg border border-line bg-white text-navy hover:bg-mist disabled:opacity-50">
                        ยกเลิกการแก้ไข
                    </button>
                    <button type="button" :disabled="!dirty || saving || problems.length > 0" :aria-busy="saving" @click="save"
                        class="min-h-[36px] inline-flex items-center justify-center gap-2 px-3 md:px-6 py-1.5 lg:py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white font-medium disabled:opacity-50">
                        <BusySpinner v-if="saving" />
                        {{ saving ? "กำลังดำเนินการ..." : "บันทึกเกณฑ์" }}
                    </button>
                </div>

                <!-- ประวัติการแก้ -->
                <section class="bg-white border border-line rounded-xl shadow-sm mb-8 overflow-hidden">
                    <h2 class="bg-mist border-b border-line px-3 py-2 lg:px-5 lg:py-2.5 text-sm lg:text-base font-semibold text-navy">ประวัติการแก้ไขล่าสุด</h2>
                    <div class="p-3 lg:p-5 lg:text-sm">
                        <p v-if="!logs.length" class="text-slate-500">ยังไม่เคยมีการแก้ไขเกณฑ์ผ่านหน้านี้</p>
                        <ul v-else class="divide-y divide-line">
                            <li v-for="l in logs" :key="l.log_id" class="py-2 flex flex-wrap gap-x-4 gap-y-1">
                                <span class="text-slate-500 whitespace-nowrap">{{ thaiDateTime(l.changed_at) }}</span>
                                <span class="text-navy">{{ formTitleOf(l.form_id) }}</span>
                                <span class="text-slate-600">โดย {{ l.changed_by_name || l.usercode || "-" }}</span>
                            </li>
                        </ul>
                    </div>
                </section>
            </template>
        </div>
    </div>
</template>
