<!--หน้าจัดการข้อมูลยานพาหนะ (เฉพาะผู้ดูแลระบบ)-->
<!--รายการด้านบน เลือกคันไหนแล้วดูรายละเอียดด้านล่าง-->
<!--ทุกช่องอ่านอย่างเดียวก่อน ต้องกดปุ่มแก้ไขจึงจะพิมพ์ได้-->
<script>
import Swal from "sweetalert2";
import api from "@/services/api";
import OrgSelect from "@/components/OrgSelect.vue";

const emptyVehicle = () => ({
    vehicle_id: null,
    asset_no: "",
    plate_no: "",
    plate_province: "",
    brand: "",
    vehicle_type: "",
    color: "",
    chassis_no: "",
    engine_no: "",
    fuel_type: "",
    first_use_date: "",
    form_id: "",
    orgid: "",
    unit_id: null,
    status: 1,
    note: "",
});

// สถานะรถ ตรงกับ VEHICLE_STATUS ใน backend/services/vehicleRules.js
// 3 คือสถานะเดียวกับ "พักการตรวจ" ที่ตัวนำเข้าใช้ เปลี่ยนแค่ชื่อที่แสดง
const STATUS_LABEL = { 1: "ใช้งาน", 2: "จำหน่ายแล้ว", 3: "ระงับการใช้งานชั่วคราว" };
const STATUS_CLASS = {
    1: "bg-green-100 text-green-800",
    2: "bg-gray-200 text-gray-600",
    3: "bg-amber-100 text-amber-800",
};

