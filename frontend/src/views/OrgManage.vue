<!--หน้าจัดการข้อมูลหน่วยงาน (เฉพาะผู้ดูแลระบบ)-->
<!--เลือกฝ่ายจาก dropdown แล้วดู/แก้ข้อมูลฝ่ายนั้น พร้อมกองและแผนกข้างใน-->
<!--ทุกช่องเป็นแบบอ่านอย่างเดียวก่อน ต้องกดปุ่มแก้ไขจึงจะพิมพ์ได้-->
<script>
import Swal, { SWAL_DANGER } from "@/utils/swal";
import api from "@/services/api";
import OrgSelect from "@/components/OrgSelect.vue";

const emptyDivision = () => ({ costctr: "", name: "", abbr: "", status: 1 });
const emptyUnit = (orgid, unitType, parentUnitId) => ({
    orgid,
    unit_type: unitType,
    parent_unit_id: parentUnitId || null,
    name: "",
    abbr: "",
    status: 1,
});

export default {
    name: "OrgManage",
    components: { OrgSelect },
    data() {
        return {
            divisions: [],
            selectedCostctr: "",
            loading: true,
            saving: false,
            error: "",

            // ฝ่าย
            divisionDraft: emptyDivision(),
            editingDivision: false,
            addingDivision: false,
            newDivision: emptyDivision(),

            // กอง / แผนก
            editingUnitId: null,
            unitDraft: null,
            addingUnit: null, // { unit_type, parent_unit_id }
            newUnit: null,
        };
    },
    computed: {
        // รายการหน่วยงานให้ช่องค้นหา OrgSelect (ค้นได้จาก ตัวย่อ ชื่อเต็ม และรหัส)
        // หน่วยงานที่ปิดใช้งานยังเลือกได้ เพื่อเข้าไปเปิดกลับหรือแก้ไข
        divisionOptions() {
            return this.divisions.map((d) => ({
                value: d.costctr,
                abbr: d.abbr,
                name: d.name,
                code: d.costctr,
                label: `${d.abbr || d.name} (${d.costctr})${d.status === 0 ? " · ปิดใช้งาน" : ""}`,
            }));
        },
        selectedDivision() {
            return this.divisions.find((d) => d.costctr === this.selectedCostctr) || null;
        },
        // กลุ่มที่แสดงในกล่อง "กองและแผนก" แผนกที่ขึ้นตรงกับฝ่ายเป็นกลุ่มแรก (direct) ตามด้วยกองทีละกอง
        // ใช้แถวแผนกชุดเดียวกัน กลุ่ม direct ต่างแค่หัวกลุ่ม (ไม่มีปุ่มแก้ไข/ลบ เพราะไม่ใช่หน่วยงานจริง)
        unitGroups() {
            const d = this.selectedDivision;
            if (!d) return [];
            const direct = d.departments || [];
            return [
                ...(direct.length ? [{ direct: true, unit_id: null, departments: direct }] : []),
                ...d.sections,
            ];
        },
    },
    watch: {
        selectedCostctr() {
            this.resetDivisionDraft();
            this.cancelUnitForms();
        },
    },
    created() {
        this.load();
    },
    methods: {
        async load(keepSelection = true) {
            this.loading = true;
            try {
                const res = await api.get("/org/tree");
                this.divisions = res.data.divisions;

                const stillThere = this.divisions.some((d) => d.costctr === this.selectedCostctr);
                if (!keepSelection || !stillThere) {
                    this.selectedCostctr = this.divisions.length ? this.divisions[0].costctr : "";
                }

                this.resetDivisionDraft();
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดผังหน่วยงานไม่สำเร็จ";
            } finally {
                this.loading = false;
            }
        },

        resetDivisionDraft() {
            const d = this.selectedDivision;
            this.divisionDraft = d
                ? { costctr: d.costctr, name: d.name, abbr: d.abbr || "", status: d.status }
                : emptyDivision();
            this.editingDivision = false;
        },

        async fail(e, fallback) {
            await Swal.fire({
                title: "บันทึกไม่สำเร็จ",
                text: e.response?.data?.message || fallback,
                icon: "error",
                confirmButtonText: "ตกลง",
            });
        },

        // ---------- ฝ่าย ----------
        startAddDivision() {
            this.newDivision = emptyDivision();
            this.addingDivision = true;
        },
        async saveNewDivision() {
            this.saving = true;
            try {
                await api.post("/org/divisions", this.newDivision);
                const created = this.newDivision.costctr;
                this.addingDivision = false;
                await this.load(false);
                this.selectedCostctr = created;
            } catch (e) {
                await this.fail(e, "เพิ่มฝ่ายไม่สำเร็จ");
            } finally {
                this.saving = false;
            }
        },
        async saveDivision() {
            this.saving = true;
            try {
                await api.put(`/org/divisions/${this.divisionDraft.costctr}`, this.divisionDraft);
                await this.load();
            } catch (e) {
                await this.fail(e, "แก้ไขฝ่ายไม่สำเร็จ");
            } finally {
                this.saving = false;
            }
        },

        // ---------- กอง / แผนก ----------
        cancelUnitForms() {
            this.editingUnitId = null;
            this.unitDraft = null;
            this.addingUnit = null;
            this.newUnit = null;
        },
        startAddUnit(unitType, parentUnitId = null) {
            this.cancelUnitForms();
            this.addingUnit = { unit_type: unitType, parent_unit_id: parentUnitId };
            this.newUnit = emptyUnit(this.selectedCostctr, unitType, parentUnitId);
        },
        startEditUnit(unit) {
            this.cancelUnitForms();
            this.editingUnitId = unit.unit_id;
            this.unitDraft = {
                unit_id: unit.unit_id,
                name: unit.name,
                abbr: unit.abbr || "",
                status: unit.status,
            };
        },
        async saveNewUnit() {
            this.saving = true;
            try {
                await api.post("/org/units", this.newUnit);
                this.cancelUnitForms();
                await this.load();
            } catch (e) {
                await this.fail(e, "เพิ่มหน่วยงานไม่สำเร็จ");
            } finally {
                this.saving = false;
            }
        },
        async saveUnit() {
            this.saving = true;
            try {
                await api.put(`/org/units/${this.unitDraft.unit_id}`, this.unitDraft);
                this.cancelUnitForms();
                await this.load();
            } catch (e) {
                await this.fail(e, "แก้ไขหน่วยงานไม่สำเร็จ");
            } finally {
                this.saving = false;
            }
        },
        async removeUnit(unit) {
            const confirm = await Swal.fire({
                titleText: `ลบ${unit.unit_type} "${unit.name}"?`,
                text: "ลบได้เฉพาะหน่วยงานที่ยังไม่มียานพาหนะหรือผู้ใช้สังกัดอยู่",
                icon: "warning",
                showCancelButton: true,
                customClass: SWAL_DANGER,
                confirmButtonText: "ลบ",
                cancelButtonText: "ยกเลิก",
            });
            if (!confirm.isConfirmed) return;

            try {
                await api.delete(`/org/units/${unit.unit_id}`);
                await this.load();
            } catch (e) {
                await Swal.fire({
                    title: "ลบไม่ได้",
                    text: e.response?.data?.message || "เกิดข้อผิดพลาด",
                    icon: "error",
                    confirmButtonText: "ตกลง",
                });
            }
        },

        statusLabel(status) {
            return status === 1 ? "ใช้งาน" : "ปิดใช้งาน";
        },
    },
};
</script>

