<!--หน้าจัดการข้อมูลหน่วยงาน (เฉพาะผู้ดูแลระบบ)-->
<!--เลือกฝ่ายจาก dropdown แล้วดู/แก้ข้อมูลฝ่ายนั้น พร้อมกองและแผนกข้างใน-->
<!--ทุกช่องเป็นแบบอ่านอย่างเดียวก่อน ต้องกดปุ่มแก้ไขจึงจะพิมพ์ได้-->
<script>
import Swal from "sweetalert2";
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
                title: `ลบ${unit.unit_type} "${unit.name}"?`,
                text: "ลบได้เฉพาะหน่วยงานที่ยังไม่มีรถหรือผู้ใช้สังกัดอยู่",
                icon: "warning",
                showCancelButton: true,
                confirmButtonColor: "#d33",
                cancelButtonColor: "#3085d6",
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
    <div class="min-h-screen bg-mist text-left">
        <div class="container mx-auto p-4">
            <div class="flex flex-wrap items-center justify-between gap-2 my-6">
                <h1 class="text-navy text-3xl font-bold">จัดการหน่วยงาน</h1>
                <div class="flex gap-2">
                    <button type="button" @click="$router.push({ name: 'ManageHome' })"
                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                        กลับหน้าจัดการข้อมูล
                    </button>
                    <button type="button" @click="startAddDivision"
                        class="bg-navy hover:bg-navy-deep text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                        เพิ่มฝ่าย
                    </button>
                </div>
            </div>

            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-sm">{{ error }}</p>
            <p v-if="loading" class="text-slate-500">กำลังโหลดข้อมูล...</p>

            <template v-else>
                <!-- ฟอร์มเพิ่มฝ่าย (โผล่ในหน้าเดียวกัน) -->
                <div v-if="addingDivision" class="bg-white border border-line rounded-xl shadow-sm p-4 mb-4 border-l-4 border-l-gold">
                    <h2 class="font-bold text-lg text-navy mb-3">เพิ่มฝ่ายใหม่</h2>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label class="block">
                            <span class="text-sm text-slate-600">รหัสหน่วยงาน (costctr)</span>
                            <input v-model="newDivision.costctr" maxlength="8"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" placeholder="เช่น O0006" />
                        </label>
                        <label class="block">
                            <span class="text-sm text-slate-600">ชื่อฝ่าย</span>
                            <input v-model="newDivision.name" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                        </label>
                        <label class="block">
                            <span class="text-sm text-slate-600">ตัวย่อ</span>
                            <input v-model="newDivision.abbr" maxlength="20"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" placeholder="เช่น อปภ." />
                        </label>
                        <label class="block">
                            <span class="text-sm text-slate-600">สถานะ</span>
                            <select v-model.number="newDivision.status"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                <option :value="1">ใช้งาน</option>
                                <option :value="0">ปิดใช้งาน</option>
                            </select>
                        </label>
                    </div>

                    <div class="flex gap-2 mt-3">
                        <button type="button" :disabled="saving" @click="saveNewDivision"
                            class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                            บันทึก
                        </button>
                        <button type="button" @click="addingDivision = false"
                            class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">ยกเลิก</button>
                    </div>
                </div>

                <!-- เลือกหน่วยงาน -->
                <div class="bg-white border border-line rounded-xl shadow-sm p-4 mb-4">
                    <label class="block max-w-xl">
                        <span class="text-sm text-slate-600">เลือกหน่วยงาน</span>
                        <OrgSelect v-model="selectedCostctr" :options="divisionOptions" class="mt-1" />
                    </label>
                </div>

                <template v-if="selectedDivision">
                    <!-- ข้อมูลฝ่าย -->
                    <div class="bg-white border border-line rounded-xl shadow-sm p-4 mb-4">
                        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <h2 class="font-bold text-lg text-navy">ข้อมูลฝ่าย</h2>

                            <div v-if="!editingDivision" class="flex items-center gap-2">
                                <span class="text-xs text-slate-500">
                                    มีรถ ผู้ใช้ และแผนตรวจอ้างอิงอยู่ {{ selectedDivision.in_use }} รายการ
                                </span>
                                <button type="button" @click="editingDivision = true"
                                    class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-4 py-2 text-sm transition-colors">
                                    แก้ไข
                                </button>
                            </div>

                            <div v-else class="flex gap-2">
                                <button type="button" :disabled="saving" @click="saveDivision"
                                    class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                                    บันทึก
                                </button>
                                <button type="button" @click="resetDivisionDraft"
                                    class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">ยกเลิก</button>
                            </div>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <label class="block">
                                <span class="text-sm text-slate-600">รหัสหน่วยงาน (costctr)</span>
                                <input :value="divisionDraft.costctr" readonly
                                    class="mt-1 w-full bg-gray-100 border border-line text-slate-600 rounded-lg px-3 py-2" />
                                <span class="text-xs text-slate-500">
                                    แก้ไม่ได้ เพราะมีรถ ผู้ใช้ และแผนตรวจอ้างอิงอยู่
                                </span>
                            </label>

                            <label class="block">
                                <span class="text-sm text-slate-600">ชื่อฝ่าย</span>
                                <input v-model="divisionDraft.name" :readonly="!editingDivision"
                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                                    :class="{ '!bg-gray-100': !editingDivision }" />
                            </label>

                            <label class="block">
                                <span class="text-sm text-slate-600">ตัวย่อ</span>
                                <input v-model="divisionDraft.abbr" :readonly="!editingDivision" maxlength="20"
                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                                    :class="{ '!bg-gray-100': !editingDivision }" placeholder="เช่น อปภ." />
                                <span v-if="!divisionDraft.abbr" class="text-xs text-orange-600">
                                    ยังไม่มีตัวย่อ ตอนนำเข้าข้อมูลรถจะจับคู่ฝ่ายนี้ไม่ได้
                                </span>
                            </label>

                            <label class="block">
                                <span class="text-sm text-slate-600">สถานะ</span>
                                <select v-model.number="divisionDraft.status" :disabled="!editingDivision"
                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                    <option :value="1">ใช้งาน</option>
                                    <option :value="0">ปิดใช้งาน</option>
                                </select>
                            </label>
                        </div>
                    </div>

                    <!-- กองและแผนก -->
                    <div class="bg-white border border-line rounded-xl shadow-sm p-4">
                        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <h2 class="font-bold text-lg text-navy">กองและแผนกในฝ่ายนี้</h2>
                            <button type="button" @click="startAddUnit('กอง')"
                                class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-4 py-2 text-sm transition-colors">
                                เพิ่มกอง
                            </button>
                        </div>

                        <!-- ฟอร์มเพิ่มกอง/แผนก -->
                        <!-- ฟอร์มที่แทรกอยู่กลางรายการ (ทั้งเพิ่มและแก้ไข) ใช้พื้นทองอ่อน
                             ไม่ใช้พื้น mist เพราะช่องกรอกเป็นสี mist อยู่แล้ว ถ้ากล่องสีเดียวกัน
                             จะมองไม่ออกว่าตรงไหนเป็นช่องกรอก -->
                        <div v-if="addingUnit && !addingUnit.parent_unit_id"
                            class="border-l-4 border-l-gold bg-gold/10 rounded-lg p-3 mb-3">
                            <p class="font-medium text-navy mb-2">เพิ่ม{{ addingUnit.unit_type }}ใหม่</p>
                            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <label class="block">
                                    <span class="text-sm text-slate-600">ชื่อ{{ addingUnit.unit_type }}</span>
                                    <input v-model="newUnit.name" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                </label>
                                <label class="block">
                                    <span class="text-sm text-slate-600">ตัวย่อ</span>
                                    <input v-model="newUnit.abbr" maxlength="20"
                                        class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" placeholder="เช่น หบพ-ห." />
                                </label>
                                <label class="block">
                                    <span class="text-sm text-slate-600">สถานะ</span>
                                    <select v-model.number="newUnit.status"
                                        class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                        <option :value="1">ใช้งาน</option>
                                        <option :value="0">ปิดใช้งาน</option>
                                    </select>
                                </label>
                            </div>
                            <div class="flex gap-2 mt-3">
                                <button type="button" :disabled="saving" @click="saveNewUnit"
                                    class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                                    บันทึก
                                </button>
                                <button type="button" @click="cancelUnitForms"
                                    class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">ยกเลิก</button>
                            </div>
                        </div>

                        <p v-if="!selectedDivision.sections.length" class="text-sm text-slate-500">
                            ยังไม่มีกองในฝ่ายนี้ · แผนกต้องอยู่ใต้กอง จึงต้องเพิ่มกองก่อนจึงจะเพิ่มแผนกได้
                        </p>

                        <!-- กอง -->
                        <div v-for="section in selectedDivision.sections" :key="section.unit_id"
                            class="border border-line rounded-lg mb-3">
                            <!-- โหมดแก้ไขกอง -->
                            <div v-if="editingUnitId === section.unit_id" class="p-3 bg-gold/10">
                                <p class="font-medium text-navy mb-2">แก้ไขกอง</p>
                                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <label class="block">
                                        <span class="text-sm text-slate-600">ชื่อกอง</span>
                                        <input v-model="unitDraft.name" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    </label>
                                    <label class="block">
                                        <span class="text-sm text-slate-600">ตัวย่อ</span>
                                        <input v-model="unitDraft.abbr" maxlength="20"
                                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    </label>
                                    <label class="block">
                                        <span class="text-sm text-slate-600">สถานะ</span>
                                        <select v-model.number="unitDraft.status"
                                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                            <option :value="1">ใช้งาน</option>
                                            <option :value="0">ปิดใช้งาน</option>
                                        </select>
                                    </label>
                                </div>
                                <div class="flex gap-2 mt-3">
                                    <button type="button" :disabled="saving" @click="saveUnit"
                                        class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                                        บันทึก
                                    </button>
                                    <button type="button" @click="cancelUnitForms"
                                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">ยกเลิก</button>
                                </div>
                            </div>

                            <!-- โหมดอ่านอย่างเดียว -->
                            <div v-else class="flex flex-wrap items-center gap-2 p-3">
                                <div class="flex-1 min-w-[220px]">
                                    <b>{{ section.name }}</b>
                                    <span v-if="section.abbr"
                                        class="ml-2 bg-blue-200 text-navy rounded px-2 text-xs">
                                        {{ section.abbr }}
                                    </span>
                                    <span v-else class="ml-2 text-xs text-orange-600">ยังไม่มีตัวย่อ</span>
                                    <span class="ml-2 text-xs text-slate-500">
                                        · {{ statusLabel(section.status) }} · ใช้งานอยู่ {{ section.in_use }} รายการ
                                    </span>
                                </div>
                                <button type="button" @click="startEditUnit(section)"
                                    class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-3 py-1.5 text-xs transition-colors">แก้ไข</button>
                                <button type="button" @click="startAddUnit('แผนก', section.unit_id)"
                                    class="bg-white border border-line text-navy hover:bg-mist rounded-lg px-3 py-1.5 text-xs transition-colors">เพิ่มแผนก</button>
                                <button type="button" @click="removeUnit(section)"
                                    class="bg-red-600 hover:bg-red-700 text-white rounded-lg px-3 py-1.5 text-xs transition-colors">ลบ</button>
                            </div>

                            <!-- ฟอร์มเพิ่มแผนกใต้กองนี้ -->
                            <div v-if="addingUnit && addingUnit.parent_unit_id === section.unit_id"
                                class="border-t border-line bg-gold/10 p-3">
                                <p class="font-medium text-navy mb-2">เพิ่มแผนกใต้ {{ section.name }}</p>
                                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <label class="block">
                                        <span class="text-sm text-slate-600">ชื่อแผนก</span>
                                        <input v-model="newUnit.name" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    </label>
                                    <label class="block">
                                        <span class="text-sm text-slate-600">ตัวย่อ</span>
                                        <input v-model="newUnit.abbr" maxlength="20"
                                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    </label>
                                    <label class="block">
                                        <span class="text-sm text-slate-600">สถานะ</span>
                                        <select v-model.number="newUnit.status"
                                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                            <option :value="1">ใช้งาน</option>
                                            <option :value="0">ปิดใช้งาน</option>
                                        </select>
                                    </label>
                                </div>
                                <div class="flex gap-2 mt-3">
                                    <button type="button" :disabled="saving" @click="saveNewUnit"
                                        class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                                        บันทึก
                                    </button>
                                    <button type="button" @click="cancelUnitForms"
                                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">ยกเลิก</button>
                                </div>
                            </div>

                            <!-- แผนกใต้กอง -->
                            <div v-if="section.departments.length" class="border-t border-line">
                                <div v-for="dept in section.departments" :key="dept.unit_id"
                                    class="px-3 py-2 border-b border-line last:border-b-0">
                                    <div v-if="editingUnitId === dept.unit_id" class="bg-gold/10 p-2 rounded-lg">
                                        <p class="font-medium text-navy mb-2 text-sm">แก้ไขแผนก</p>
                                        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                                            <label class="block">
                                                <span class="text-sm text-slate-600">ชื่อแผนก</span>
                                                <input v-model="unitDraft.name"
                                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                            </label>
                                            <label class="block">
                                                <span class="text-sm text-slate-600">ตัวย่อ</span>
                                                <input v-model="unitDraft.abbr" maxlength="20"
                                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                            </label>
                                            <label class="block">
                                                <span class="text-sm text-slate-600">สถานะ</span>
                                                <select v-model.number="unitDraft.status"
                                                    class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                                                    <option :value="1">ใช้งาน</option>
                                                    <option :value="0">ปิดใช้งาน</option>
                                                </select>
                                            </label>
                                        </div>
                                        <div class="flex gap-2 mt-3">
                                            <button type="button" :disabled="saving" @click="saveUnit"
                                                class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                                                บันทึก
                                            </button>
                                            <button type="button" @click="cancelUnitForms"
                                                class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">ยกเลิก</button>
                                        </div>
                                    </div>

                                    <div v-else class="flex flex-wrap items-center gap-2 text-sm">
                                        <div class="flex-1 min-w-[200px] text-slate-700 pl-4">
                                            ↳ {{ dept.name }}
                                            <span v-if="dept.abbr"
                                                class="ml-2 bg-blue-200 text-navy rounded px-2 text-xs">
                                                {{ dept.abbr }}
                                            </span>
                                            <span class="ml-2 text-xs text-slate-500">
                                                · {{ statusLabel(dept.status) }}
                                            </span>
                                        </div>
                                        <button type="button" @click="startEditUnit(dept)"
                                            class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-3 py-1.5 text-xs transition-colors">แก้ไข</button>
                                        <button type="button" @click="removeUnit(dept)"
                                            class="bg-red-600 hover:bg-red-700 text-white rounded-lg px-3 py-1.5 text-xs transition-colors">ลบ</button>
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
