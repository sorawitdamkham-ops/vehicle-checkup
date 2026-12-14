<!-- เมนู "เกณฑ์คะแนนและรูปประกอบ" ในหน้าจัดการข้อมูล (เฉพาะ superadmin)
     แก้ได้ 5 อย่างต่อแบบตรวจ: ช่วงอายุรถ ช่วงเลขไมล์ เกณฑ์ไม่ควรใช้งานต่อ อายุที่ต้องตรวจ ตรอ.
     และรูปประกอบการตรวจ รถยนต์ 8 ช่อง / รถจักรยานยนต์ 6 ช่อง (ชื่อภาพ คำแนะนำผู้ตรวจ บังคับแนบหรือไม่) บันทึกด้วยปุ่มเดียวกัน
     หมวด ข้อย่อย และคะแนนเต็มแก้ที่นี่ไม่ได้ เพราะพิมพ์อยู่ในแบบฟอร์ม PDF (ดู edit_vehicle_inspection.txt)

     ชื่อภาพยาวได้ไม่เกิน 50 ตัวอักษร เพราะชื่อใต้รูปใน PDF มีบรรทัดเดียว
     จำนวนช่องกำหนดตามประเภทรถ แก้ที่หน้านี้ไม่ได้ (หลังบ้านตรวจซ้ำที่ services/photoSlots.js)

     อายุรถกรอกเป็น "ปีเต็ม" แล้วแปลงเป็นเดือน (x12) ตอนบันทึก เพราะฐานข้อมูลและสูตรคำนวณใช้เดือน
     (ผู้แก้ไม่ต้องคูณ 12 เอง เกณฑ์จริงของ กฟผ. เป็นปีเต็มทั้งหมด)

     ช่วงคะแนนแก้เป็น "ขอบบน + คะแนน" ทีละแถว ขอบล่างคำนวณจากแถวก่อนหน้าให้เอง
     ช่วงจึงต่อกันพอดีเสมอ ไม่มีช่องว่างหรือซ้อนกัน แถวสุดท้ายเป็น "ขึ้นไป" เสมอ
     หลังบ้านตรวจซ้ำอีกชั้น (backend/services/criteriaService.js)

     เกณฑ์ใหม่และชื่อรูปใหม่มีผลกับรอบตรวจที่กด "เริ่มตรวจ" หลังบันทึกเท่านั้น
     รอบที่เริ่มไปแล้วมีสำเนาของตัวเอง คะแนนจึงไม่ขยับ และ PDF เก่ายังใช้ชื่อรูปเดิม

     แก้แล้วยังไม่บันทึก แล้วจะออกจากหน้า (ปุ่มกลับ เมนู ปุ่มย้อนกลับของเบราว์เซอร์ ออกจากระบบ)
     ถามก่อนเสมอ: "ไปที่ปุ่มบันทึก" = เลื่อนไปที่ปุ่มบันทึกแล้วกะพริบขอบทอง 3 ครั้ง (ไม่บันทึกให้เอง
     กันการบันทึกโดยไม่ตั้งใจ) / "ออกโดยไม่บันทึก" = ออกได้ / กดนอกหน้าต่างหรือ Esc = อยู่หน้าเดิม
     การรีเฟรชหรือปิดแท็บไม่ถาม (ผู้ใช้ตกลงไว้) -->
<script>
import Swal, { swalSummary } from "@/utils/swal";
import api from "@/services/api";
import BusySpinner from "@/components/BusySpinner.vue";
import { setLeaveGuard, clearLeaveGuard } from "@/utils/leaveGuard";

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

// ต้องตรงกับ backend/services/photoSlots.js
const NAME_MAX = 50;
const HINT_MAX = 150;

