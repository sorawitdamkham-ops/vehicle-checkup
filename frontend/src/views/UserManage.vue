<!--หน้าจัดการข้อมูลผู้ใช้งาน (เฉพาะผู้ดูแลระบบ)-->
<!--ตารางด้านบนมีปุ่ม ดู/แก้ไข ทุกแถว รายละเอียดอยู่ด้านล่าง-->
<!--ทุกช่องอ่านอย่างเดียวก่อน ต้องกดปุ่มแก้ไขจึงจะพิมพ์ได้-->
<script>
import Swal from "sweetalert2";
import api from "@/services/api";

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
    data() {
        return {
            users: [],
            divisions: [],
            years: [],
            currentYear: null,

            filters: { search: "", orgid: "", role: "", is_active: "", year: "" },

            selectedId: null,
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
        currentUser() {
            return this.$store.state.user;
        },
        selectedUser() {
            return this.users.find((u) => u.user_id === this.selectedId) || null;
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
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดรายชื่อผู้ใช้งานไม่สำเร็จ";
            } finally {
                this.loading = false;
            }
        },

        async select(user) {
            this.selectedId = user.user_id;
            this.mode = "view";

            try {
                const res = await api.get(`/users/manage/${user.user_id}`);
                this.accessYears = res.data.years;
                this.signCount = res.data.sign_count;
                this.locked = res.data.locked;
                this.fillDraft(res.data.user);
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดข้อมูลผู้ใช้งานไม่สำเร็จ";
            }
        },

        async editRow(user) {
            await this.select(user);
            this.mode = "edit";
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

            this.loadSections(u.orgid).then(() => {
                if (this.selectedSectionId) this.loadDepartments(this.selectedSectionId);
            });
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
        },

        cancel() {
            if (this.mode === "create") {
                this.mode = "view";
                this.draft = emptyUser();
                return;
            }
            if (this.selectedUser) this.select(this.selectedUser);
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
            this.selectedSectionId = null;
            this.draft.unit_id = null;
            this.departments = [];
            await this.loadSections(this.draft.orgid);
        },
        async onSectionChange() {
            this.draft.unit_id = this.selectedSectionId;
            this.departments = [];
            if (this.selectedSectionId) await this.loadDepartments(this.selectedSectionId);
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

        async showTempPassword(password, usercode) {
            await Swal.fire({
                title: "รหัสผ่านชั่วคราว",
                html:
                    `<p>รหัสพนักงาน <b>${usercode}</b></p>` +
                    `<p style="font-size:1.5rem;font-weight:bold;letter-spacing:2px;margin:12px 0">${password}</p>` +
                    "<p style=\"font-size:.9rem;color:#555\">คัดลอกไปแจ้งเจ้าตัว · ระบบจะบังคับเปลี่ยนรหัสตอนล็อกอินครั้งแรก<br>" +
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
                confirmButtonColor: "#3085d6",
                cancelButtonColor: "#d33",
                confirmButtonText: "ออกรหัสใหม่",
                cancelButtonText: "ยกเลิก",
            });
            if (!confirm.isConfirmed) return;

            try {
                const res = await api.post(`/users/manage/${this.draft.user_id}/reset-password`);
                await this.showTempPassword(res.data.temp_password, this.draft.usercode);
                await this.select({ user_id: this.draft.user_id });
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
                await this.select({ user_id: this.draft.user_id });
            } catch (e) {
                this.error = e.response?.data?.message || "ปลดล็อกบัญชีไม่สำเร็จ";
            }
        },

        // ---------- สิทธิ์รายปี ----------
        async addYear() {
            try {
                await api.post(`/users/manage/${this.draft.user_id}/years`, { year: this.newYear });
                await this.select({ user_id: this.draft.user_id });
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
                title: `ถอนสิทธิ์ใช้งานปี ${year}?`,
                text: `${this.draft.usercode} จะล็อกอินในปีนั้นไม่ได้`,
                icon: "warning",
                showCancelButton: true,
                confirmButtonColor: "#d33",
                cancelButtonColor: "#3085d6",
                confirmButtonText: "ถอนสิทธิ์",
                cancelButtonText: "ยกเลิก",
            });
            if (!confirm.isConfirmed) return;

            try {
                await api.delete(`/users/manage/${this.draft.user_id}/years/${year}`);
                await this.select({ user_id: this.draft.user_id });
            } catch (e) {
                await Swal.fire({
                    title: "ถอนสิทธิ์ไม่สำเร็จ",
                    text: e.response?.data?.message || "เกิดข้อผิดพลาด",
                    icon: "error",
                    confirmButtonText: "ตกลง",
                });
            }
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
    <div class="min-h-screen bg-mist">
        <div class="container mx-auto p-4">
            <div class="flex flex-wrap items-center justify-between gap-2 my-6">
                <h1 class="text-navy text-3xl font-bold">จัดการผู้ใช้งาน</h1>
                <div class="flex gap-2">
                    <button type="button" @click="$router.push({ name: 'ManageHome' })"
                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                        กลับหน้าจัดการข้อมูล
                    </button>
                    <button type="button" @click="startCreate"
                        class="bg-navy hover:bg-navy-deep text-white font-medium rounded-lg px-4 py-2 text-sm transition-colors">
                        เพิ่มผู้ใช้งาน
                    </button>
                </div>
            </div>

            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-sm">{{ error }}</p>

            <!-- ตัวกรอง -->
            <div class="bg-white border border-line rounded-xl shadow-sm p-4 mb-4">
                <div class="grid grid-cols-1 md:grid-cols-5 gap-3">
                    <label class="block">
                        <span class="text-sm text-slate-600">ค้นหา</span>
                        <input v-model="filters.search" @keyup.enter="loadList"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" placeholder="รหัสพนักงาน ชื่อ อีเมล" />
                    </label>
                    <label class="block">
                        <span class="text-sm text-slate-600">หน่วยงาน</span>
                        <select v-model="filters.orgid" @change="loadList"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทุกหน่วยงาน</option>
                            <option v-for="d in divisions" :key="d.costctr" :value="d.costctr">{{ d.abbr }} ({{ d.costctr }})</option>
                        </select>
                    </label>
                    <label class="block">
                        <span class="text-sm text-slate-600">สิทธิ์</span>
                        <select v-model="filters.role" @change="loadList"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทั้งหมด</option>
                            <option value="superadmin">ผู้ดูแลระบบ</option>
                            <option value="admin">ผู้ใช้งาน</option>
                        </select>
                    </label>
                    <label class="block">
                        <span class="text-sm text-slate-600">สถานะบัญชี</span>
                        <select v-model="filters.is_active" @change="loadList"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทั้งหมด</option>
                            <option value="1">ใช้งาน</option>
                            <option value="0">ปิดใช้งาน</option>
                        </select>
                    </label>
                    <label class="block">
                        <span class="text-sm text-slate-600">มีสิทธิ์ใช้งานปี</span>
                        <select v-model="filters.year" @change="loadList"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">ทุกปี</option>
                            <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
                        </select>
                    </label>
                </div>
            </div>

            <!-- รายการ -->
            <div class="bg-white border border-line rounded-xl shadow-sm p-4 mb-4">
                <p v-if="loading" class="text-slate-500">กำลังโหลดข้อมูล...</p>

                <template v-else>
                    <p class="text-sm text-slate-600 mb-2">
                        พบ {{ users.length }} คน (แสดงสูงสุด 500) ·
                        กดปุ่ม "แก้ไข" ในแถวเพื่อแก้ข้อมูล สิทธิ์ หรือสถานะบัญชี
                    </p>

                    <div class="overflow-x-auto max-h-96 overflow-y-auto">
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
                                <tr v-for="u in users" :key="u.user_id" @click="select(u)"
                                    class="border-t border-line cursor-pointer hover:bg-mist transition-colors"
                                    :class="{ 'bg-gold/25': u.user_id === selectedId }">
                                    <td class="py-2 px-2">{{ u.usercode }}</td>
                                    <td class="py-2 px-2">{{ u.name }}</td>
                                    <td class="py-2 px-2">{{ orgLabel(u) }}</td>
                                    <td class="text-center py-2 px-2">
                                        {{ u.role === "superadmin" ? "ผู้ดูแลระบบ" : "ผู้ใช้งาน" }}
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
                </template>
            </div>

            <div v-if="!selectedId && mode !== 'create'"
                class="bg-white border border-line rounded-xl shadow-sm p-6 text-center text-slate-500">
                เลือกผู้ใช้งานจากตารางด้านบน เพื่อดูรายละเอียด แก้ไขข้อมูล หรือจัดการสิทธิ์
            </div>

            <div v-else ref="detailPanel" class="bg-white border border-line rounded-xl shadow-sm p-4">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h2 class="font-bold text-lg text-navy">
                        {{ mode === "create" ? "เพิ่มผู้ใช้งานใหม่" : "ข้อมูลผู้ใช้งาน" }}
                    </h2>

                    <div v-if="mode === 'view'" class="flex items-center gap-2">
                        <span v-if="locked" class="text-xs bg-red-100 text-red-800 rounded px-2 py-1">
                            บัญชีถูกล็อกจากการใส่รหัสผิด
                        </span>
                        <span class="text-xs text-slate-500">เคยลงนาม {{ signCount }} ครั้ง</span>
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
                        <span class="text-sm text-slate-600">รหัสพนักงาน</span>
                        <input v-model="draft.usercode" :readonly="readonly" maxlength="20"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                        <span v-if="!readonly" class="text-xs text-slate-500">ใช้เป็นชื่อผู้ใช้ตอนล็อกอิน</span>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">ชื่อ-สกุล</span>
                        <input v-model="draft.name" :readonly="readonly" maxlength="255"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">ตำแหน่ง</span>
                        <input v-model="draft.position" :readonly="readonly" maxlength="255"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">อีเมล</span>
                        <input v-model="draft.email" :readonly="readonly" maxlength="255"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                        <span v-if="!readonly" class="text-xs text-slate-500">ใช้ส่ง OTP ตั้งรหัสผ่าน (ข้อ 6)</span>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">เบอร์มือถือ</span>
                        <input v-model="draft.tel" :readonly="readonly" maxlength="20"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" :class="{ '!bg-gray-100': readonly }" />
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">สิทธิ์</span>
                        <select v-model="draft.role" :disabled="readonly"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="admin">ผู้ใช้งาน (admin)</option>
                            <option value="superadmin">ผู้ดูแลระบบ (superadmin)</option>
                        </select>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">สถานะบัญชี</span>
                        <select v-model.number="draft.is_active" :disabled="readonly"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option :value="1">ใช้งาน</option>
                            <option :value="0">ปิดใช้งาน</option>
                        </select>
                        <span v-if="!readonly && isSelf" class="text-xs text-orange-600">
                            ปิดบัญชีหรือลดสิทธิ์ของตัวเองไม่ได้
                        </span>
                    </label>
                </div>

                <!-- สังกัด -->
                <h3 class="font-medium text-navy mt-5 mb-2">สังกัด</h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label class="block">
                        <span class="text-sm text-slate-600">หน่วยงาน</span>
                        <select v-model="draft.orgid" :disabled="readonly" @change="onOrgChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">— เลือกหน่วยงาน —</option>
                            <option v-for="d in divisions" :key="d.costctr" :value="d.costctr">{{ d.abbr }} ({{ d.costctr }})</option>
                        </select>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">กอง (ไม่บังคับ)</span>
                        <select v-model.number="selectedSectionId" :disabled="readonly || !draft.orgid"
                            @change="onSectionChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option :value="null">— สังกัดกอง —</option>
                            <option v-for="s in sections" :key="s.unit_id" :value="s.unit_id">{{ s.abbr }}</option>
                        </select>
                    </label>

                    <label class="block">
                        <span class="text-sm text-slate-600">แผนก (ไม่บังคับ)</span>
                        <select :value="draft.unit_id !== selectedSectionId ? draft.unit_id : ''"
                            :disabled="readonly || !selectedSectionId" @change="onDepartmentChange"
                            class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 disabled:bg-gray-100 disabled:text-slate-600 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
                            <option value="">— สังกัดแผนก —</option>
                            <option v-for="d in departments" :key="d.unit_id" :value="d.unit_id">{{ d.abbr }}</option>
                        </select>
                    </label>
                </div>

                <!-- บัญชีและสิทธิ์รายปี -->
                <template v-if="mode !== 'create'">
                    <h3 class="font-medium text-navy mt-5 mb-2">บัญชีผู้ใช้</h3>
                    <div class="flex flex-wrap gap-2">
                        <button type="button" @click="resetPassword"
                            class="bg-white border-2 border-orange-500 text-orange-700 hover:bg-orange-50 font-semibold rounded-lg px-4 py-2 text-sm transition-colors">
                            ออกรหัสผ่านชั่วคราวใหม่
                        </button>
                        <button v-if="locked" type="button" @click="unlock"
                            class="bg-red-600 hover:bg-red-700 text-white rounded-lg px-4 py-2 text-sm transition-colors">
                            ปลดล็อกบัญชี
                        </button>
                    </div>

                    <h3 class="font-medium text-navy mt-5 mb-2">
                        สิทธิ์ใช้งานรายปี
                        <span class="text-sm font-normal text-slate-500">· ปีปัจจุบันคือ {{ currentYear }}</span>
                    </h3>

                    <p v-if="!needsAccessYears" class="text-sm text-slate-600">
                        ผู้ดูแลระบบใช้งานได้ทุกปี ไม่ต้องให้สิทธิ์รายปี
                    </p>

                    <template v-else>
                        <div v-if="accessYears.length" class="flex flex-wrap gap-2 mb-3">
                            <span v-for="y in accessYears" :key="y"
                                class="inline-flex items-center gap-2 rounded px-3 py-1 text-sm"
                                :class="y === currentYear ? 'bg-green-100 text-green-800' : 'bg-mist text-navy'">
                                {{ y }}
                                <button type="button" @click="removeYear(y)"
                                    class="text-red-600 hover:text-red-800 font-bold">×</button>
                            </span>
                        </div>
                        <p v-else class="text-sm text-orange-600 mb-3">
                            ยังไม่มีสิทธิ์ใช้งานปีใดเลย คนนี้จะล็อกอินไม่ได้
                        </p>

                        <div class="flex flex-wrap items-end gap-2">
                            <label class="block">
                                <span class="text-sm text-slate-600">เพิ่มสิทธิ์ปี</span>
                                <input v-model.number="newYear" type="number" min="2500" max="2700"
                                    class="mt-1 w-32 bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />
                            </label>
                            <button type="button" @click="addYear"
                                class="bg-gold hover:bg-gold-deep text-navy font-semibold rounded-lg px-4 py-2 text-sm transition-colors">
                                ให้สิทธิ์
                            </button>
                        </div>
                    </template>
                </template>
            </div>
        </div>
    </div>
</template>