export default {
    name: "VehicleManage",
    components: { OrgSelect },
    data() {
        return {
            vehicles: [],
            divisions: [],
            forms: [],
            vehicleTypes: [],
            vehicleColors: [],

            filters: { search: "", orgid: "", form_id: "", status: "" },

            selectedId: null,
            draft: emptyVehicle(),
            mode: "view", // view | edit | create

            // ช่องเลือกสังกัดแบบลดหลั่น
            sections: [], // กอง ในฝ่ายที่เลือก
            departments: [], // แผนก ในกองที่เลือก
            selectedSectionId: null,

            planCount: 0,
            loading: true,
            saving: false,
            error: "",
        };
    },
    computed: {
        // รายการฝ่ายให้ช่องค้นหา OrgSelect (ค้นได้จาก ตัวย่อ ชื่อเต็ม และรหัส)
        divisionOptions() {
            return this.divisions.map((d) => ({ value: d.costctr, abbr: d.abbr, name: d.name, code: d.costctr }));
        },
        selectedVehicle() {
            return this.vehicles.find((v) => v.vehicle_id === this.selectedId) || null;
        },
        readonly() {
            return this.mode === "view";
        },
    },
    created() {
        this.init();
    },
    methods: {
        async init() {
            try {
                const res = await api.get("/vehicles/manage/options");
                this.divisions = res.data.divisions;
                this.forms = res.data.forms;
                this.vehicleTypes = res.data.vehicle_types;
                this.vehicleColors = res.data.vehicle_colors || [];
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดตัวเลือกไม่สำเร็จ";
            }
            await this.loadList();
        },

        // ตัดช่องที่ยังไม่ได้กรอกออกก่อนส่ง จะได้ไม่ส่งค่าว่างไปให้ backend ตีความ
        activeFilters() {
            const out = {};
            Object.entries(this.filters).forEach(([key, value]) => {
                if (value !== "" && value !== null && value !== undefined) out[key] = value;
            });
            return out;
        },

        async loadList() {
            this.loading = true;
            try {
                const res = await api.get("/vehicles/manage", { params: this.activeFilters() });
                this.vehicles = res.data.vehicles;
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดรายการยานพาหนะไม่สำเร็จ";
            } finally {
                this.loading = false;
            }
        },

        async select(vehicle) {
            this.selectedId = vehicle.vehicle_id;
            this.mode = "view";

            try {
                const res = await api.get(`/vehicles/manage/${vehicle.vehicle_id}`);
                this.planCount = res.data.plan_count;
                this.fillDraft(res.data.vehicle);
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดข้อมูลยานพาหนะไม่สำเร็จ";
            }
        },

        fillDraft(v) {
            this.draft = {
                vehicle_id: v.vehicle_id,
                asset_no: v.asset_no || "",
                plate_no: v.plate_no || "",
                plate_province: v.plate_province || "",
                brand: v.brand || "",
                vehicle_type: v.vehicle_type || "",
                color: v.color || "",
                chassis_no: v.chassis_no || "",
                engine_no: v.engine_no || "",
                fuel_type: v.fuel_type || "",
                first_use_date: v.first_use_date || "",
                form_id: v.form_id || "",
                orgid: v.orgid || "",
                unit_id: v.unit_id || null,
                status: v.status,
                note: v.note || "",
            };

            // ตั้งค่าช่องกอง/แผนกให้ตรงกับหน่วยย่อยที่รถสังกัด
            const unit = v.unit;
            this.selectedSectionId = unit
                ? unit.unit_type === "กอง"
                    ? unit.unit_id
                    : unit.parent_unit_id
                : null;

            this.loadSections(v.orgid).then(() => {
                if (this.selectedSectionId) this.loadDepartments(this.selectedSectionId);
            });
        },

        // กดจากปุ่มในแถว เข้าโหมดแก้ไขให้เลย ไม่ต้องคลิกแถวแล้วไปหาปุ่มอีกที
        async editRow(vehicle) {
            await this.select(vehicle);
            this.mode = "edit";
            this.$nextTick(() => {
                this.$refs.detailPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
        },

        startCreate() {
            this.selectedId = null;
            this.planCount = 0;
            this.draft = emptyVehicle();
            this.sections = [];
            this.departments = [];
            this.selectedSectionId = null;
            this.mode = "create";
        },

        cancel() {
            if (this.mode === "create") {
                this.mode = "view";
                this.draft = emptyVehicle();
                return;
            }
            if (this.selectedVehicle) this.select(this.selectedVehicle);
        },

        // ---------- สังกัดแบบลดหลั่น ----------
        async loadSections(orgid) {
            this.sections = [];
            if (!orgid) return;

            try {
                const res = await api.get("/org/units", { params: { orgid, type: "กอง" } });
                this.sections = res.data;
            } catch {
                this.sections = [];
            }
        },
        async loadDepartments(sectionId) {
            this.departments = [];
            if (!sectionId) return;

            try {
                const res = await api.get("/org/units", {
                    params: { type: "แผนก", parent_unit_id: sectionId },
                });
                this.departments = res.data;
            } catch {
                this.departments = [];
            }
        },
        async onOrgChange() {
            // เปลี่ยนฝ่าย = ล้างกองกับแผนก กันไม่ให้เกิดคู่ที่ขัดกัน
            this.selectedSectionId = null;
            this.draft.unit_id = null;
            this.departments = [];
            await this.loadSections(this.draft.orgid);
        },
        async onSectionChange() {
            this.draft.unit_id = this.selectedSectionId; // สังกัดระดับกองไปก่อน
            this.departments = [];
            if (this.selectedSectionId) await this.loadDepartments(this.selectedSectionId);
        },
        onDepartmentChange(event) {
            const value = event.target.value;
            // ไม่เลือกแผนก = สังกัดแค่ระดับกอง
            this.draft.unit_id = value ? Number(value) : this.selectedSectionId;
        },

        // ---------- เดาแบบตรวจจากเลข กฟผ. ----------
        async onAssetNoChange() {
            if (this.readonly || !this.draft.asset_no) return;

            try {
                const res = await api.get("/vehicles/manage/guess-form", {
                    params: { asset_no: this.draft.asset_no },
                });
                // เดาให้เฉพาะตอนยังไม่ได้เลือกแบบตรวจเอง
                if (res.data.form_id && !this.draft.form_id) this.draft.form_id = res.data.form_id;
            } catch {
                // เดาไม่ได้ก็ปล่อยให้เลือกเอง
            }
        },

        // ---------- บันทึก ----------
        async save() {
            this.saving = true;
            try {
                if (this.mode === "create") {
                    const res = await api.post("/vehicles/manage", this.draft);
                    await this.loadList();
                    await this.select(res.data.vehicle);
                } else {
                    await api.put(`/vehicles/manage/${this.draft.vehicle_id}`, this.draft);
                    await this.loadList();
                    this.mode = "view";
                }
            } catch (e) {
                await Swal.fire({
                    title: "บันทึกไม่สำเร็จ",
                    text: e.response?.data?.message || "เกิดข้อผิดพลาด",
                    icon: "error",
                    confirmButtonText: "ตกลง",
                });
            } finally {
                this.saving = false;
            }
        },

        orgLabel(v) {
            const parts = [v.organization ? v.organization.abbr : v.orgid];
            if (v.unit) {
                if (v.unit.parent) parts.push(v.unit.parent.abbr);
                parts.push(v.unit.abbr);
            }
            return parts.join(" · ");
        },
        statusLabel(status) {
            return STATUS_LABEL[status] || "ใช้งาน";
        },
        statusClass(status) {
            return STATUS_CLASS[status] || STATUS_CLASS[1];
        },
    },
};
</script>

<template>
    <div class="min-h-screen bg-mist">
        <div class="container mx-auto p-4">
            <div class="flex flex-wrap items-center justify-between gap-2 my-6">
                <h1 class="text-navy text-3xl font-bold">จัดการยานพาหนะ</h1>
                <div class="flex gap-2">
                    <button type="button" @click="$router.push({ name: 'ManageHome' })"
                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                        กลับหน้าจัดการข้อมูล
                    </button>
                    <button type="button" @click="startCreate"
                        class="bg-navy hover:bg-navy-deep text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                        เพิ่มยานพาหนะ
                    </button>
                </div>
            </div>

            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-sm">{{ error }}</p>

            <!-- ตัวกรอง -->
            <div class="bg-white border border-line rounded-xl shadow-sm p-4 mb-4">
                <div class="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <label class="block">
                        <span class="text-sm text-slate-600">ค้นหา</span>
                        <input v-model="filters.search" @keyup.enter="loadList"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                            placeholder="ทะเบียน เลข กฟผ. ยี่ห้อ เลขเครื่อง" />
                    </label>
                    <label class="block">
                        <span class="text-sm text-slate-600">หน่วยงาน</span>
                        <OrgSelect v-model="filters.orgid" :options="divisionOptions" empty-label="ทุกหน่วยงาน"
                            class="mt-1" @change="loadList" />
                    </label>
                    <label class="block">
                        <span class="text-sm text-slate-600">แบบตรวจ</span>
                        <select v-model="filters.form_id" @change="loadList"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทุกแบบ</option>
                            <option v-for="f in forms" :key="f.id" :value="f.id">{{ f.form_title }}</option>
                        </select>
                    </label>
                    <label class="block">
                        <span class="text-sm text-slate-600">สถานะ</span>
                        <select v-model="filters.status" @change="loadList"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทั้งหมด</option>
                            <option value="1">ใช้งาน</option>
                            <option value="3">ระงับการใช้งานชั่วคราว</option>
                            <option value="2">จำหน่ายแล้ว</option>
                        </select>
                    </label>
                </div>
                <button type="button" @click="loadList"
                    class="mt-3 bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-4 py-2 text-sm transition-colors">
                    ค้นหา
                </button>
            </div>

            <!-- รายการ -->
            <div class="bg-white border border-line rounded-xl shadow-sm p-4 mb-4">
                <p v-if="loading" class="text-slate-500">กำลังโหลดข้อมูล...</p>

                <template v-else>
                    <p class="text-sm text-slate-600 mb-2">
                        พบ {{ vehicles.length }} คัน (แสดงสูงสุด 500) ·
                        กดปุ่ม "แก้ไข" ในแถวเพื่อแก้ข้อมูลหรือเปลี่ยนสถานะเป็นจำหน่ายแล้ว
                    </p>

                    <div class="overflow-x-auto max-h-96 overflow-y-auto">
                        <table class="min-w-full text-sm">
                            <thead class="bg-blue-200 text-navy border-b-2 sticky top-0">
                                <tr>
                                    <th class="text-center py-2 px-2">เลข กฟผ.</th>
                                    <th class="text-center py-2 px-2">ทะเบียน</th>
                                    <th class="text-center py-2 px-2">ยี่ห้อ</th>
                                    <th class="text-center py-2 px-2">ลักษณะ/ประเภท</th>
                                    <th class="text-center py-2 px-2">สี</th>
                                    <th class="text-center py-2 px-2">หน่วยงาน</th>
                                    <th class="text-center py-2 px-2">สถานะ</th>
                                    <th class="text-center py-2 px-2">การดำเนินการ</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="v in vehicles" :key="v.vehicle_id" @click="select(v)"
                                    class="border-t border-line cursor-pointer hover:bg-mist transition-colors"
                                    :class="{ 'bg-gold/25': v.vehicle_id === selectedId }">
                                    <td class="py-2 px-2">{{ v.asset_no || "-" }}</td>
                                    <td class="py-2 px-2">{{ v.plate_no }} {{ v.plate_province }}</td>
                                    <td class="py-2 px-2">{{ v.brand || "-" }}</td>
                                    <td class="py-2 px-2">{{ v.vehicle_type || "-" }}</td>
                                    <td class="py-2 px-2">{{ v.color || "-" }}</td>
                                    <td class="py-2 px-2">{{ orgLabel(v) }}</td>
                                    <td class="text-center py-2 px-2">
                                        <span class="text-xs px-2 py-1 rounded"
                                            :class="statusClass(v.status)">
                                            {{ statusLabel(v.status) }}
                                        </span>
                                    </td>
                                    <td class="text-center py-2 px-2 whitespace-nowrap">
                                        <button type="button" @click.stop="select(v)"
                                            class="bg-white border border-line text-navy hover:bg-mist rounded-lg px-3 py-1 text-xs mr-1 transition-colors">
                                            ดู
                                        </button>
                                        <button type="button" @click.stop="editRow(v)"
                                            class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-3 py-1 text-xs transition-colors">
                                            แก้ไข
                                        </button>
                                    </td>
                                </tr>
                                <tr v-if="!vehicles.length">
                                    <td colspan="8" class="text-center py-4 text-slate-500">ไม่พบข้อมูล</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </template>
            </div>

            <!-- รายละเอียด / ฟอร์ม -->
            <div v-if="!selectedId && mode !== 'create'"
                class="bg-white border border-line rounded-xl shadow-sm p-6 text-center text-slate-500">
                เลือกยานพาหนะจากตารางด้านบน เพื่อดูรายละเอียด แก้ไขข้อมูล หรือเปลี่ยนสถานะ
            </div>

            <div v-else ref="detailPanel" class="bg-white border border-line rounded-xl shadow-sm p-4">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h2 class="font-bold text-lg text-navy">
                        {{ mode === "create" ? "เพิ่มยานพาหนะใหม่" : "ข้อมูลยานพาหนะ" }}
                    </h2>

                    <div v-if="mode === 'view'" class="flex items-center gap-2">
                        <span class="text-xs text-slate-500">อยู่ในแผนตรวจ {{ planCount }} แผน</span>
                        <button type="button" @click="mode = 'edit'"
                            class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-4 py-2 text-sm transition-colors">
                            แก้ไข
                        </button>
                    </div>

                    <div v-else class="flex gap-2">
                        <button type="button" :disabled="saving" @click="save"
                            class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                            บันทึก
                        </button>
                        <button type="button" @click="cancel"
                            class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">ยกเลิก</button>
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label class="block">
                        <span class="text-sm text-slate-600">เลข กฟผ.</span>
                        <input v-model="draft.asset_no" :readonly="readonly" @change="onAssetNoChange"
                            maxlength="30" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                            :class="{ '!bg-gray-100': readonly }" placeholder="เช่น 02-3066" />
                        <span v-if="!readonly" class="text-xs text-slate-500">
                            2 หลักหน้าใช้เดาแบบตรวจให้อัตโนมัติ
                        </span>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">ทะเบียนรถ</span>
                        <input v-model="draft.plate_no" :readonly="readonly" maxlength="20"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">จังหวัด</span>
                        <input v-model="draft.plate_province" :readonly="readonly" maxlength="50"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">ยี่ห้อ</span>
                        <input v-model="draft.brand" :readonly="readonly" maxlength="100"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block md:col-span-2">
                        <span class="text-sm text-slate-600">ลักษณะ/ประเภท</span>
                        <input v-model="draft.vehicle_type" :readonly="readonly" list="vehicleTypeList"
                            maxlength="150" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                            :class="{ '!bg-gray-100': readonly }" placeholder="พิมพ์เองหรือเลือกจากรายการแนะนำ" />
                        <datalist id="vehicleTypeList">
                            <option v-for="t in vehicleTypes" :key="t" :value="t" />
                        </datalist>
                    </label>

                    <!-- สีปัจจุบันของรถ ผู้ตรวจยืนยัน/แก้สีจริงตอนตรวจได้ แต่ค่านี้เปลี่ยนเฉพาะที่หน้านี้
                         หรือปุ่ม "อัปเดตสีในข้อมูลรถ" ในหน้าลงนาม (superadmin) -->
                    <label class="block">
                        <span class="text-sm text-slate-600">สี</span>
                        <input v-model="draft.color" :readonly="readonly" list="vehicleColorList" maxlength="50"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                            :class="{ '!bg-gray-100': readonly }" placeholder="พิมพ์เองหรือเลือกจากรายการแนะนำ" />
                        <datalist id="vehicleColorList">
                            <option v-for="c in vehicleColors" :key="c" :value="c" />
                        </datalist>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">หมายเลขเครื่องยนต์</span>
                        <input v-model="draft.engine_no" :readonly="readonly" maxlength="50"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">หมายเลขคัสซี</span>
                        <input v-model="draft.chassis_no" :readonly="readonly" maxlength="50"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">วันจดทะเบียน</span>
                        <input v-model="draft.first_use_date" :readonly="readonly" type="date"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                        <span v-if="!readonly" class="text-xs text-slate-500">ใช้คำนวณอายุรถตอนให้คะแนน</span>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">แบบตรวจ</span>
                        <select v-model.number="draft.form_id" :disabled="readonly"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">— เลือกแบบตรวจ —</option>
                            <option v-for="f in forms" :key="f.id" :value="f.id">{{ f.form_title }}</option>
                        </select>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">เชื้อเพลิง</span>
                        <input v-model="draft.fuel_type" :readonly="readonly" maxlength="30"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">สถานะ</span>
                        <select v-model.number="draft.status" :disabled="readonly"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option :value="1">ใช้งาน</option>
                            <option :value="3">ระงับการใช้งานชั่วคราว</option>
                            <option :value="2">จำหน่ายแล้ว</option>
                        </select>
                        <span v-if="!readonly" class="text-xs text-slate-500">
                            รถที่ระงับชั่วคราวหรือจำหน่ายแล้วจะไม่ถูกนำไปสร้างแผนตรวจ
                            · รถที่ระงับชั่วคราวเปลี่ยนกลับเป็นใช้งานได้
                        </span>
                    </label>
                </div>

                <!-- สังกัด -->
                <h3 class="font-medium text-navy mt-5 mb-2">สังกัด</h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label class="block">
                        <span class="text-sm text-slate-600">ฝ่าย</span>
                        <OrgSelect v-model="draft.orgid" :options="divisionOptions" empty-label="— เลือกฝ่าย —"
                            :disabled="readonly" class="mt-1" @change="onOrgChange" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">กอง (ไม่บังคับ)</span>
                        <select v-model.number="selectedSectionId" :disabled="readonly || !draft.orgid"
                            @change="onSectionChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option :value="null">— สังกัดระดับฝ่าย —</option>
                            <option v-for="s in sections" :key="s.unit_id" :value="s.unit_id">
                                {{ s.name }}
                            </option>
                        </select>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">แผนก (ไม่บังคับ)</span>
                        <select :value="draft.unit_id !== selectedSectionId ? draft.unit_id : ''"
                            :disabled="readonly || !selectedSectionId" @change="onDepartmentChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">— สังกัดระดับกอง —</option>
                            <option v-for="d in departments" :key="d.unit_id" :value="d.unit_id">
                                {{ d.name }}
                            </option>
                        </select>
                    </label>
                </div>

                <label class="block mt-3">
                    <span class="text-sm text-slate-600">หมายเหตุ</span>
                    <input v-model="draft.note" :readonly="readonly" maxlength="255"
                        class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                </label>
            </div>
        </div>
    </div>
</template>