const draftOf = (form) => ({
    unfit_threshold: form.unfit_threshold,
    tor_years: toYears(form.tor_min_age_months),
    AGE: toRows(form.bands, "AGE"),
    MILEAGE: toRows(form.bands, "MILEAGE"),
    photo_slots: (form.photo_slots || []).map((s) => ({
        index: s.index,
        name: s.name || "",
        hint: s.hint || "",
        required: s.required === true,
    })),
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
            nameMax: NAME_MAX,
            hintMax: HINT_MAX,
            blinkSave: false,
            leavePrompt: false,
            sections: [
                { type: "AGE", title: "ช่วงอายุยานพาหนะ", unit: "ปี" },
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
        // ช่องรูปชุดที่บันทึกไว้ ใช้ไฮไลต์ช่องที่แก้แล้วแต่ยังไม่บันทึก
        savedSlots() {
            return this.savedJson ? JSON.parse(this.savedJson)?.photo_slots || [] : [];
        },
        // ตรวจเบื้องต้นในหน้าเว็บ ให้รู้ตัวก่อนกดบันทึก (หลังบ้านตรวจจริงอีกชั้น)
        problems() {
            if (!this.draft || !this.form) return [];
            const out = [];
            const { band_max: bandMax, total_max: totalMax } = this.form.limits;
            const num = (v) => v !== "" && v !== null && Number.isFinite(Number(v));

            TYPES.forEach((type) => {
                const name = type === "AGE" ? "ช่วงอายุยานพาหนะ" : "ช่วงเลขไมล์";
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
            this.draft.photo_slots.forEach((s) => {
                const name = s.name.trim();
                if (!name) out.push(`รูปช่องที่ ${s.index}: กรุณากรอกชื่อภาพ`);
                else if (name.length > NAME_MAX) out.push(`รูปช่องที่ ${s.index}: ชื่อภาพยาวได้ไม่เกิน ${NAME_MAX} ตัวอักษร`);
                if (s.hint.trim().length > HINT_MAX) out.push(`รูปช่องที่ ${s.index}: คำแนะนำยาวได้ไม่เกิน ${HINT_MAX} ตัวอักษร`);
            });
            return out;
        },
    },
    created() {
        this.load();
        // ให้ Header ถามหน้านี้ก่อนออกจากระบบ (ดู utils/leaveGuard.js)
        this.leaveGuardFn = () => this.confirmLeave();
        setLeaveGuard(this.leaveGuardFn);
    },
    beforeUnmount() {
        clearLeaveGuard(this.leaveGuardFn);
    },
    // ปุ่มกลับ เมนูบน Header ปุ่มย้อนกลับของเบราว์เซอร์/ปัดย้อนกลับบนมือถือ ผ่านตรงนี้ทั้งหมด
    async beforeRouteLeave(to) {
        // ออกจากระบบไปแล้ว (Header ถามแล้ว) หรือ session หมดอายุ บันทึกต่อไม่ได้อยู่ดี
        if (to.path === "/login" && !this.$store.state.user) return true;
        const ok = await this.confirmLeave();
        // เลือกออกแล้ว ทิ้งสิ่งที่แก้ทันที เพราะหน้าปลายทางบางหน้าถูก redirect ต่อ (เช่นเติม ?year=
        // ใน router.beforeEach) ซึ่งนับเป็นการเปลี่ยนหน้ารอบใหม่และผ่านตัวดักนี้อีกครั้ง
        // ถ้ายังค้างสถานะ "แก้แล้ว" จะถามซ้ำเป็นรอบที่สอง
        if (ok && this.dirty) this.reset();
        return ok;
    },
    methods: {
        // true = ออกได้ / false = อยู่หน้าเดิม
        async confirmLeave() {
            if (!this.dirty || this.saving) return true;
            if (this.leavePrompt) return false; // กดย้อนกลับซ้ำระหว่างหน้าต่างเปิดอยู่
            this.leavePrompt = true;
            try {
                const res = await Swal.fire({
                    icon: "warning",
                    title: "ยังไม่ได้บันทึก",
                    text: 'มีการแก้ไขเกิดขึ้นแต่ยังไม่ได้กดบันทึก หากต้องการยืนยันการแก้ไข โปรดกดปุ่ม "บันทึก" ด้านล่างของหน้า',
                    showCancelButton: true,
                    confirmButtonText: "ไปที่ปุ่มบันทึก",
                    cancelButtonText: "ออกโดยไม่บันทึก",
                    // ไม่คืนโฟกัสไปช่องที่กรอกค้างไว้ ไม่งั้นจอจะเด้งกลับขึ้นไปหลังเลื่อนลงมา
                    returnFocus: false,
                });
                if (res.isConfirmed) {
                    this.goToSave();
                    return false;
                }
                // กดปุ่ม "ออกโดยไม่บันทึก" เท่านั้นที่ออก กดนอกหน้าต่าง/Esc = อยู่ต่อ
                return res.dismiss === "cancel";
            } finally {
                this.leavePrompt = false;
            }
        },

        // เลื่อนให้ปุ่มบันทึกอยู่กลางจอ แล้วกะพริบขอบทอง 3 ครั้ง ไม่กดบันทึกให้
        async goToSave() {
            const el = this.$refs.saveWrap;
            if (!el) return;
            const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
            el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
            // ถอดคลาสก่อนแล้วใส่ใหม่ ให้กะพริบซ้ำได้ทุกครั้งที่ถูกพามา
            this.blinkSave = false;
            await this.$nextTick();
            void el.offsetWidth;
            this.blinkSave = true;
        },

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

        // ช่องรูปช่องนี้ต่างจากที่บันทึกไว้ไหม (field ไม่ระบุ = ดูทุกอย่าง)
        slotChanged(s, field) {
            const saved = this.savedSlots.find((x) => x.index === s.index);
            if (!saved) return false;
            const fields = field ? [field] : ["name", "hint", "required"];
            return fields.some((f) => saved[f] !== s[f]);
        },

        reset() {
            this.draft = JSON.parse(this.savedJson);
            this.serverErrors = [];
        },

        async save() {
            if (this.problems.length || !this.dirty) return;

            const ok = await Swal.fire({
                title: "บันทึกการแก้ไข?",
                html: swalSummary({
                    rows: [
                        { label: "แบบตรวจ", value: this.shortTitle(this.form) },
                        { label: "มีผลกับ", value: 'รอบตรวจที่กด "เริ่มตรวจ" หลังจากนี้' },
                    ],
                    notes: ["รอบตรวจที่เริ่มไปแล้วยังใช้เกณฑ์และชื่อรูปเดิม คะแนนและ PDF ไม่เปลี่ยน"],
                }),
                icon: "question",
                showCancelButton: true,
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
                    photo_slots: this.draft.photo_slots.map((s) => ({
                        index: s.index,
                        name: s.name.trim(),
                        hint: s.hint.trim(),
                        required: s.required,
                    })),
                });
                await this.load(this.formId);
                Swal.fire({ icon: "success", titleText: res.data.message, confirmButtonText: "ตกลง" });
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
                    <div class="flex items-center gap-2 lg:gap-3">
                        <button type="button" @click="$router.push({ name: 'ManageHome' })" aria-label="กลับหน้าจัดการข้อมูล"
                            class="shrink-0 bg-white border border-line text-navy rounded px-3 py-1 lg:py-1.5 text-xs lg:text-sm hover:bg-gray-50">
                            &larr; กลับ
                        </button>
                        <h1 class="text-navy text-base lg:text-3xl font-bold">เกณฑ์คะแนนและรูปประกอบ</h1>
                    </div>
                    <p class="mt-2 text-xs lg:text-sm text-slate-600">
                        สิ่งที่แก้มีผลกับรอบตรวจที่กด "เริ่มตรวจ" หลังบันทึกเท่านั้น
                        รอบตรวจที่เริ่มไปแล้วใช้เกณฑ์และชื่อรูปชุดเดิมของตัวเอง คะแนนและใบรายงาน PDF จึงไม่เปลี่ยน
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
                            class="mt-3 w-full md:w-auto min-h-[36px] md:min-h-0 px-3 py-1.5 rounded-lg border border-navy bg-navy text-white text-[13px] lg:text-sm hover:bg-navy-deep transition-colors">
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
                            <span class="text-slate-600">ยานพาหนะอายุเกินกี่ปีต้องตรวจ ตรอ. (ปีเต็ม)</span>
                            <input v-model.number="draft.tor_years" type="number" min="1" max="50" step="1"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:bg-white focus:border-navy" />
                        </label>
                    </div>
                </section>

                <!-- รูปประกอบการตรวจ (รถยนต์ 8 ช่อง / รถจักรยานยนต์ 6 ช่อง ตามแบบตรวจที่เลือก)
                     แท็บเล็ตขึ้นไป (768px+): ตาราง 4 คอลัมน์ เลขช่อง / ชื่อภาพ / คำแนะนำ / สวิตช์บังคับแนบ
                     มือถือ: การ์ดทีละช่อง สวิตช์อยู่มุมขวาบน ช่องกรอกเรียงลงมาเต็มความกว้าง
                     ช่องที่แก้แล้วแต่ยังไม่บันทึก ขอบเป็นสีทอง -->
                <section class="bg-white border border-line rounded-xl shadow-sm mb-4 overflow-hidden">
                    <h2 class="bg-mist border-b border-line px-3 py-2 lg:px-5 lg:py-2.5 text-sm lg:text-base font-semibold text-navy">
                        รูปประกอบการตรวจ ({{ draft.photo_slots.length }} ช่อง)
                    </h2>
                    <div class="p-3 lg:p-5">
                        <p class="mb-3 text-xs lg:text-sm text-slate-600">
                            ชื่อภาพแสดงในหน้าบันทึกผลและใบรายงาน PDF คำแนะนำแสดงให้ผู้ตรวจเห็นตอนถ่ายรูป
                            ช่องที่บังคับแนบ ผู้ตรวจต้องแนบรูปก่อนส่งผล ช่องที่ไม่บังคับเว้นว่างได้
                        </p>

                        <!-- แท็บเล็ตขึ้นไป -->
                        <div class="hidden md:block">
                            <div class="grid grid-cols-[2rem_1fr_1fr_8.5rem] gap-3 pb-2 text-xs lg:text-sm text-slate-500 border-b border-line">
                                <span>#</span><span>ชื่อภาพ</span><span>คำแนะนำผู้ตรวจ</span><span>แนบรูป</span>
                            </div>
                            <div v-for="(s, i) in draft.photo_slots" :key="'pc-' + s.index"
                                class="grid grid-cols-[2rem_1fr_1fr_8.5rem] gap-3 items-start py-2.5"
                                :class="i ? 'border-t border-line' : ''">
                                <span class="mt-1 w-7 h-7 rounded-full bg-navy text-gold text-sm font-bold flex items-center justify-center">{{ s.index }}</span>
                                <div>
                                    <input v-model="s.name" type="text" :maxlength="nameMax" :aria-label="'ชื่อภาพช่องที่ ' + s.index"
                                        class="w-full border text-navy rounded-lg px-2.5 py-1.5 lg:py-2 focus:outline-none focus:bg-white focus:border-navy"
                                        :class="slotChanged(s, 'name') ? 'bg-white border-gold ring-2 ring-gold/30' : 'bg-mist border-line'" />
                                    <span class="block mt-0.5 text-[11px] text-right"
                                        :class="slotChanged(s, 'name') ? 'text-gold-deep' : 'text-slate-400'">
                                        <template v-if="slotChanged(s, 'name')">แก้แล้ว </template>{{ s.name.length }}/{{ nameMax }}
                                    </span>
                                </div>
                                <textarea v-model="s.hint" rows="2" :maxlength="hintMax" :aria-label="'คำแนะนำผู้ตรวจช่องที่ ' + s.index"
                                    class="w-full border text-navy rounded-lg px-2.5 py-1.5 text-sm resize-none focus:outline-none focus:bg-white focus:border-navy"
                                    :class="slotChanged(s, 'hint') ? 'bg-white border-gold ring-2 ring-gold/30' : 'bg-mist border-line'"></textarea>
                                <div class="mt-1.5">
                                    <button type="button" role="switch" :aria-checked="s.required ? 'true' : 'false'"
                                        :aria-label="'บังคับแนบรูปช่องที่ ' + s.index" @click="s.required = !s.required"
                                        class="inline-flex items-center gap-2 whitespace-nowrap rounded-md px-1 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
                                        :class="slotChanged(s, 'required') ? 'ring-2 ring-gold/40' : ''">
                                        <span class="relative inline-block w-9 h-5 rounded-full transition-colors"
                                            :class="s.required ? 'bg-navy' : 'bg-slate-300'">
                                            <span class="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all"
                                                :class="s.required ? 'left-[18px]' : 'left-0.5'"></span>
                                        </span>
                                        <span class="text-sm" :class="s.required ? 'text-navy font-medium' : 'text-slate-500'">
                                            {{ s.required ? "บังคับแนบ" : "ไม่บังคับ" }}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- มือถือ -->
                        <ul class="md:hidden space-y-2.5">
                            <li v-for="s in draft.photo_slots" :key="'m-' + s.index"
                                class="border rounded-xl bg-white overflow-hidden"
                                :class="slotChanged(s) ? 'border-gold ring-1 ring-gold/30' : 'border-line'">
                                <div class="flex items-center justify-between gap-2 px-3 py-2 bg-mist">
                                    <span class="inline-flex items-center gap-2 font-semibold text-navy text-sm">
                                        <span class="w-6 h-6 rounded-full bg-navy text-gold text-xs font-bold flex items-center justify-center">{{ s.index }}</span>
                                        ช่องที่ {{ s.index }}
                                        <span v-if="slotChanged(s)" class="text-[11px] font-normal text-gold-deep">แก้แล้ว</span>
                                    </span>
                                    <button type="button" role="switch" :aria-checked="s.required ? 'true' : 'false'"
                                        :aria-label="'บังคับแนบรูปช่องที่ ' + s.index" @click="s.required = !s.required"
                                        class="inline-flex items-center gap-2 whitespace-nowrap min-h-[36px] px-1 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-navy/40">
                                        <span class="relative inline-block w-9 h-5 rounded-full transition-colors"
                                            :class="s.required ? 'bg-navy' : 'bg-slate-300'">
                                            <span class="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all"
                                                :class="s.required ? 'left-[18px]' : 'left-0.5'"></span>
                                        </span>
                                        <span class="text-xs" :class="s.required ? 'text-navy font-medium' : 'text-slate-500'">
                                            {{ s.required ? "บังคับแนบ" : "ไม่บังคับ" }}
                                        </span>
                                    </button>
                                </div>
                                <div class="px-3 py-2.5 space-y-2">
                                    <label class="block">
                                        <span class="text-xs text-slate-500">ชื่อภาพ (แสดงในหน้าบันทึกผลและ PDF) :</span>
                                        <input v-model="s.name" type="text" :maxlength="nameMax"
                                            class="mt-1 w-full border text-navy rounded-lg px-2.5 py-1.5 focus:outline-none focus:bg-white focus:border-navy"
                                            :class="slotChanged(s, 'name') ? 'bg-white border-gold' : 'bg-mist border-line'" />
                                        <span class="block text-[11px] text-slate-400 text-right">{{ s.name.length }}/{{ nameMax }}</span>
                                    </label>
                                    <label class="block">
                                        <span class="text-xs text-slate-500">คำแนะนำผู้ตรวจ :</span>
                                        <textarea v-model="s.hint" rows="2" :maxlength="hintMax"
                                            class="mt-1 w-full border text-navy rounded-lg px-2.5 py-1.5 resize-none focus:outline-none focus:bg-white focus:border-navy"
                                            :class="slotChanged(s, 'hint') ? 'bg-white border-gold' : 'bg-mist border-line'"></textarea>
                                    </label>
                                </div>
                            </li>
                        </ul>

                        <p class="mt-3 text-xs text-slate-500">
                            จำนวนช่องกำหนดตามประเภทยานพาหนะ (รถยนต์ 8 ช่อง / รถจักรยานยนต์ 6 ช่อง) ใบรายงาน PDF วางรูปทั้งหมดในหน้าเดียว
                            ชื่อภาพยาวได้ไม่เกิน {{ nameMax }} ตัวอักษร เพราะชื่อใต้รูปใน PDF มีบรรทัดเดียว
                        </p>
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
                    <!-- กรอบนอกไว้กะพริบขอบทองตอนถูกพามาจากหน้าต่าง "ยังไม่ได้บันทึก"
                         อยู่นอกปุ่ม ขอบทองจึงไม่จางตามปุ่มตอนปุ่มกดไม่ได้ -->
                    <div ref="saveWrap" class="rounded-lg" :class="{ 'save-blink': blinkSave }"
                        @animationend="blinkSave = false">
                        <button type="button" :disabled="!dirty || saving || problems.length > 0" :aria-busy="saving" @click="save"
                            class="w-full min-h-[36px] inline-flex items-center justify-center gap-2 px-3 md:px-6 py-1.5 lg:py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white font-medium disabled:opacity-50">
                            <BusySpinner v-if="saving" />
                            {{ saving ? "กำลังดำเนินการ..." : "บันทึก" }}
                        </button>
                    </div>
                </div>

                <!-- ประวัติการแก้ -->
                <section class="bg-white border border-line rounded-xl shadow-sm mb-8 overflow-hidden">
                    <h2 class="bg-mist border-b border-line px-3 py-2 lg:px-5 lg:py-2.5 text-sm lg:text-base font-semibold text-navy">ประวัติการแก้ไขล่าสุด</h2>
                    <div class="p-3 lg:p-5 lg:text-sm">
                        <p v-if="!logs.length" class="text-slate-500">ยังไม่เคยมีการแก้ไขผ่านหน้านี้</p>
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

<style scoped>
/* ปุ่มบันทึกกะพริบขอบทอง 3 ครั้ง รอจอเลื่อนลงมาก่อนเล็กน้อย (goToSave) */
.save-blink {
    animation: save-blink 0.6s ease-in-out 0.35s 3;
}

@keyframes save-blink {
    0%,
    100% {
        box-shadow: 0 0 0 0 rgba(245, 183, 0, 0);
    }

    50% {
        box-shadow: 0 0 0 4px rgba(245, 183, 0, 0.95);
    }
}
</style>
