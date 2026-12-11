<!--หน้าจัดการข้อมูลยานพาหนะ (เฉพาะผู้ดูแลระบบ)-->
<!--รายการด้านบน เลือกคันไหนแล้วดูรายละเอียดด้านล่าง-->
<!--ทุกช่องอ่านอย่างเดียวก่อน ต้องกดปุ่มแก้ไขจึงจะพิมพ์ได้-->
<script>
import Swal from "@/utils/swal";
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

            page: 1, // แบ่งหน้า หน้าละ 20 คัน (ใช้ทั้งการ์ดบนมือถือและตาราง)
            pageSize: 20,

            selectedId: null,
            detail: null, // ข้อมูลรถที่โหลดล่าสุด พร้อมชื่อหน่วยงาน ใช้แสดงโหมดดูบนมือถือ
            detailOpen: false, // มือถือ: หน้าต่างลอยรายละเอียด/ฟอร์มเปิดอยู่ไหม (768px ขึ้นไปไม่ใช้ อยู่ใต้ตารางเสมอ)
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
        readonly() {
            return this.mode === "view";
        },

        // ---------- แบ่งหน้า ----------
        totalPages() {
            return Math.ceil(this.vehicles.length / this.pageSize) || 1;
        },
        pageStart() {
            return (this.page - 1) * this.pageSize;
        },
        pageEnd() {
            return Math.min(this.pageStart + this.pageSize, this.vehicles.length);
        },
        pagedVehicles() {
            return this.vehicles.slice(this.pageStart, this.pageEnd);
        },

        // โหมดดูบนมือถือ: "ป้าย : ค่า" บรรทัดละข้อมูล แทนช่องกรอกสีเทา
        viewRows() {
            const v = this.detail;
            if (!v) return [];

            const unit = v.unit;
            const section = unit ? (unit.unit_type === "กอง" ? unit : unit.parent) : null;
            const department = unit && unit.unit_type !== "กอง" ? unit : null;
            const nameOf = (o) => (o ? [o.abbr, o.name].filter(Boolean).join(" ") : "");

            return [
                ["ทะเบียนรถ", [v.plate_no, v.plate_province].filter(Boolean).join(" ")],
                ["เลข กฟผ.", v.asset_no],
                ["ยี่ห้อ", v.brand],
                ["ลักษณะ/ประเภท", v.vehicle_type],
                ["สี", v.color],
                ["หมายเลขเครื่องยนต์", v.engine_no],
                ["หมายเลขคัสซี", v.chassis_no],
                ["วันจดทะเบียน", this.thaiDate(v.first_use_date)],
                ["เชื้อเพลิง", v.fuel_type],
                ["แบบตรวจ", v.form?.form_title],
                ["สถานะ", this.statusLabel(v.status)],
                ["ฝ่าย", nameOf(v.organization) || v.orgid],
                ["กอง", nameOf(section)],
                ["แผนก", nameOf(department)],
                ["หมายเหตุ", v.note],
                ["อยู่ในแผนตรวจ", `${this.planCount} แผน`],
            ].map(([label, value]) => ({ label, value: value || "-" }));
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
                // รายการสั้นลงกว่าเดิม (เช่น แก้สถานะแล้วหลุดตัวกรอง) ไม่ให้ค้างในหน้าที่ไม่มีแล้ว
                if (this.page > this.totalPages) this.page = this.totalPages;
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดรายการยานพาหนะไม่สำเร็จ";
            } finally {
                this.loading = false;
            }
        },

        // ค้นหาหรือเปลี่ยนตัวกรอง = เริ่มดูจากหน้า 1
        applyFilter() {
            this.page = 1;
            return this.loadList();
        },

        // เปลี่ยนหน้าแล้วเลื่อนกลับไปหัวรายการ
        goToPage(page) {
            if (page < 1 || page > this.totalPages) return;
            this.page = page;
            this.$nextTick(() => this.$refs.listTop?.scrollIntoView({ behavior: "smooth", block: "start" }));
        },

        // คืน true เมื่อโหลดสำเร็จ หน้าต่างบนมือถือเปิดหลังโหลดเสร็จ จะได้ไม่เห็นข้อมูลของคันก่อนหน้า
        async select(vehicle) {
            this.selectedId = vehicle.vehicle_id;
            this.mode = "view";

            try {
                const res = await api.get(`/vehicles/manage/${vehicle.vehicle_id}`);
                this.planCount = res.data.plan_count;
                this.detail = res.data.vehicle;
                this.fillDraft(res.data.vehicle);
                this.error = "";
                this.detailOpen = true;
                return true;
            } catch (e) {
                // แจ้งเป็นหน้าต่าง เพราะบนมือถือกดจากการ์ดกลางรายการ ข้อความบนหัวหน้าจะมองไม่เห็น
                Swal.fire({
                    title: "โหลดข้อมูลไม่สำเร็จ",
                    text: e.response?.data?.message || "โหลดข้อมูลยานพาหนะไม่สำเร็จ",
                    icon: "error",
                    confirmButtonText: "ตกลง",
                });
                return false;
            }
        },

        // ปิดหน้าต่างบนมือถือ ปิดได้เฉพาะโหมดดู ตอนแก้ไขต้องกดบันทึกหรือยกเลิก กันข้อมูลที่พิมพ์ค้างหาย
        closeDetail() {
            if (this.readonly) this.detailOpen = false;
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

            this.loadSections(v.orgid);
            this.loadDepartments();
        },

        // ปุ่ม "ดู" ในตาราง เลื่อนลงไปที่รายละเอียด / คลิกที่แถวเฉย ๆ ไม่เลื่อน จะได้ไล่คลิกดูหลายรายการได้
        async openDetail(vehicle) {
            if (await this.select(vehicle)) this.scrollToDetail();
        },

        // กดจากปุ่มในแถว เข้าโหมดแก้ไขให้เลย ไม่ต้องคลิกแถวแล้วไปหาปุ่มอีกที
        async editRow(vehicle) {
            if (!(await this.select(vehicle))) return;
            this.mode = "edit";
            this.scrollToDetail();
        },

        // แผงรายละเอียด/ฟอร์มอยู่ใต้ตาราง ถ้าไม่เลื่อนลงไปจะเหมือนกดแล้วไม่มีอะไรเกิดขึ้น
        // มือถือเปิดเป็นหน้าต่างลอย ไม่ต้องเลื่อนจอ
        scrollToDetail() {
            if (window.innerWidth < 768) return;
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
            this.detailOpen = true;
            this.scrollToDetail();
        },

        cancel() {
            if (this.mode === "create") {
                this.mode = "view";
                this.draft = emptyVehicle();
                this.detailOpen = false;
                return;
            }
            // ใช้ selectedId ไม่ใช่ selectedVehicle เพราะรถอาจหลุดจากรายการที่กรองอยู่หลังบันทึก
            // ถ้าหาไม่เจอ ปุ่มยกเลิกจะกดไม่ติด
            if (this.selectedId) this.select({ vehicle_id: this.selectedId });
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
        // แผนกที่เลือกได้ตอนนี้: เลือกกองไว้ = แผนกใต้กองนั้น / ไม่เลือกกอง = แผนกที่ขึ้นตรงกับฝ่าย
        async loadDepartments() {
            const orgid = this.draft.orgid;
            const sectionId = this.selectedSectionId;
            this.departments = [];
            if (!orgid) return;

            let list = [];
            try {
                const params = sectionId
                    ? { type: "แผนก", parent_unit_id: sectionId }
                    : { type: "แผนก", orgid };
                const res = await api.get("/org/units", { params });
                list = sectionId ? res.data : res.data.filter((d) => d.parent_unit_id === null);
            } catch {
                list = [];
            }
            // เปลี่ยนฝ่ายหรือกองไปแล้วระหว่างรอ ผลนี้เป็นของเก่า ไม่ใช้
            if (this.draft.orgid === orgid && this.selectedSectionId === sectionId) this.departments = list;
        },
        async onOrgChange() {
            // เปลี่ยนฝ่าย = ล้างกองกับแผนก กันไม่ให้เกิดคู่ที่ขัดกัน
            this.selectedSectionId = null;
            this.draft.unit_id = null;
            await Promise.all([this.loadSections(this.draft.orgid), this.loadDepartments()]);
        },
        async onSectionChange() {
            // เปลี่ยนกอง = สังกัดระดับกองไปก่อน (ไม่เลือกกอง = ระดับฝ่าย) แล้วค่อยเลือกแผนก
            this.draft.unit_id = this.selectedSectionId;
            await this.loadDepartments();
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
                    await this.select({ vehicle_id: this.draft.vehicle_id });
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
        thaiDate(value) {
            if (!value) return "";
            return new Date(`${value}T00:00:00`).toLocaleDateString("th-TH", {
                day: "numeric", month: "short", year: "numeric",
            });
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
    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวหน้า 16px หัวกล่อง 14px ป้าย 12px / จอ PC คงขนาดเดิม
         text-left: App.vue ตั้งทั้งเว็บให้จัดกึ่งกลาง ป้ายช่องกรอกจึงต้องสั่งชิดซ้ายเอง -->
    <div class="vehicle-manage min-h-screen bg-mist text-left text-[13px] lg:text-base">
        <div class="container mx-auto p-4">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-2 my-3 lg:my-6">
                <h1 class="text-navy text-base lg:text-3xl font-bold">จัดการยานพาหนะ</h1>
                <!-- มือถือ: ปุ่มกลับเล็ก (1 ส่วน) ปุ่มเพิ่มซึ่งเป็นปุ่มหลักยาวกว่า (2 ส่วน) -->
                <div class="grid grid-cols-[1fr_2fr] md:flex gap-2">
                    <button type="button" @click="$router.push({ name: 'ManageHome' })" aria-label="กลับหน้าจัดการข้อมูล"
                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-xs md:text-[13px] lg:text-sm transition-colors">
                        &larr; <span class="md:hidden">กลับ</span><span class="hidden md:inline">กลับหน้าจัดการข้อมูล</span>
                    </button>
                    <button type="button" @click="startCreate"
                        class="bg-navy hover:bg-navy-deep text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                        + เพิ่มยานพาหนะ
                    </button>
                </div>
            </div>

            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>

            <!-- ตัวกรอง -->
            <div class="bg-white border border-line rounded-xl shadow-sm p-3 lg:p-4 mb-4">
                <!-- มือถือ: ค้นหา+ปุ่ม แถวเดียวกัน / ฝ่าย | สถานะ / แบบตรวจเต็มแถว (ชื่อยาว) -->
                <div class="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
                    <label class="block col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">ค้นหา</span>
                        <span class="mt-1 flex gap-2">
                        <input v-model="filters.search" @keyup.enter="applyFilter"
                            class="flex-1 min-w-0 bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                            placeholder="ทะเบียน เลข กฟผ. ยี่ห้อ ประเภทยานพาหนะ" />
                            <button type="button" @click="applyFilter"
                                class="md:hidden shrink-0 bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-4 transition-colors">
                                ค้นหา
                            </button>
                        </span>
                    </label>
                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">ฝ่าย</span>
                        <OrgSelect v-model="filters.orgid" :options="divisionOptions" empty-label="ทุกฝ่าย"
                            class="mt-1" @change="applyFilter" />
                    </label>
                    <label class="block order-last md:order-none col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">แบบตรวจ</span>
                        <select v-model="filters.form_id" @change="applyFilter"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทุกแบบ</option>
                            <option v-for="f in forms" :key="f.id" :value="f.id">{{ f.form_title }}</option>
                        </select>
                    </label>
                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">สถานะ</span>
                        <select v-model="filters.status" @change="applyFilter"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทั้งหมด</option>
                            <option value="1">ใช้งาน</option>
                            <option value="3">ระงับการใช้งานชั่วคราว</option>
                            <option value="2">จำหน่ายแล้ว</option>
                        </select>
                    </label>
                </div>
                <div class="hidden md:block text-center">
                    <button type="button" @click="applyFilter"
                        class="mt-3 bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                        ค้นหา
                    </button>
                </div>
            </div>

            <!-- รายการ -->
            <div ref="listTop" class="bg-white border border-line rounded-xl shadow-sm p-3 lg:p-4 mb-4 text-center">
                <p v-if="loading" class="text-slate-500">กำลังโหลดข้อมูล...</p>

                <template v-else>
                    <p class="text-xs lg:text-sm text-slate-600 mb-2">
                        พบ {{ vehicles.length }} คัน ·
                        กดปุ่ม "แก้ไข" <span class="hidden md:inline">ในแถว</span>เพื่อแก้ไขข้อมูล
                    </p>

                    <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดทีละคันแทนตาราง โครง 3 ชั้นแบบหน้าอื่น ── -->
                    <div class="md:hidden">
                        <p v-if="!vehicles.length" class="py-6 text-slate-500">ไม่พบข้อมูล</p>
                        <ul v-else class="space-y-3">
                            <li v-for="v in pagedVehicles" :key="'card-' + v.vehicle_id"
                                class="border rounded-xl bg-white text-left overflow-hidden"
                                :class="v.vehicle_id === selectedId ? 'border-gold' : 'border-line'">
                                <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                                    <p class="min-w-0 text-sm font-semibold text-navy leading-snug">
                                        {{ v.plate_no || "-" }}
                                        <span class="text-xs font-normal text-slate-500">{{ v.plate_province }}</span>
                                    </p>
                                    <span class="shrink-0 rounded-full px-2 py-0.5 text-xs whitespace-nowrap"
                                        :class="statusClass(v.status)">
                                        {{ statusLabel(v.status) }}
                                    </span>
                                </div>

                                <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                                    <span class="text-xs text-slate-500">เลข กฟผ. :</span>
                                    <span class="text-navy">{{ v.asset_no || "-" }}</span>
                                    <span class="text-xs text-slate-500">ยี่ห้อ :</span>
                                    <span class="text-navy">{{ v.brand || "-" }}</span>
                                    <span class="text-xs text-slate-500">ลักษณะ/ประเภท :</span>
                                    <span class="text-navy">{{ v.vehicle_type || "-" }}</span>
                                    <span class="text-xs text-slate-500">สี :</span>
                                    <span class="text-navy">{{ v.color || "-" }}</span>
                                    <span class="text-xs text-slate-500">หน่วยงานเจ้าของ :</span>
                                    <span class="text-navy">{{ orgLabel(v) }}</span>
                                </div>

                                <div class="border-t border-line px-3 py-2.5 grid grid-cols-2 gap-2">
                                    <button type="button" @click="select(v)"
                                        class="min-h-[36px] bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg transition-colors">
                                        ดู
                                    </button>
                                    <button type="button" @click="editRow(v)"
                                        class="min-h-[36px] bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg transition-colors">
                                        แก้ไข
                                    </button>
                                </div>
                            </li>
                        </ul>
                    </div>

                    <!-- แท็บเล็ตขึ้นไป (768px+) ใช้ตารางเหมือนเดิม -->
                    <div class="hidden md:block overflow-x-auto max-h-96 overflow-y-auto">
                        <table class="min-w-full text-sm">
                            <thead class="bg-blue-200 text-navy border-b-2 sticky top-0">
                                <tr>
                                    <th class="text-center py-2 px-2">เลข กฟผ.</th>
                                    <th class="text-center py-2 px-2">ทะเบียน</th>
                                    <th class="text-center py-2 px-2">ยี่ห้อ</th>
                                    <th class="text-center py-2 px-2">ลักษณะ/ประเภท</th>
                                    <th class="text-center py-2 px-2">สี</th>
                                    <th class="text-center py-2 px-2 whitespace-nowrap">หน่วยงานเจ้าของ</th>
                                    <th class="text-center py-2 px-2">สถานะ</th>
                                    <th class="text-center py-2 px-2">การดำเนินการ</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="v in pagedVehicles" :key="v.vehicle_id" @click="select(v)"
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
                                        <button type="button" @click.stop="openDetail(v)"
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

                    <!-- แบ่งหน้า หน้าละ 20 คัน (แบบเดียวกับหน้ารายงาน) -->
                    <div v-if="vehicles.length" class="mt-4 flex flex-col items-center gap-1.5">
                        <div v-if="totalPages > 1" class="flex items-center justify-center gap-2 lg:gap-3 text-navy">
                            <button type="button" :disabled="page === 1" @click="goToPage(page - 1)"
                                class="min-h-[36px] px-3 lg:px-4 bg-white border border-line rounded-lg font-medium hover:bg-mist disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors">
                                ‹ ก่อนหน้า
                            </button>
                            <span class="whitespace-nowrap">หน้า {{ page }} / {{ totalPages }}</span>
                            <button type="button" :disabled="page === totalPages" @click="goToPage(page + 1)"
                                class="min-h-[36px] px-3 lg:px-4 bg-white border border-line rounded-lg font-medium hover:bg-mist disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors">
                                ถัดไป ›
                            </button>
                        </div>
                        <p class="text-xs lg:text-sm text-slate-500">
                            แสดงลำดับที่ {{ pageStart + 1 }}–{{ pageEnd }} จากทั้งหมด {{ vehicles.length }} คัน
                        </p>
                    </div>
                </template>
            </div>

            <!-- รายละเอียด / ฟอร์ม -->
            <div v-if="!selectedId && mode !== 'create'"
                class="hidden md:block bg-white border border-line rounded-xl shadow-sm p-6 text-center text-slate-500">
                เลือกยานพาหนะจากตารางด้านบน เพื่อดูรายละเอียด แก้ไขข้อมูล หรือเปลี่ยนสถานะ
            </div>

            <!-- มือถือ (ต่ำกว่า 768px): หน้าต่างลอยกลางจอ เว้นขอบรอบด้าน หัวกับปุ่มอยู่กับที่ เนื้อหาเลื่อนข้างใน
                 ปิดแล้วอยู่ที่การ์ดเดิม ไม่ต้องเลื่อนหา / 768px ขึ้นไป: กล่องใต้ตารางเหมือนเดิม -->
            <div v-else ref="detailPanel" @click.self="closeDetail"
                class="md:static md:block md:p-0 md:bg-transparent"
                :class="detailOpen ? 'fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/50 p-4' : 'hidden'">
                <div class="w-full max-h-[85dvh] md:max-h-none flex flex-col md:block overflow-hidden md:overflow-visible bg-white border border-line rounded-xl shadow-xl md:shadow-sm md:p-4">
                <div class="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 md:p-0 md:mb-3 border-b md:border-b-0 border-line">
                    <h2 class="font-bold text-sm lg:text-lg text-navy">
                        {{ mode === "create" ? "เพิ่มยานพาหนะใหม่" : mode === "edit" ? "แก้ไขข้อมูลยานพาหนะ" : "ข้อมูลยานพาหนะ" }}
                    </h2>

                    <button v-if="readonly" type="button" @click="closeDetail"
                        class="md:hidden px-2.5 py-1 text-xs rounded-lg border border-line text-navy hover:bg-mist">
                        &#x2715; ปิด
                    </button>

                    <div v-if="mode === 'view'" class="hidden md:flex items-center gap-2">
                        <span class="text-xs text-slate-500">อยู่ในแผนตรวจ {{ planCount }} แผน</span>
                        <button type="button" @click="mode = 'edit'"
                            class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                            แก้ไข
                        </button>
                    </div>

                    <div v-else class="hidden md:flex gap-2">
                        <button type="button" :disabled="saving" @click="save"
                            class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                            บันทึก
                        </button>
                        <button type="button" @click="cancel"
                            class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                    </div>
                </div>

                <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain md:overflow-visible px-4 py-3 md:p-0">
                <!-- มือถือ โหมดดู: "ป้าย : ค่า" บรรทัดละข้อมูล -->
                <div v-if="readonly" class="md:hidden grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5">
                    <template v-for="r in viewRows" :key="r.label">
                        <span class="text-xs text-slate-500">{{ r.label }} :</span>
                        <span class="text-navy break-words min-w-0">{{ r.value }}</span>
                    </template>
                </div>

                <!-- ฟอร์ม: มือถือแสดงเฉพาะตอนแก้ไข/เพิ่ม 2 คอลัมน์ เรียงลำดับใหม่ด้วย order ให้ช่องสั้นอยู่คู่กัน
                     768px ขึ้นไป 3 คอลัมน์ ลำดับเดิม -->
                <div :class="{ 'hidden md:block': readonly }">
                <div class="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
                    <label class="block order-3 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">เลข กฟผ.</span>
                        <input v-model="draft.asset_no" :readonly="readonly" @change="onAssetNoChange"
                            maxlength="30" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                            :class="{ '!bg-gray-100': readonly }" placeholder="เช่น 02-3066" />
                        
                    </label>

                    <label class="block order-1 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">ทะเบียนรถ</span>
                        <input v-model="draft.plate_no" :readonly="readonly" maxlength="20"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-2 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">จังหวัด</span>
                        <input v-model="draft.plate_province" :readonly="readonly" maxlength="50"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-5 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">ยี่ห้อ</span>
                        <input v-model="draft.brand" :readonly="readonly" maxlength="100"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-9 md:order-none col-span-2 md:col-span-2">
                        <span class="text-xs lg:text-sm text-slate-600">ลักษณะ/ประเภท</span>
                        <input v-model="draft.vehicle_type" :readonly="readonly" list="vehicleTypeList"
                            maxlength="150" class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                            :class="{ '!bg-gray-100': readonly }" placeholder="พิมพ์เองหรือเลือกจากรายการแนะนำ" />
                        <datalist id="vehicleTypeList">
                            <option v-for="t in vehicleTypes" :key="t" :value="t" />
                        </datalist>
                    </label>

                    <!-- สีปัจจุบันของรถ ผู้ตรวจยืนยัน/แก้สีจริงตอนตรวจได้ แต่ค่านี้เปลี่ยนเฉพาะที่หน้านี้
                         หรือปุ่ม "อัปเดตสีในข้อมูลรถ" ในหน้าลงนาม (superadmin) -->
                    <label class="block order-4 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">สี</span>
                        <input v-model="draft.color" :readonly="readonly" list="vehicleColorList" maxlength="50"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
                            :class="{ '!bg-gray-100': readonly }" placeholder="พิมพ์เองหรือเลือกจากรายการแนะนำ" />
                        <datalist id="vehicleColorList">
                            <option v-for="c in vehicleColors" :key="c" :value="c" />
                        </datalist>
                    </label>

                    <label class="block order-11 md:order-none col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">หมายเลขเครื่องยนต์</span>
                        <input v-model="draft.engine_no" :readonly="readonly" maxlength="50"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-12 md:order-none col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">หมายเลขคัสซี</span>
                        <input v-model="draft.chassis_no" :readonly="readonly" maxlength="50"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-7 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">วันจดทะเบียน</span>
                        <input v-model="draft.first_use_date" :readonly="readonly" type="date"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                        <span v-if="!readonly" class="text-xs text-slate-500">ใช้คำนวณอายุรถตอนให้คะแนน</span>
                    </label>

                    <label class="block order-10 md:order-none col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">แบบตรวจ</span>
                        <select v-model.number="draft.form_id" :disabled="readonly"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">— เลือกแบบตรวจ —</option>
                            <option v-for="f in forms" :key="f.id" :value="f.id">{{ f.form_title }}</option>
                        </select>
                    </label>

                    <label class="block order-6 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">เชื้อเพลิง</span>
                        <input v-model="draft.fuel_type" :readonly="readonly" maxlength="30"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-8 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">สถานะ</span>
                        <select v-model.number="draft.status" :disabled="readonly"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option :value="1">ใช้งาน</option>
                            <option :value="3">ระงับการใช้งานชั่วคราว</option>
                            <option :value="2">จำหน่ายแล้ว</option>
                        </select>
                        <span v-if="!readonly" class="hidden md:inline text-xs text-slate-500">
                            รถที่ระงับชั่วคราวหรือจำหน่ายแล้วจะไม่ถูกนำไปสร้างแผนตรวจ
                            · รถที่ระงับชั่วคราวเปลี่ยนกลับเป็นใช้งานได้
                        </span>
                    </label>
                    <!-- มือถือ: คำอธิบายสถานะยาว แยกเป็นแถวเต็ม ไม่ให้ช่องครึ่งแถวสูงเกินไป -->
                    <p v-if="!readonly" class="md:hidden order-8 col-span-2 -mt-1 text-xs text-slate-500">
                        รถที่ระงับชั่วคราวหรือจำหน่ายแล้วจะไม่ถูกนำไปสร้างแผนตรวจ
                        · รถที่ระงับชั่วคราวเปลี่ยนกลับเป็นใช้งานได้
                    </p>
                </div>

                <!-- สังกัด -->
                <h3 class="font-medium text-navy mt-4 md:mt-5 mb-2">สังกัด</h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-3">
                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">ฝ่าย</span>
                        <OrgSelect v-model="draft.orgid" :options="divisionOptions" empty-label="— เลือกฝ่าย —"
                            :disabled="readonly" class="mt-1" @change="onOrgChange" />
                    </label>

                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">กอง (ไม่บังคับ)</span>
                        <select v-model.number="selectedSectionId" :disabled="readonly || !draft.orgid"
                            @change="onSectionChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option :value="null">— สังกัดระดับกอง —</option>
                            <option v-for="s in sections" :key="s.unit_id" :value="s.unit_id">
                                {{ s.abbr || s.name }}{{ s.costctr ? ` (${s.costctr})` : "" }}
                            </option>
                        </select>
                    </label>

                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">แผนก (ไม่บังคับ)</span>
                        <select :value="draft.unit_id !== selectedSectionId ? draft.unit_id : ''"
                            :disabled="readonly || !draft.orgid || (!selectedSectionId && !departments.length)" @change="onDepartmentChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">
                                {{ selectedSectionId ? "— สังกัดระดับกอง —" : departments.length ? "— ไม่เลือกแผนก —" : "— ไม่มีแผนกขึ้นตรง —" }}
                            </option>
                            <option v-for="d in departments" :key="d.unit_id" :value="d.unit_id">
                                {{ d.abbr || d.name }}{{ d.costctr ? ` (${d.costctr})` : "" }}
                            </option>
                        </select>
                    </label>

                    <p v-if="!readonly && !selectedSectionId && departments.length"
                        class="col-span-full -mt-1 text-xs text-slate-500">
                        ฝ่ายนี้มีแผนกที่ขึ้นตรงกับฝ่าย {{ departments.length }} แผนก เลือกได้โดยไม่ต้องเลือกกอง
                    </p>
                </div>

                <label class="block mt-3">
                    <span class="text-xs lg:text-sm text-slate-600">หมายเหตุ</span>
                    <input v-model="draft.note" :readonly="readonly" maxlength="255"
                        class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                </label>
                </div>
                </div>

                <!-- มือถือ: ปุ่มอยู่ล่างหน้าต่างตลอด -->
                <div class="md:hidden shrink-0 border-t border-line px-4 py-3">
                    <button v-if="readonly" type="button" @click="mode = 'edit'"
                        class="w-full bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                        แก้ไข
                    </button>
                    <div v-else class="grid grid-cols-2 gap-2">
                        <button type="button" :disabled="saving" @click="save"
                            class="bg-navy hover:bg-navy-deep disabled:opacity-50 text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                            บันทึก
                        </button>
                        <button type="button" @click="cancel"
                            class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">ยกเลิก</button>
                    </div>
                </div>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
/* ช่องวันที่บน iPhone: Safari มีความกว้างขั้นต่ำของตัวเองและจัดข้อความกึ่งกลาง ช่องครึ่งแถวจะยื่นทะลุ
   (วิธีเดียวกับหน้าให้คะแนน) ใช้เฉพาะจอเล็ก จอ PC คงหน้าตาเดิม */
@media (max-width: 1023px) {
    .vehicle-manage input[type="date"] {
        -webkit-appearance: none;
        appearance: none;
        display: block;
        min-width: 0;
        max-width: 100%;
        min-height: 2.25rem;
    }

    .vehicle-manage input[type="date"]::-webkit-date-and-time-value {
        text-align: left;
    }
}
</style>
