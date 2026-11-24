<!--หน้าจัดการข้อมูลผู้ใช้งาน (เฉพาะผู้ดูแลระบบ)-->
<!--ตารางด้านบนมีปุ่ม ดู/แก้ไข ทุกแถว รายละเอียดอยู่ด้านล่าง-->
<!--ทุกช่องอ่านอย่างเดียวก่อน ต้องกดปุ่มแก้ไขจึงจะพิมพ์ได้-->
<script>
import Swal, { SWAL_DANGER, escapeHtml } from "@/utils/swal";
import api from "@/services/api";
import OrgSelect from "@/components/OrgSelect.vue";

const emptyUser = () => ({
    user_id: null,
    usercode: "",
    name: "",
    position: "",
    tel: "",
    email: "",
    orgid: "",
    unit_id: null,
    role: "admin",
    is_active: 1,
});

export default {
    name: "UserManage",
    components: { OrgSelect },
    data() {
        return {
            users: [],
            divisions: [],
            years: [],
            currentYear: null,

            filters: { search: "", orgid: "", role: "", is_active: "", year: "" },

            page: 1, // แบ่งหน้า หน้าละ 20 คน (ใช้ทั้งการ์ดบนมือถือและตาราง)
            pageSize: 20,

            selectedId: null,
            detail: null, // ข้อมูลผู้ใช้ที่โหลดล่าสุด พร้อมชื่อหน่วยงาน ใช้แสดงโหมดดูบนมือถือ
            detailOpen: false, // มือถือ: หน้าต่างลอยรายละเอียด/ฟอร์มเปิดอยู่ไหม (768px ขึ้นไปไม่ใช้ อยู่ใต้ตารางเสมอ)
            draft: emptyUser(),
            mode: "view", // view | edit | create

            sections: [],
            departments: [],
            selectedSectionId: null,

            accessYears: [],
            signCount: 0,
            locked: false,
            newYear: "",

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
        currentUser() {
            return this.$store.state.user;
        },
        readonly() {
            return this.mode === "view";
        },
        isSelf() {
            return !!this.currentUser && this.draft.user_id === this.currentUser.user_id;
        },
        // ผู้ดูแลระบบใช้งานได้ทุกปีอยู่แล้ว ไม่ต้องให้สิทธิ์รายปี
        needsAccessYears() {
            return this.draft.role !== "superadmin";
        },

        // ---------- แบ่งหน้า ----------
        totalPages() {
            return Math.ceil(this.users.length / this.pageSize) || 1;
        },
        pageStart() {
            return (this.page - 1) * this.pageSize;
        },
        pageEnd() {
            return Math.min(this.pageStart + this.pageSize, this.users.length);
        },
        pagedUsers() {
            return this.users.slice(this.pageStart, this.pageEnd);
        },

        // โหมดดูบนมือถือ: "ป้าย : ค่า" บรรทัดละข้อมูล แทนช่องกรอกสีเทา
        viewRows() {
            const u = this.detail;
            if (!u) return [];

            const unit = u.unit;
            const section = unit ? (unit.unit_type === "กอง" ? unit : unit.parent) : null;
            const department = unit && unit.unit_type !== "กอง" ? unit : null;
            const nameOf = (o) => (o ? [o.abbr, o.name].filter(Boolean).join(" ") : "");

            return [
                ["รหัสพนักงาน", u.usercode],
                ["ชื่อ-สกุล", u.name],
                ["ตำแหน่ง", u.position],
                ["อีเมล", u.email],
                ["เบอร์มือถือ", u.tel],
                ["สิทธิ์", this.roleLabel(u.role)],
                ["สถานะบัญชี", u.is_active ? "ใช้งาน" : "ปิดใช้งาน"],
                ["หน่วยงาน", nameOf(u.organization) || u.orgid],
                ["กอง", nameOf(section)],
                ["แผนก", nameOf(department)],
                ["เคยลงนาม", `${this.signCount} ครั้ง`],
            ].map(([label, value]) => ({ label, value: value || "-" }));
        },
    },
    created() {
        this.init();
    },
    methods: {
        async init() {
            try {
                const res = await api.get("/users/manage/options");
                this.divisions = res.data.divisions;
                this.years = res.data.years;
                this.currentYear = res.data.current_year;
                this.newYear = res.data.current_year;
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
                const res = await api.get("/users/manage", { params: this.activeFilters() });
                this.users = res.data.users;
                // รายการสั้นลงกว่าเดิม (เช่น ปิดบัญชีแล้วหลุดตัวกรอง) ไม่ให้ค้างในหน้าที่ไม่มีแล้ว
                if (this.page > this.totalPages) this.page = this.totalPages;
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดรายชื่อผู้ใช้งานไม่สำเร็จ";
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

        // คืน true เมื่อโหลดสำเร็จ หน้าต่างบนมือถือเปิดหลังโหลดเสร็จ จะได้ไม่เห็นข้อมูลของคนก่อนหน้า
        async select(user) {
            this.selectedId = user.user_id;
            this.mode = "view";

            try {
                const res = await api.get(`/users/manage/${user.user_id}`);
                this.accessYears = res.data.years;
                this.signCount = res.data.sign_count;
                this.locked = res.data.locked;
                this.detail = res.data.user;
                this.fillDraft(res.data.user);
                this.error = "";
                this.detailOpen = true;
                return true;
            } catch (e) {
                // แจ้งเป็นหน้าต่าง เพราะบนมือถือกดจากการ์ดกลางรายการ ข้อความบนหัวหน้าจะมองไม่เห็น
                this.showError("โหลดข้อมูลไม่สำเร็จ", e.response?.data?.message || "โหลดข้อมูลผู้ใช้งานไม่สำเร็จ");
                return false;
            }
        },

        // หลังออกรหัส/ปลดล็อก/ให้หรือถอนสิทธิ์รายปี โหลดใหม่เฉพาะส่วนบัญชีและสิทธิ์
        // ไม่เรียก select() เพราะจะเด้งออกจากโหมดแก้ไข และทับข้อมูลที่พิมพ์ค้างไว้
        async refreshAccess() {
            try {
                const res = await api.get(`/users/manage/${this.draft.user_id}`);
                this.accessYears = res.data.years;
                this.signCount = res.data.sign_count;
                this.locked = res.data.locked;
            } catch {
                await this.showError("โหลดข้อมูลไม่สำเร็จ", "บันทึกแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณาเปิดใหม่อีกครั้ง");
            }
        },

        showError(title, text) {
            return Swal.fire({ title, text, icon: "error", confirmButtonText: "ตกลง" });
        },

        // ปิดหน้าต่างบนมือถือ ปิดได้เฉพาะโหมดดู ตอนแก้ไขต้องกดบันทึกหรือยกเลิก กันข้อมูลที่พิมพ์ค้างหาย
        closeDetail() {
            if (this.readonly) this.detailOpen = false;
        },

        async editRow(user) {
            if (!(await this.select(user))) return;
            this.mode = "edit";
            // มือถือเปิดเป็นหน้าต่างลอย ไม่ต้องเลื่อนจอ
            if (window.innerWidth < 768) return;
            this.$nextTick(() => {
                this.$refs.detailPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
        },

        fillDraft(u) {
            this.draft = {
                user_id: u.user_id,
                usercode: u.usercode || "",
                name: u.name || "",
                position: u.position || "",
                tel: u.tel || "",
                email: u.email || "",
                orgid: u.orgid || "",
                unit_id: u.unit_id || null,
                role: u.role,
                is_active: u.is_active,
            };

            const unit = u.unit;
            this.selectedSectionId = unit
                ? unit.unit_type === "กอง"
                    ? unit.unit_id
                    : unit.parent_unit_id
                : null;

            this.loadSections(u.orgid);
            this.loadDepartments();
        },

        startCreate() {
            this.selectedId = null;
            this.accessYears = [];
            this.signCount = 0;
            this.locked = false;
            this.draft = emptyUser();
            this.sections = [];
            this.departments = [];
            this.selectedSectionId = null;
            this.mode = "create";
            this.detailOpen = true;
        },

        cancel() {
            if (this.mode === "create") {
                this.mode = "view";
                this.draft = emptyUser();
                this.detailOpen = false;
                return;
            }
            // ใช้ selectedId ไม่หาจากรายการ เพราะคนนี้อาจหลุดจากรายการที่กรองอยู่หลังบันทึก
            // ถ้าหาไม่เจอ ปุ่มยกเลิกจะกดไม่ติด
            if (this.selectedId) this.select({ user_id: this.selectedId });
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
            this.draft.unit_id = value ? Number(value) : this.selectedSectionId;
        },

        // ---------- บันทึก ----------
        async save() {
            this.saving = true;
            try {
                if (this.mode === "create") {
                    const res = await api.post("/users/manage", this.draft);
                    await this.showTempPassword(res.data.temp_password, res.data.user.usercode);
                    await this.loadList();
                    await this.select(res.data.user);
                } else {
                    await api.put(`/users/manage/${this.draft.user_id}`, this.draft);
                    await this.loadList();
                    await this.select({ user_id: this.draft.user_id });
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

        async showTempPassword(password, usercode) {
            await Swal.fire({
                title: "รหัสผ่านชั่วคราว",
                html:
                    `<p>รหัสพนักงาน <b>${escapeHtml(usercode)}</b></p>` +
                    `<p style="font-size:1.5rem;font-weight:bold;letter-spacing:2px;margin:12px 0">${escapeHtml(password)}</p>` +
                    "<p class='swal-note'>คัดลอกไปแจ้งเจ้าตัว · ระบบจะบังคับเปลี่ยนรหัสตอนล็อกอินครั้งแรก<br>" +
                    "ปิดหน้าต่างนี้แล้วจะดูรหัสนี้ไม่ได้อีก</p>",
                icon: "success",
                confirmButtonText: "คัดลอกแล้ว",
            });
        },

        async resetPassword() {
            const confirm = await Swal.fire({
                title: "ออกรหัสผ่านชั่วคราวใหม่?",
                text: `${this.draft.usercode} ${this.draft.name} จะใช้รหัสเดิมไม่ได้อีก`,
                icon: "warning",
                showCancelButton: true,
                confirmButtonText: "ออกรหัสใหม่",
                cancelButtonText: "ยกเลิก",
            });
            if (!confirm.isConfirmed) return;

            try {
                const res = await api.post(`/users/manage/${this.draft.user_id}/reset-password`);
                await this.showTempPassword(res.data.temp_password, this.draft.usercode);
                await this.refreshAccess();
            } catch (e) {
                await Swal.fire({
                    title: "รีเซ็ตรหัสผ่านไม่สำเร็จ",
                    text: e.response?.data?.message || "เกิดข้อผิดพลาด",
                    icon: "error",
                    confirmButtonText: "ตกลง",
                });
            }
        },

        async unlock() {
            try {
                await api.post(`/users/manage/${this.draft.user_id}/unlock`);
                await this.refreshAccess();
            } catch (e) {
                await this.showError("ปลดล็อกบัญชีไม่สำเร็จ", e.response?.data?.message || "เกิดข้อผิดพลาด");
            }
        },

        // ---------- สิทธิ์รายปี ----------
        async addYear() {
            try {
                await api.post(`/users/manage/${this.draft.user_id}/years`, { year: this.newYear });
                await this.refreshAccess();
            } catch (e) {
                await Swal.fire({
                    title: "ให้สิทธิ์ไม่สำเร็จ",
                    text: e.response?.data?.message || "เกิดข้อผิดพลาด",
                    icon: "error",
                    confirmButtonText: "ตกลง",
                });
            }
        },
        async removeYear(year) {
            const confirm = await Swal.fire({
                titleText: `ถอนสิทธิ์ใช้งานปี ${year}?`,
                text: `${this.draft.usercode} จะล็อกอินในปีนั้นไม่ได้`,
                icon: "warning",
                showCancelButton: true,
                customClass: SWAL_DANGER,
                confirmButtonText: "ถอนสิทธิ์",
                cancelButtonText: "ยกเลิก",
            });
            if (!confirm.isConfirmed) return;

            try {
                await api.delete(`/users/manage/${this.draft.user_id}/years/${year}`);
                await this.refreshAccess();
            } catch (e) {
                await Swal.fire({
                    title: "ถอนสิทธิ์ไม่สำเร็จ",
                    text: e.response?.data?.message || "เกิดข้อผิดพลาด",
                    icon: "error",
                    confirmButtonText: "ตกลง",
                });
            }
        },

        roleLabel(role) {
            return role === "superadmin" ? "ผู้ดูแลระบบ" : "ผู้ใช้งาน";
        },
        orgLabel(u) {
            const parts = [u.organization ? u.organization.abbr : u.orgid];
            if (u.unit) {
                if (u.unit.parent) parts.push(u.unit.parent.abbr || u.unit.parent.name);
                parts.push(u.unit.abbr);
            }
            return parts.join(" · ");
        },
    },
};
</script>

<template>
    <!-- โครงเดียวกับหน้าจัดการยานพาหนะ (VehicleManage)
         มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวหน้า 16px หัวกล่อง 14px ป้าย 12px / จอ PC คงขนาดเดิม
         text-left: App.vue ตั้งทั้งเว็บให้จัดกึ่งกลาง ป้ายช่องกรอกจึงต้องสั่งชิดซ้ายเอง -->
    <div class="min-h-screen bg-mist text-left text-[13px] lg:text-base">
        <div class="container mx-auto p-4">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-2 my-3 lg:my-6">
                <h1 class="text-navy text-base lg:text-3xl font-bold">จัดการผู้ใช้งาน</h1>
                <!-- มือถือ: ปุ่มกลับเล็ก (1 ส่วน) ปุ่มเพิ่มซึ่งเป็นปุ่มหลักยาวกว่า (2 ส่วน) -->
                <div class="grid grid-cols-[1fr_2fr] md:flex gap-2">
                    <button type="button" @click="$router.push({ name: 'ManageHome' })" aria-label="กลับหน้าจัดการข้อมูล"
                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-xs md:text-[13px] lg:text-sm transition-colors">
                        <span class="md:hidden">&larr; กลับ</span><span class="hidden md:inline">กลับหน้าจัดการข้อมูล</span>
                    </button>
                    <button type="button" @click="startCreate"
                        class="bg-navy hover:bg-navy-deep text-white font-medium rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                        เพิ่มผู้ใช้งาน
                    </button>
                </div>
            </div>

            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>

            <!-- ตัวกรอง -->
            <div class="bg-white border border-line rounded-xl shadow-sm p-3 lg:p-4 mb-4">
                <!-- มือถือ: ค้นหา+ปุ่ม แถวเดียวกัน / หน่วยงาน | สิทธิ์ / สถานะบัญชี | ปี -->
                <div class="grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-3">
                    <label class="block col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">ค้นหา</span>
                        <span class="mt-1 flex gap-2">
                            <input v-model="filters.search" @keyup.enter="applyFilter"
                                class="flex-1 min-w-0 bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" placeholder="รหัสพนักงาน ชื่อ อีเมล" />
                            <button type="button" @click="applyFilter"
                                class="md:hidden shrink-0 bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-4 transition-colors">
                                ค้นหา
                            </button>
                        </span>
                    </label>
                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">หน่วยงาน</span>
                        <OrgSelect v-model="filters.orgid" :options="divisionOptions" empty-label="ทุกหน่วยงาน"
                            class="mt-1" @change="applyFilter" />
                    </label>
                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">สิทธิ์</span>
                        <select v-model="filters.role" @change="applyFilter"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทั้งหมด</option>
                            <option value="superadmin">ผู้ดูแลระบบ</option>
                            <option value="admin">ผู้ใช้งาน</option>
                        </select>
                    </label>
                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">สถานะบัญชี</span>
                        <select v-model="filters.is_active" @change="applyFilter"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทั้งหมด</option>
                            <option value="1">ใช้งาน</option>
                            <option value="0">ปิดใช้งาน</option>
                        </select>
                    </label>
                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">มีสิทธิ์ใช้งานปี</span>
                        <select v-model="filters.year" @change="applyFilter"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทุกปี</option>
                            <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
                        </select>
                    </label>
                </div>
            </div>

            <!-- รายการ -->
            <div ref="listTop" class="bg-white border border-line rounded-xl shadow-sm p-3 lg:p-4 mb-4 text-center">
                <p v-if="loading" class="text-slate-500">กำลังโหลดข้อมูล...</p>

                <template v-else>
                    <p class="text-xs lg:text-sm text-slate-600 mb-2">
                        พบ {{ users.length }} คน ·
                        กดปุ่ม "แก้ไข" <span class="hidden md:inline">ในแถว</span>เพื่อแก้ข้อมูล สิทธิ์ หรือสถานะบัญชี
                    </p>

                    <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดทีละคนแทนตาราง โครง 3 ชั้นแบบหน้าอื่น ── -->
                    <div class="md:hidden">
                        <p v-if="!users.length" class="py-6 text-slate-500">ไม่พบข้อมูล</p>
                        <ul v-else class="space-y-3">
                            <li v-for="u in pagedUsers" :key="'card-' + u.user_id"
                                class="border rounded-xl bg-white text-left overflow-hidden"
                                :class="u.user_id === selectedId ? 'border-gold' : 'border-line'">
                                <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                                    <p class="min-w-0 text-sm font-semibold text-navy leading-snug">{{ u.name || "-" }}</p>
                                    <span class="shrink-0 rounded-full px-2 py-0.5 text-xs whitespace-nowrap"
                                        :class="u.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'">
                                        {{ u.is_active ? "ใช้งาน" : "ปิดใช้งาน" }}
                                    </span>
                                </div>

                                <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                                    <span class="text-xs text-slate-500">รหัสพนักงาน :</span>
                                    <span class="text-navy">{{ u.usercode }}</span>
                                    <span class="text-xs text-slate-500">หน่วยงาน :</span>
                                    <span class="text-navy">{{ orgLabel(u) }}</span>
                                    <span class="text-xs text-slate-500">สิทธิ์ :</span>
                                    <span class="text-navy">{{ roleLabel(u.role) }}</span>
                                </div>

                                <div class="border-t border-line px-3 py-2.5 grid grid-cols-2 gap-2">
                                    <button type="button" @click="select(u)"
                                        class="min-h-[36px] bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg transition-colors">
                                        ดู
                                    </button>
                                    <button type="button" @click="editRow(u)"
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
                                    <th class="text-center py-2 px-2">รหัสพนักงาน</th>
                                    <th class="text-center py-2 px-2">ชื่อ-สกุล</th>
                                    <th class="text-center py-2 px-2">หน่วยงาน</th>
                                    <th class="text-center py-2 px-2">สิทธิ์</th>
                                    <th class="text-center py-2 px-2">สถานะ</th>
                                    <th class="text-center py-2 px-2">การดำเนินการ</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="u in pagedUsers" :key="u.user_id" @click="select(u)"
                                    class="border-t border-line cursor-pointer hover:bg-mist transition-colors"
                                    :class="{ 'bg-gold/25': u.user_id === selectedId }">
                                    <td class="py-2 px-2">{{ u.usercode }}</td>
                                    <td class="py-2 px-2">{{ u.name }}</td>
                                    <td class="py-2 px-2">{{ orgLabel(u) }}</td>
                                    <td class="text-center py-2 px-2">
                                        {{ roleLabel(u.role) }}
                                    </td>
                                    <td class="text-center py-2 px-2">
                                        <span class="text-xs px-2 py-1 rounded"
                                            :class="u.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-600'">
                                            {{ u.is_active ? "ใช้งาน" : "ปิดใช้งาน" }}
                                        </span>
                                    </td>
                                    <td class="text-center py-2 px-2 whitespace-nowrap">
                                        <button type="button" @click.stop="select(u)"
                                            class="bg-white border border-line text-navy hover:bg-mist rounded-lg px-3 py-1 text-xs mr-1 transition-colors">
                                            ดู
                                        </button>
                                        <button type="button" @click.stop="editRow(u)"
                                            class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-3 py-1 text-xs transition-colors">
                                            แก้ไข
                                        </button>
                                    </td>
                                </tr>
                                <tr v-if="!users.length">
                                    <td colspan="6" class="text-center py-4 text-slate-500">ไม่พบข้อมูล</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <!-- แบ่งหน้า หน้าละ 20 คน (แบบเดียวกับหน้าจัดการยานพาหนะ) -->
                    <div v-if="users.length" class="mt-4 flex flex-col items-center gap-1.5">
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
                            แสดงลำดับที่ {{ pageStart + 1 }}–{{ pageEnd }} จากทั้งหมด {{ users.length }} คน
                        </p>
                    </div>
                </template>
            </div>

            <div v-if="!selectedId && mode !== 'create'"
                class="hidden md:block bg-white border border-line rounded-xl shadow-sm p-6 text-center text-slate-500">
                เลือกผู้ใช้งานจากตารางด้านบน เพื่อดูรายละเอียด แก้ไขข้อมูล หรือจัดการสิทธิ์
            </div>

            <!-- มือถือ (ต่ำกว่า 768px): หน้าต่างลอยกลางจอ เว้นขอบรอบด้าน หัวกับปุ่มอยู่กับที่ เนื้อหาเลื่อนข้างใน
                 ปิดแล้วอยู่ที่การ์ดเดิม ไม่ต้องเลื่อนหา / 768px ขึ้นไป: กล่องใต้ตารางเหมือนเดิม -->
            <div v-else ref="detailPanel" @click.self="closeDetail"
                class="md:static md:block md:p-0 md:bg-transparent"
                :class="detailOpen ? 'fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/50 p-4' : 'hidden'">
                <div class="w-full max-h-[85dvh] md:max-h-none flex flex-col md:block overflow-hidden md:overflow-visible bg-white border border-line rounded-xl shadow-xl md:shadow-sm md:p-4">
                <div class="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 md:p-0 md:mb-3 border-b md:border-b-0 border-line">
                    <h2 class="font-bold text-sm lg:text-lg text-navy">
                        {{ mode === "create" ? "เพิ่มผู้ใช้งานใหม่" : mode === "edit" ? "แก้ไขข้อมูลผู้ใช้งาน" : "ข้อมูลผู้ใช้งาน" }}
                    </h2>

                    <button v-if="readonly" type="button" @click="closeDetail"
                        class="md:hidden px-2.5 py-1 text-xs rounded-lg border border-line text-navy hover:bg-mist">
                        ปิด
                    </button>

                    <div v-if="mode === 'view'" class="hidden md:flex items-center gap-2">
                        <span v-if="locked" class="text-xs bg-red-100 text-red-800 rounded px-2 py-1">
                            บัญชีถูกล็อกจากการใส่รหัสผิด
                        </span>
                        <span class="text-xs text-slate-500">เคยลงนาม {{ signCount }} ครั้ง</span>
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
                <p v-if="locked" class="md:hidden mb-3 text-xs bg-red-100 text-red-800 rounded px-2 py-1.5">
                    บัญชีถูกล็อกจากการใส่รหัสผิด
                </p>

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
                    <label class="block order-1 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">รหัสพนักงาน</span>
                        <input v-model="draft.usercode" :readonly="readonly" maxlength="20"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                        <span v-if="!readonly" class="text-xs text-slate-500">ใช้เป็นชื่อผู้ใช้ตอนล็อกอิน</span>
                    </label>

                    <label class="block order-3 md:order-none col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">ชื่อ-สกุล</span>
                        <input v-model="draft.name" :readonly="readonly" maxlength="255"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-4 md:order-none col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">ตำแหน่ง</span>
                        <input v-model="draft.position" :readonly="readonly" maxlength="255"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-5 md:order-none col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">อีเมล</span>
                        <input v-model="draft.email" :readonly="readonly" maxlength="255"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                        <span v-if="!readonly" class="text-xs text-slate-500">ใช้ส่ง OTP ตั้งรหัสผ่าน (ข้อ 6)</span>
                    </label>

                    <label class="block order-2 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">เบอร์มือถือ</span>
                        <input v-model="draft.tel" :readonly="readonly" maxlength="20"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block order-6 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">สิทธิ์</span>
                        <select v-model="draft.role" :disabled="readonly"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="admin">ผู้ใช้งาน (admin)</option>
                            <option value="superadmin">ผู้ดูแลระบบ (superadmin)</option>
                        </select>
                    </label>

                    <label class="block order-7 md:order-none">
                        <span class="text-xs lg:text-sm text-slate-600">สถานะบัญชี</span>
                        <select v-model.number="draft.is_active" :disabled="readonly"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option :value="1">ใช้งาน</option>
                            <option :value="0">ปิดใช้งาน</option>
                        </select>
                        <span v-if="!readonly && isSelf" class="text-xs text-orange-600">
                            ปิดบัญชีหรือลดสิทธิ์ของตัวเองไม่ได้
                        </span>
                    </label>
                </div>

                <!-- สังกัด -->
                <h3 class="font-medium text-navy mt-4 md:mt-5 mb-2">สังกัด</h3>
                <div class="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
                    <label class="block col-span-2 md:col-span-1">
                        <span class="text-xs lg:text-sm text-slate-600">หน่วยงาน</span>
                        <OrgSelect v-model="draft.orgid" :options="divisionOptions" empty-label="— เลือกหน่วยงาน —"
                            :disabled="readonly" class="mt-1" @change="onOrgChange" />
                    </label>

                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">กอง (ไม่บังคับ)</span>
                        <select v-model.number="selectedSectionId" :disabled="readonly || !draft.orgid"
                            @change="onSectionChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option :value="null">— สังกัดกอง —</option>
                            <option v-for="s in sections" :key="s.unit_id" :value="s.unit_id">{{ s.abbr }}</option>
                        </select>
                    </label>

                    <label class="block">
                        <span class="text-xs lg:text-sm text-slate-600">แผนก (ไม่บังคับ)</span>
                        <select :value="draft.unit_id !== selectedSectionId ? draft.unit_id : ''"
                            :disabled="readonly || !draft.orgid || (!selectedSectionId && !departments.length)" @change="onDepartmentChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">
                                {{ selectedSectionId ? "— สังกัดแผนก —" : departments.length ? "— ไม่เลือกแผนก —" : "— ไม่มีแผนกขึ้นตรง —" }}
                            </option>
                            <option v-for="d in departments" :key="d.unit_id" :value="d.unit_id">{{ d.abbr }}</option>
                        </select>
                    </label>

                    <p v-if="!readonly && !selectedSectionId && departments.length"
                        class="col-span-full -mt-1 text-xs text-slate-500">
                        ฝ่ายนี้มีแผนกที่ขึ้นตรงกับฝ่าย {{ departments.length }} แผนก เลือกได้โดยไม่ต้องเลือกกอง
                    </p>
                </div>

                </div>

                <!-- บัญชีและสิทธิ์รายปี -->
                <template v-if="mode !== 'create'">
                    <h3 class="font-medium text-navy mt-4 md:mt-5 pt-3 md:pt-0 border-t md:border-t-0 border-line mb-2">บัญชีผู้ใช้</h3>
                    <div class="flex flex-col md:flex-row md:flex-wrap gap-2">
                        <button type="button" @click="resetPassword"
                            class="bg-white border-2 border-orange-500 text-orange-700 hover:bg-orange-50 font-semibold rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                            ออกรหัสผ่านชั่วคราวใหม่
                        </button>
                        <button v-if="locked" type="button" @click="unlock"
                            class="bg-red-600 hover:bg-red-700 text-white rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                            ปลดล็อกบัญชี
                        </button>
                    </div>

                    <h3 class="font-medium text-navy mt-4 md:mt-5 pt-3 md:pt-0 border-t md:border-t-0 border-line mb-2">
                        สิทธิ์ใช้งานรายปี
                        <span class="text-xs lg:text-sm font-normal text-slate-500">· ปีปัจจุบันคือ {{ currentYear }}</span>
                    </h3>

                    <p v-if="!needsAccessYears" class="text-xs lg:text-sm text-slate-600">
                        ผู้ดูแลระบบใช้งานได้ทุกปี ไม่ต้องให้สิทธิ์รายปี
                    </p>

                    <template v-else>
                        <div v-if="accessYears.length" class="flex flex-wrap gap-2 mb-3">
                            <span v-for="y in accessYears" :key="y"
                                class="inline-flex items-center gap-2 rounded px-3 py-1 lg:text-sm"
                                :class="y === currentYear ? 'bg-green-100 text-green-800' : 'bg-mist text-navy'">
                                {{ y }}
                                <button type="button" @click="removeYear(y)" :aria-label="'ถอนสิทธิ์ปี ' + y"
                                    class="px-1.5 -mr-1.5 md:px-0 md:mr-0 text-base md:text-[length:inherit] text-red-600 hover:text-red-800 font-bold">×</button>
                            </span>
                        </div>
                        <p v-else class="text-xs lg:text-sm text-orange-600 mb-3">
                            ยังไม่มีสิทธิ์ใช้งานปีใดเลย คนนี้จะล็อกอินไม่ได้
                        </p>

                        <!-- มือถือ: ป้าย ช่องปี และปุ่ม อยู่แถวเดียวกัน -->
                        <div class="flex items-center md:flex-wrap md:items-end gap-2">
                            <label class="flex-1 min-w-0 flex items-center gap-2 md:flex-none md:block">
                                <span class="shrink-0 text-xs lg:text-sm text-slate-600">เพิ่มสิทธิ์ปี</span>
                                <input v-model.number="newYear" type="number" min="2500" max="2700"
                                    class="flex-1 min-w-0 md:mt-1 md:w-32 bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                            </label>
                            <button type="button" @click="addYear"
                                class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg min-h-[36px] lg:min-h-0 px-3 lg:px-4 py-1.5 lg:py-2 text-[13px] lg:text-sm transition-colors">
                                ให้สิทธิ์
                            </button>
                        </div>
                    </template>
                </template>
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