<template>
    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวหน้า 16px หัวกล่อง 14px ป้าย 12px / จอ PC คงขนาดเดิม -->
    <div class="min-h-screen bg-mist text-left text-[13px] lg:text-base">
        <div class="container mx-auto p-4">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-2 my-3 lg:my-6">
                <h1 class="text-navy text-base lg:text-3xl font-bold">จัดการหน่วยงาน</h1>
                <!-- มือถือ: ปุ่มกลับเล็ก (1 ส่วน) ปุ่มเพิ่มฝ่ายซึ่งเป็นปุ่มหลักยาวกว่า (2 ส่วน) -->
                <div class="grid grid-cols-[1fr_2fr] md:flex gap-2">
                    <button type="button" @click="$router.push({ name: 'ManageHome' })" aria-label="กลับหน้าจัดการข้อมูล"
                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-xs md:text-[13px] lg:text-sm transition-colors">
                        &larr; <span class="md:hidden">กลับ</span><span class="hidden md:inline">กลับหน้าจัดการข้อมูล</span>
                    </button>
                    <button type="button" @click="startAddDivision"
                        class="bg-navy hover:bg-navy-deep text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                        + เพิ่มฝ่าย
                    </button>
                </div>
            </div>

            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>
            <p v-if="loading" class="text-slate-500">กำลังโหลดข้อมูล...</p>

            <template v-else>
                <!-- ฟอร์มเพิ่มฝ่าย (โผล่ในหน้าเดียวกัน) -->
                <div v-if="addingDivision" class="bg-white border border-line rounded-xl shadow-sm p-3 lg:p-4 mb-4 border-l-4 border-l-gold">
                    <h2 class="font-bold text-sm lg:text-lg text-navy mb-3">เพิ่มฝ่ายใหม่</h2>

                    <div class="grid grid-cols-2 gap-2 md:gap-3">
                        <label class="block col-span-2 md:col-span-1">
                            <span class="text-xs lg:text-sm text-slate-600">รหัสหน่วยงาน (costctr)</span>
                            <input v-model="newDivision.costctr" maxlength="8"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" placeholder="เช่น O0006" />
                        </label>
                        <label class="block col-span-2 md:col-span-1">
                            <span class="text-xs lg:text-sm text-slate-600">ชื่อฝ่าย</span>
                            <input v-model="newDivision.name" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                        </label>
                        <label class="block">
                            <span class="text-xs lg:text-sm text-slate-600">ตัวย่อ</span>
                            <input v-model="newDivision.abbr" maxlength="20"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" placeholder="เช่น อปภ." />
                        </label>
                        <label class="block">
                            <span class="text-xs lg:text-sm text-slate-600">สถานะ</span>
                            <select v-model.number="newDivision.status"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                <option :value="1">ใช้งาน</option>
                                <option :value="0">ปิดใช้งาน</option>
                            </select>
                        </label>
                    </div>

                    <div class="grid grid-cols-2 md:flex gap-2 mt-3">
                        <button type="button" :disabled="saving" @click="saveNewDivision"
                            class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                            บันทึก
                        </button>
                        <button type="button" @click="addingDivision = false"
                            class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                    </div>
                </div>

                <!-- เลือกหน่วยงาน -->
                <div class="bg-white border border-line rounded-xl shadow-sm p-3 lg:p-4 mb-4">
                    <label class="block max-w-xl">
                        <span class="text-xs lg:text-sm text-slate-600">เลือกหน่วยงาน</span>
                        <OrgSelect v-model="selectedCostctr" :options="divisionOptions" class="mt-1" />
                    </label>
                </div>

                <template v-if="selectedDivision">
                    <!-- ข้อมูลฝ่าย -->
                    <div class="bg-white border border-line rounded-xl shadow-sm p-3 lg:p-4 mb-4">
                        <div class="flex flex-wrap items-center justify-between gap-2 mb-1 md:mb-3">
                            <h2 class="font-bold text-sm lg:text-lg text-navy">ข้อมูลฝ่าย</h2>

                            <div v-if="!editingDivision" class="flex items-center gap-2">
                                <span class="hidden md:inline text-xs text-slate-500">
                                    มียานพาหนะ ผู้ใช้ และแผนตรวจอ้างอิงอยู่ {{ selectedDivision.in_use }} รายการ
                                </span>
                                <button type="button" @click="editingDivision = true"
                                    class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                    แก้ไข
                                </button>
                            </div>

                            <div v-else class="hidden md:flex gap-2">
                                <button type="button" :disabled="saving" @click="saveDivision"
                                    class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                    บันทึก
                                </button>
                                <button type="button" @click="resetDivisionDraft"
                                    class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                            </div>
                        </div>
                        <p v-if="!editingDivision" class="md:hidden mb-3 text-xs text-slate-500">
                            มียานพาหนะ ผู้ใช้ และแผนตรวจอ้างอิงอยู่ {{ selectedDivision.in_use }} รายการ
                        </p>

                        <div class="grid grid-cols-2 gap-2 md:gap-3">
                            <label class="block col-span-2 md:col-span-1">
                                <span class="text-xs lg:text-sm text-slate-600">รหัสหน่วยงาน (costctr)</span>
                                <input :value="divisionDraft.costctr" readonly
                                    class="mt-1 w-full bg-gray-100 border border-line text-slate-600 rounded-lg px-3 py-1.5 lg:py-2" />
                                <span class="text-xs text-slate-500">
                                    แก้ไม่ได้ เพราะมียานพาหนะ ผู้ใช้ และแผนตรวจอ้างอิงอยู่
                                </span>
                            </label>

                            <label class="block col-span-2 md:col-span-1">
                                <span class="text-xs lg:text-sm text-slate-600">ชื่อฝ่าย</span>
                                <input v-model="divisionDraft.name" :readonly="!editingDivision"
                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                                    :class="{ '!bg-gray-100': !editingDivision }" />
                            </label>

                            <label class="block">
                                <span class="text-xs lg:text-sm text-slate-600">ตัวย่อ</span>
                                <input v-model="divisionDraft.abbr" :readonly="!editingDivision" maxlength="20"
                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                                    :class="{ '!bg-gray-100': !editingDivision }" placeholder="เช่น อปภ." />
                                <span v-if="!divisionDraft.abbr" class="text-xs text-orange-600">
                                    ยังไม่มีตัวย่อ ตอนนำเข้าข้อมูลยานพาหนะจะจับคู่ฝ่ายนี้ไม่ได้
                                </span>
                            </label>

                            <label class="block">
                                <span class="text-xs lg:text-sm text-slate-600">สถานะ</span>
                                <select v-model.number="divisionDraft.status" :disabled="!editingDivision"
                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                    <option :value="1">ใช้งาน</option>
                                    <option :value="0">ปิดใช้งาน</option>
                                </select>
                            </label>
                        </div>

                        <!-- มือถือ: ปุ่มอยู่ท้ายฟอร์ม ครึ่งต่อครึ่ง -->
                        <div v-if="editingDivision" class="md:hidden grid grid-cols-2 gap-2 mt-3">
                            <button type="button" :disabled="saving" @click="saveDivision"
                                class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                บันทึก
                            </button>
                            <button type="button" @click="resetDivisionDraft"
                                class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                        </div>
                    </div>

                    <!-- กองและแผนก -->
                    <div class="bg-white border border-line rounded-xl shadow-sm p-3 lg:p-4">
                        <!-- มือถือ: หัวกล่องอยู่บน 2 ปุ่มครึ่งต่อครึ่งอยู่ล่าง / 768px ขึ้นไปแถวเดียว -->
                        <div class="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-2 mb-3">
                            <h2 class="font-bold text-sm lg:text-lg text-navy">กองและแผนกในฝ่ายนี้</h2>
                            <div class="grid grid-cols-2 md:flex gap-2">
                                <button type="button" @click="startAddUnit('กอง')"
                                    class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                    + เพิ่มกอง
                                </button>
                                <button type="button" @click="startAddUnit('แผนก')"
                                    class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-2 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm whitespace-nowrap transition-colors">
                                    + เพิ่มแผนกขึ้นตรง
                                </button>
                            </div>
                        </div>

                        <!-- ฟอร์มเพิ่มกอง/แผนก -->
                        <!-- ฟอร์มที่แทรกอยู่กลางรายการ (ทั้งเพิ่มและแก้ไข) ใช้พื้นทองอ่อน
                             ไม่ใช้พื้น mist เพราะช่องกรอกเป็นสี mist อยู่แล้ว ถ้ากล่องสีเดียวกัน
                             จะมองไม่ออกว่าตรงไหนเป็นช่องกรอก -->
                        <div v-if="addingUnit && !addingUnit.parent_unit_id"
                            class="border-l-4 border-l-gold bg-gold/10 rounded-lg p-3 mb-3">
                            <p class="font-medium text-navy mb-2">
                                {{ addingUnit.unit_type === "แผนก"
                                    ? `เพิ่มแผนกที่ขึ้นตรงกับ ${selectedDivision.abbr || selectedDivision.name} (ไม่อยู่ใต้กอง)`
                                    : "เพิ่มกองใหม่" }}
                            </p>
                            <div class="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
                                <label class="block col-span-2 md:col-span-1">
                                    <span class="text-xs lg:text-sm text-slate-600">ชื่อ{{ addingUnit.unit_type }}</span>
                                    <input v-model="newUnit.name" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                </label>
                                <label class="block">
                                    <span class="text-xs lg:text-sm text-slate-600">ตัวย่อ</span>
                                    <input v-model="newUnit.abbr" maxlength="20"
                                        class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" placeholder="เช่น หบพ-ห." />
                                </label>
                                <label class="block">
                                    <span class="text-xs lg:text-sm text-slate-600">สถานะ</span>
                                    <select v-model.number="newUnit.status"
                                        class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                        <option :value="1">ใช้งาน</option>
                                        <option :value="0">ปิดใช้งาน</option>
                                    </select>
                                </label>
                            </div>
                            <div class="grid grid-cols-2 md:flex gap-2 mt-3">
                                <button type="button" :disabled="saving" @click="saveNewUnit"
                                    class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                    บันทึก
                                </button>
                                <button type="button" @click="cancelUnitForms"
                                    class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                            </div>
                        </div>

                        <p v-if="!unitGroups.length" class="text-xs lg:text-sm text-slate-500">
                            ยังไม่มีกองหรือแผนกในฝ่ายนี้
                        </p>

                        <!-- กลุ่มแผนกที่ขึ้นตรงกับฝ่าย (ถ้ามี) แล้วตามด้วยกองทีละกอง -->
                        <div v-for="section in unitGroups" :key="section.unit_id || 'direct'"
                            class="border border-line rounded-lg mb-3 overflow-hidden md:overflow-visible">
                            <!-- หัวกลุ่มแผนกที่ขึ้นตรงกับฝ่าย -->
                            <div v-if="section.direct" class="p-3 bg-mist md:rounded-t-lg">
                                <b class="block md:inline text-sm lg:text-base">
                                    แผนกที่ขึ้นตรงกับ {{ selectedDivision.abbr || selectedDivision.name }}
                                </b>
                                <span class="md:ml-2 text-xs text-slate-500">ไม่อยู่ใต้กอง {{ section.departments.length }} แผนก</span>
                            </div>

                            <!-- โหมดแก้ไขกอง -->
                            <div v-else-if="editingUnitId === section.unit_id" class="p-3 bg-gold/10">
                                <p class="font-medium text-navy mb-2">แก้ไขกอง</p>
                                <div class="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
                                    <label class="block col-span-2 md:col-span-1">
                                        <span class="text-xs lg:text-sm text-slate-600">ชื่อกอง</span>
                                        <input v-model="unitDraft.name" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    </label>
                                    <label class="block">
                                        <span class="text-xs lg:text-sm text-slate-600">ตัวย่อ</span>
                                        <input v-model="unitDraft.abbr" maxlength="20"
                                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    </label>
                                    <label class="block">
                                        <span class="text-xs lg:text-sm text-slate-600">สถานะ</span>
                                        <select v-model.number="unitDraft.status"
                                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                            <option :value="1">ใช้งาน</option>
                                            <option :value="0">ปิดใช้งาน</option>
                                        </select>
                                    </label>
                                </div>
                                <div class="grid grid-cols-2 md:flex gap-2 mt-3">
                                    <button type="button" :disabled="saving" @click="saveUnit"
                                        class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                        บันทึก
                                    </button>
                                    <button type="button" @click="cancelUnitForms"
                                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                                </div>
                            </div>

                            <!-- โหมดอ่านอย่างเดียว
                                 มือถือ (ต่ำกว่า 768px): พื้นฟ้าอ่อน ชื่อเต็มบรรทัด / ตัวย่อ+สถานะ / 3 ปุ่มแถวเดียวกว้างเท่ากัน
                                 768px ขึ้นไป: แถวเดียวเหมือนเดิม (md:contents ให้ปุ่มกลับไปเรียงต่อท้ายชื่อ) -->
                            <div v-else class="p-3 bg-mist md:bg-transparent md:flex md:flex-wrap md:items-center md:gap-2">
                                <div class="md:flex-1 md:min-w-[220px]">
                                    <b class="block md:inline text-sm lg:text-base">{{ section.name }}</b>
                                    <span v-if="section.abbr"
                                        class="md:ml-2 bg-blue-200 text-navy rounded px-2 text-xs">
                                        {{ section.abbr }}
                                    </span>
                                    <span v-else class="md:ml-2 text-xs text-orange-600">ยังไม่มีตัวย่อ</span>
                                    <span class="ml-2 text-xs text-slate-500">
                                        <span class="hidden md:inline">· </span>{{ statusLabel(section.status) }} · ใช้งานอยู่ {{ section.in_use }} รายการ
                                    </span>
                                </div>
                                <div class="grid grid-cols-3 gap-2 mt-2 md:contents">
                                    <button type="button" @click="startEditUnit(section)"
                                        class="min-h-[36px] md:min-h-0 bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-3 py-1.5 text-xs transition-colors">แก้ไข</button>
                                    <button type="button" @click="startAddUnit('แผนก', section.unit_id)"
                                        class="min-h-[36px] md:min-h-0 whitespace-nowrap bg-white border border-line text-navy hover:bg-mist rounded-lg px-1 md:px-3 py-1.5 text-xs transition-colors">+ เพิ่มแผนก</button>
                                    <button type="button" @click="removeUnit(section)"
                                        class="min-h-[36px] md:min-h-0 bg-red-600 hover:bg-red-700 text-white rounded-lg px-3 py-1.5 text-xs transition-colors">ลบ</button>
                                </div>
                            </div>

                            <!-- ฟอร์มเพิ่มแผนกใต้กองนี้ -->
                            <div v-if="!section.direct && addingUnit && addingUnit.parent_unit_id === section.unit_id"
                                class="border-t border-line bg-gold/10 p-3">
                                <p class="font-medium text-navy mb-2">เพิ่มแผนกใต้ {{ section.name }}</p>
                                <div class="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
                                    <label class="block col-span-2 md:col-span-1">
                                        <span class="text-xs lg:text-sm text-slate-600">ชื่อแผนก</span>
                                        <input v-model="newUnit.name" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    </label>
                                    <label class="block">
                                        <span class="text-xs lg:text-sm text-slate-600">ตัวย่อ</span>
                                        <input v-model="newUnit.abbr" maxlength="20"
                                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    </label>
                                    <label class="block">
                                        <span class="text-xs lg:text-sm text-slate-600">สถานะ</span>
                                        <select v-model.number="newUnit.status"
                                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                            <option :value="1">ใช้งาน</option>
                                            <option :value="0">ปิดใช้งาน</option>
                                        </select>
                                    </label>
                                </div>
                                <div class="grid grid-cols-2 md:flex gap-2 mt-3">
                                    <button type="button" :disabled="saving" @click="saveNewUnit"
                                        class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                        บันทึก
                                    </button>
                                    <button type="button" @click="cancelUnitForms"
                                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                                </div>
                            </div>

                            <!-- แผนกใต้กอง มือถือมีเส้นตั้งทางซ้ายต่อเนื่อง ให้เห็นว่าอยู่ใต้กองนี้ -->
                            <div v-if="section.departments.length" class="border-t border-line">
                                <div v-for="dept in section.departments" :key="dept.unit_id"
                                    class="ml-3 md:ml-0 pl-2.5 pr-3 md:px-3 py-2 border-b border-l-2 md:border-l-0 border-line border-l-navy/30 last:border-b-0">
                                    <div v-if="editingUnitId === dept.unit_id" class="bg-gold/10 p-2 rounded-lg">
                                        <p class="font-medium text-navy mb-2 text-[13px] lg:text-sm">แก้ไขแผนก</p>
                                        <div class="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
                                            <label class="block col-span-2 md:col-span-1">
                                                <span class="text-xs lg:text-sm text-slate-600">ชื่อแผนก</span>
                                                <input v-model="unitDraft.name"
                                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                            </label>
                                            <label class="block">
                                                <span class="text-xs lg:text-sm text-slate-600">ตัวย่อ</span>
                                                <input v-model="unitDraft.abbr" maxlength="20"
                                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                            </label>
                                            <label class="block">
                                                <span class="text-xs lg:text-sm text-slate-600">สถานะ</span>
                                                <select v-model.number="unitDraft.status"
                                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                                    <option :value="1">ใช้งาน</option>
                                                    <option :value="0">ปิดใช้งาน</option>
                                                </select>
                                            </label>
                                        </div>
                                        <div class="grid grid-cols-2 md:flex gap-2 mt-3">
                                            <button type="button" :disabled="saving" @click="saveUnit"
                                                class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                                บันทึก
                                            </button>
                                            <button type="button" @click="cancelUnitForms"
                                                class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                                        </div>
                                    </div>

                                    <!-- มือถือ: บรรทัดบน = ชื่อเต็มบรรทัด / บรรทัดล่าง = ตัวย่อ+สถานะ แล้วปุ่มชิดขวา
                                         (contents ให้ชื่อกับรายละเอียดเป็นลูกของแถวโดยตรง 768px ขึ้นไปกลับเป็นก้อนเดียวเหมือนเดิม) -->
                                    <div v-else class="flex flex-wrap items-center gap-x-2 gap-y-1 md:gap-2 text-[13px] lg:text-sm">
                                        <div class="contents md:block md:flex-1 md:min-w-[200px] text-slate-700 md:pl-4">
                                            <span class="basis-full"><span class="hidden md:inline">↳ </span>{{ dept.name }}</span>
                                            <span class="flex-1 min-w-0">
                                                <span v-if="dept.abbr"
                                                    class="mr-2 md:mr-0 md:ml-2 bg-blue-200 text-navy rounded px-2 text-xs">
                                                    {{ dept.abbr }}
                                                </span>
                                                <span class="md:ml-2 text-xs text-slate-500 whitespace-nowrap">
                                                    <span class="hidden md:inline">· </span>{{ statusLabel(dept.status) }}
                                                </span>
                                            </span>
                                        </div>
                                        <button type="button" @click="startEditUnit(dept)"
                                            class="min-h-[32px] md:min-h-0 bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-3 py-1.5 text-xs transition-colors">แก้ไข</button>
                                        <button type="button" @click="removeUnit(dept)"
                                            class="min-h-[32px] md:min-h-0 bg-red-600 hover:bg-red-700 text-white rounded-lg px-3 py-1.5 text-xs transition-colors">ลบ</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </template>
            </template>
        </div>
    </div>
</template>
