<!--หน้าลงนามผลการตรวจสภาพ 1 รายการ-->
<!--ส่วนบน = ผลการตรวจ (อ่านอย่างเดียว)  ส่วนล่าง = ผู้ลงนาม 1 คน + ผู้อนุมัติ 2 คน + ปุ่มลงนาม/อนุมัติ/ตีกลับ-->
<script>
import Swal, { escapeHtml, swalSummary } from "@/utils/swal";
import api from "@/services/api";
import InspectionGuide from "@/components/InspectionGuide.vue";
import { roleLabel, rowStatus, displayRows } from "@/utils/signerRoles";
import { statusColor } from "@/utils/statusPalette";
import BusySpinner from "@/components/BusySpinner.vue";
import OrgUnitCell from "@/components/OrgUnitCell.vue";
import ReturnHistory from "@/components/ReturnHistory.vue";

export default {
    name: "VehicleSign",
    components: { InspectionGuide, BusySpinner, OrgUnitCell, ReturnHistory },
    data() {
        return {
            inspectionId: "",
            detail: null, // ข้อมูลรอบตรวจ + คะแนน จาก /vehicle-inspection/:id
            signInfo: null, // สถานะผู้ลงนาม จาก /vehicle-inspection/:id/signers
            torScore: "",
            returnReason: "",
            showReturn: false,
            loading: true,
            saving: false,
            // ปุ่มที่กำลังรอหลังบ้าน (sign | approve | return) ทุกขั้นตอนส่งอีเมล ใช้เวลาราว 2 วินาที
            // ไอคอนหมุนขึ้นเฉพาะปุ่มที่กด ส่วนปุ่มอื่นกดไม่ได้ด้วย saving
            busyAction: null,
            applyingColor: false,
            error: "",
            message: "",
            guideTopic: null, // คู่มือที่เปิดอยู่: age, tor, checklist, summary หรือ null
        };
    },
    computed: {
        currentUser() {
            return this.$store.state.user;
        },
        isSuperadmin() {
            return !!this.currentUser && this.currentUser.role === "superadmin";
        },
        vehicle() {
            return this.detail ? this.detail.vehicle : null;
        },
        // สีที่ผู้ตรวจยืนยันไม่ตรงกับสีในข้อมูลรถ = รถอาจทำสีใหม่แล้วข้อมูลรถยังไม่อัปเดต
        // เตือนทุกคนที่เปิดหน้านี้ แต่ปุ่มอัปเดตเห็นเฉพาะ superadmin (หลังบ้านล็อกสิทธิ์ซ้ำ)
        inspectedColor() {
            return this.detail ? String(this.detail.inspection.color_snapshot || "").trim() : "";
        },
        colorMismatch() {
            return !!this.inspectedColor && this.inspectedColor !== String(this.vehicle?.color || "").trim();
        },
        result() {
            return this.detail ? this.detail.result : null;
        },
        // หมวดตรวจหน้างาน (CHECKLIST) ซึ่งในแบบตรวจมี 4 หมวด
        checklistItems() {
            return this.detail && this.detail.template
                ? this.detail.template.items.filter((i) => i.item_type === "CHECKLIST")
                : [];
        },
        // แถวในตารางคะแนน โดยยุบหมวดตรวจหน้างานทั้งหมดเป็นบรรทัดเดียว
        // ให้ตรงกับหัวข้อในหน้าให้คะแนน ซึ่งรวม 4 หมวดไว้ใต้หัวข้อเดียวแล้ว
        //
        // ไม่อ้างตำแหน่งใน array แต่เทียบ item_id กับหมวดที่ได้จากเทมเพลต
        // ถ้าวันหลังลำดับหมวดในฐานข้อมูลเปลี่ยน การยุบยังถูกอยู่
        scoreRows() {
            if (!this.result) return [];

            const checklistIds = new Set(this.checklistItems.map((i) => i.item_id));
            const rows = [];
            let collapsed = null;

            this.result.sections.forEach((s) => {
                if (!checklistIds.has(s.item_id)) {
                    rows.push({
                        key: `item-${s.item_id}`,
                        guide: s.item_type === "AGE_MILE" ? "age" : "tor",
                        name: s.item_name,
                        score: s.score,
                        max: s.max,
                        pending: s.pending_message,
                    });
                    return;
                }

                // ใส่แถวที่ยุบแล้วไว้ตำแหน่งของหมวดตรวจหมวดแรก ลำดับจึงไม่เพี้ยน
                if (!collapsed) {
                    collapsed = {
                        key: "checklist",
                        guide: "checklist",
                        name: "ประเมินสภาพยานพาหนะโดยหน่วยงานเจ้าของยานพาหนะ",
                        score: 0,
                        max: 0,
                        answered: 0,
                        required: 0,
                        incomplete: false,
                        pending: null,
                    };
                    rows.push(collapsed);
                }

                collapsed.max += Number(s.max || 0);
                collapsed.answered += Number(s.answered || 0);
                collapsed.required += Number(s.required || 0);
                if (s.score === null) collapsed.incomplete = true;
                else collapsed.score += Number(s.score);
            });

            if (collapsed && collapsed.incomplete) {
                // ไม่แสดงผลรวมบางส่วน เพราะเลขที่มาจากการตอบไม่ครบ
                // จะทำให้ผู้ลงนามเข้าใจผิดว่าคะแนนต่ำ ทั้งที่ยังตรวจไม่เสร็จ
                collapsed.score = null;
                // รวมความคืบหน้าของทุกหมวด ไม่หยิบข้อความของหมวดใดหมวดหนึ่งมา
                // ซึ่งจะบอกความจริงแค่เศษเดียวของก้อนที่ยุบไว้
                collapsed.pending = `ตอบแล้ว ${collapsed.answered}/${collapsed.required} ข้อ`;
            }

            return rows;
        },
        rows() {
            return displayRows(this.signInfo);
        },
        // การอนุมัติครั้งนี้เป็นครั้งสุดท้ายหรือไม่ (ครบแล้วปิดงาน)
        isFinalApproval() {
            return (
                !!this.signInfo &&
                this.signInfo.approvals_done === this.signInfo.approvals_required - 1
            );
        },
        // ผู้อนุมัติกรอกคะแนน ตรอ. ได้ทุกคน แต่บังคับเฉพาะคนที่อนุมัติปิดงาน
        showTorInput() {
            return !!this.signInfo && this.signInfo.tor_pending && this.signInfo.my_action === "approve";
        },
        needTorScore() {
            return this.showTorInput && this.isFinalApproval;
        },
        // แถวที่ต้องเน้นให้คนที่เปิดดูเห็นว่าเป็นที่ของตัวเอง
        highlightIndex() {
            if (!this.signInfo) return -1;
            if (this.signInfo.my_action === "sign") return this.rows.findIndex((r) => r.role === "sign");
            if (this.signInfo.my_action === "approve") return this.rows.findIndex((r) => r.placeholder);
            return -1;
        },
        // ข้อความเมื่อคนที่เปิดดูไม่มีอะไรต้องทำ
        idleText() {
            const info = this.signInfo;
            if (!info) return "";
            if (info.stage === "sign") return "รอผู้ลงนามลงนาม";
            if (info.stage === "approve") {
                if (info.my_role === "sign") return "คุณเป็นผู้ลงนามของงานนี้ จึงอนุมัติงานเดียวกันไม่ได้";
                if (info.my_role === "approve") return "คุณอนุมัติแล้ว รอผู้ดูแลระบบอีกคนอนุมัติ";
                return `รออนุมัติจาก กพน-ห. (อนุมัติแล้ว ${info.approvals_done}/${info.approvals_required} คน)`;
            }
            if (info.stage === "returned") return "ถูกตีกลับ รอผู้ตรวจแก้ไขและส่งผลใหม่";
            if (info.stage === "assign") return "ยังไม่ได้ระบุผู้ลงนาม";
            if (info.stage === "done") return info.legacy ? "ลงนามครบทุกคนแล้ว" : "อนุมัติครบ ปิดงานแล้ว";
            return "";
        },
        anyChangedAfterSign() {
            return !!this.signInfo && this.signInfo.signers.some((s) => s.changed_after_sign);
        },
        canReturn() {
            return (
                this.isSuperadmin &&
                !!this.signInfo &&
                this.signInfo.statusid !== 6 &&
                this.signInfo.statusid !== 7
            );
        },
    },
    created() {
        this.inspectionId = this.$route.query.inspectionid || "";
        if (!this.inspectionId) {
            this.error = "ไม่พบรอบการตรวจที่ต้องลงนาม";
            this.loading = false;
            return;
        }
        this.load();
    },
    methods: {
        statusColor,

        // ป้ายสถานะแบบเดียวกับการ์ดในหน้ารายการลงนาม: พื้นอ่อน (สีสถานะโปร่ง 12%) ขอบจาง
        pillStyle(statusid) {
            const c = statusColor(statusid);
            return { backgroundColor: c + "1f", borderColor: c + "66" };
        },

        async load() {
            this.loading = true;
            try {
                const [detailRes, signRes] = await Promise.all([
                    api.get(`/vehicle-inspection/${this.inspectionId}`),
                    api.get(`/vehicle-inspection/${this.inspectionId}/signers`),
                ]);
                this.detail = detailRes.data;
                this.signInfo = signRes.data;
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดข้อมูลไม่สำเร็จ";
            } finally {
                this.loading = false;
            }
        },

        plateText() {
            return `${this.vehicle.plate_no} ${this.vehicle.plate_province || ""}`.trim();
        },

        // ผู้ลงนามลงนาม -> งานไปรอ กพน-ห. อนุมัติ
        async sign() {
            const html = swalSummary({
                rows: [
                    { label: "ทะเบียน", value: this.plateText() },
                    { label: "ลงนามในฐานะ", value: "ผู้ตรวจ/ผู้แทนหน่วยงานเจ้าของยานพาหนะ" },
                    { label: "คะแนนรวมขณะนี้", value: this.fmt(this.signInfo.current_score) },
                ],
                notes: ["เมื่อลงนามแล้ว งานจะถูกส่งต่อให้ กพน-ห. อนุมัติ"],
            });

            await this.submitAction({
                title: "ยืนยันการลงนาม?",
                html,
                confirmText: "ยืนยันลงนาม",
                url: "sign",
                body: {},
                failTitle: "ลงนามไม่สำเร็จ",
            });
        },

        // superadmin อนุมัติ ไม่มีลำดับ ครบ 2 คนแล้วปิดงาน
        async approve() {
            const torText = String(this.torScore).trim();

            // คนที่อนุมัติปิดงานต้องกรอกคะแนน ตรอ. ก่อน ถึงจะถามยืนยันได้
            if (this.needTorScore && torText === "") {
                await Swal.fire({
                    title: "ยังไม่ได้กรอกคะแนน ตรอ.",
                    text: `กรุณากรอกคะแนน 0-${this.signInfo.tor_max} ก่อนอนุมัติปิดงาน`,
                    icon: "warning",
                    confirmButtonText: "ตกลง",
                });
                return;
            }

            const info = this.signInfo;
            const torEntered = this.showTorInput && torText !== "";
            const html = swalSummary({
                rows: [
                    { label: "ทะเบียน", value: this.plateText() },
                    {
                        label: "อนุมัติในฐานะ",
                        value: "ผู้อนุมัติจาก กพน-ห.",
                        sub: `คนที่ ${info.approvals_done + 1} จาก ${info.approvals_required}`,
                    },
                    torEntered
                        ? { label: "คะแนน ตรอ. ที่กรอก", value: `${torText} / ${info.tor_max}` }
                        : { label: "คะแนนรวมขณะนี้", value: this.fmt(info.current_score) },
                ],
                // แดง = ต้องระวัง มาก่อน / เหลือง = ผลที่จะตามมา
                alerts: [
                    this.anyChangedAfterSign && { type: "danger", text: "ผลการตรวจถูกแก้ไขหลังการลงนามหรือการอนุมัติก่อนหน้า" },
                    this.isFinalApproval && {
                        type: "warn",
                        text: "เมื่ออนุมัติแล้วครบ 2 คน ผลการตรวจจะถูกปิดงาน และแก้ไขได้เฉพาะผู้ดูแลระบบ",
                    },
                ],
                notes: ["อนุมัติแล้วยกเลิกไม่ได้ ถ้าพบปัญหาภายหลังต้องตีกลับ"],
            });

            await this.submitAction({
                title: this.isFinalApproval ? "ยืนยันการอนุมัติปิดงาน?" : "ยืนยันการอนุมัติ?",
                html,
                confirmText: "ยืนยันอนุมัติ",
                url: "approve",
                body: torEntered ? { tor_manual_score: torText } : {},
                failTitle: "อนุมัติไม่สำเร็จ",
            });
        },

        // ถามยืนยันแล้วส่งคำสั่ง ใช้ร่วมกันทั้งลงนามและอนุมัติ
        async submitAction({ title, html, confirmText, url, body, failTitle }) {
            const confirm = await Swal.fire({
                title,
                html,
                icon: "warning",
                showCancelButton: true,
                confirmButtonText: confirmText,
                cancelButtonText: "ยกเลิก",
            });

            if (!confirm.isConfirmed) return;

            this.saving = true;
            this.busyAction = url;
            this.message = "";
            this.error = "";
            try {
                const res = await api.post(`/vehicle-inspection/${this.inspectionId}/${url}`, body);
                this.message = res.data.message;
                this.torScore = "";
                await this.load();
                await Swal.fire({ titleText: res.data.message, icon: "success", confirmButtonText: "ตกลง" });
            } catch (e) {
                this.error = e.response?.data?.message || failTitle;
                await Swal.fire({ title: failTitle, text: this.error, icon: "error", confirmButtonText: "ตกลง" });
                // อาจมีคนอื่นเพิ่งอนุมัติไป โหลดใหม่ให้เห็นสถานะล่าสุด
                await this.load();
            } finally {
                this.saving = false;
                this.busyAction = null;
            }
        },

        // อัปเดตสีในข้อมูลรถให้ตรงกับที่ผู้ตรวจยืนยัน (superadmin) แก้เฉพาะข้อมูลรถ ไม่แตะผลตรวจ
        async applyColor() {
            const ok = await Swal.fire({
                title: "อัปเดตสีในข้อมูลยานพาหนะ?",
                // สีเป็นข้อความที่ผู้ตรวจพิมพ์เอง ต้อง escapeHtml ไม่งั้นโค้ดในช่องสีจะทำงานในเครื่อง superadmin
                html: `จาก <b>${escapeHtml(this.vehicle.color || "ไม่ได้ระบุ")}</b> เป็น <b>${escapeHtml(this.inspectedColor)}</b>`,
                icon: "question",
                showCancelButton: true,
                confirmButtonText: "อัปเดต",
                cancelButtonText: "ยกเลิก",
            });
            if (!ok.isConfirmed) return;

            this.applyingColor = true;
            try {
                const res = await api.put(`/vehicle-inspection/${this.inspectionId}/apply-color`);
                this.detail.vehicle.color = res.data.color;
                Swal.fire({ icon: "success", titleText: res.data.message, confirmButtonText: "ตกลง" });
            } catch (e) {
                Swal.fire({ icon: "error", title: "อัปเดตสีไม่สำเร็จ", text: e.response?.data?.message || "", confirmButtonText: "ตกลง" });
            } finally {
                this.applyingColor = false;
            }
        },

        async sendBack() {
            this.saving = true;
            this.busyAction = "return";
            this.message = "";
            this.error = "";
            try {
                const res = await api.post(`/vehicle-inspection/${this.inspectionId}/return`, {
                    reason: this.returnReason,
                });
                this.message = res.data.message;
                this.returnReason = "";
                this.showReturn = false;
                await this.load();
            } catch (e) {
                this.error = e.response?.data?.message || "ตีกลับไม่สำเร็จ";
            } finally {
                this.saving = false;
                this.busyAction = null;
            }
        },

        backToList() {
            this.$router.push({ name: "Sign" });
        },
        openScoring() {
            this.$router.push({
                name: "VehicleScoring",
                query: {
                    inspectionid: this.inspectionId,
                    year: this.$route.query.year,
                },
            });
        },

        roleLabel,
        rowStatus,
        thaiDate(ymd) {
            if (!ymd) return "-";
            const [y, m, d] = String(ymd).slice(0, 10).split("-").map(Number);
            return new Date(y, m - 1, d).toLocaleDateString("th-TH", {
                day: "2-digit",
                month: "long",
                year: "numeric",
            });
        },
        thaiDateTime(value) {
            if (!value) return "-";
            return new Date(value).toLocaleString("th-TH", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            });
        },
        fmt(n) {
            return n === null || n === undefined ? "-" : Number(n).toFixed(2).replace(/\.00$/, "");
        },
    },
};
</script>

<template>
    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อหน้า 16px หัวข้อการ์ด 14px ข้อความรอง 12px จอ PC ขนาดเดิม -->
    <div class="min-h-screen bg-mist text-[13px] lg:text-base">
        <div class="container mx-auto p-4">
            <div class="flex flex-wrap items-center justify-between gap-2 my-4">
                <h1 class="text-navy text-base lg:text-3xl font-bold">ลงนามผลการตรวจสภาพ</h1>
                <button type="button" @click="backToList"
                    class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-3 py-2 text-xs lg:text-sm transition-colors">
                    &larr; กลับหน้ารายการลงนาม
                </button>
            </div>

            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>
            <p v-if="message" class="mb-4 p-3 rounded bg-green-100 text-green-800 text-xs lg:text-sm">{{ message }}</p>
            <p v-if="loading" class="text-slate-500">กำลังโหลดข้อมูล...</p>

            <template v-if="!loading && detail && signInfo">
                <!-- ============ ผลการตรวจ (อ่านอย่างเดียว) ============ -->
                <div class="bg-white border border-line rounded-xl shadow-sm p-4 mb-4">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h2 class="font-bold text-sm lg:text-lg text-navy">ผลการตรวจสภาพ</h2>
                        <!-- สีกรมท่าแบบเดียวกับปุ่ม "ดูคู่มือ" / "วิธีสรุปผล" ไม่ให้ซ้ำกับปุ่มขาว "กลับหน้ารายการลงนาม" ด้านบน -->
                        <button type="button" @click="openScoring"
                            class="bg-navy border border-navy text-white hover:bg-navy-deep font-medium rounded-lg px-3 py-1 text-xs lg:text-sm transition-colors">
                            ดูรายละเอียดการให้คะแนน
                        </button>
                    </div>

                    <!-- มือถือ (ต่ำกว่า 768px): ป้ายซ้ายกว้างเท่ากันทุกแถว ชิดซ้าย (App.vue จัดกึ่งกลางทั้งเว็บไว้) -->
                    <div class="md:hidden grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1.5 mb-4 text-left">
                        <span class="text-slate-500">ทะเบียน :</span>
                        <span class="text-navy font-semibold">{{ vehicle.plate_no }} {{ vehicle.plate_province }}</span>
                        <span class="text-slate-500">ยี่ห้อ/รุ่น :</span>
                        <span class="text-navy">{{ [vehicle.brand, vehicle.model].filter(Boolean).join(" ") || "-" }}</span>
                        <span class="text-slate-500">หน่วยงานเจ้าของ :</span>
                        <OrgUnitCell class="text-navy" :owner="detail.owner" inline />
                        <span class="text-slate-500">แบบตรวจ :</span>
                        <span class="text-navy">{{ vehicle.form ? vehicle.form.form_title : "-" }}</span>
                        <span class="text-slate-500">วันที่ตรวจ :</span>
                        <span class="text-navy">{{ thaiDate(detail.inspection.inspection_date) }}</span>
                        <span class="text-slate-500">เลขไมล์ :</span>
                        <span class="text-navy">{{ detail.inspection.mile !== null ? detail.inspection.mile : "-" }}</span>
                        <span class="text-slate-500">สี :</span>
                        <span class="text-navy">{{ inspectedColor || vehicle.color || "-" }}</span>
                    </div>

                    <div class="hidden md:grid grid-cols-1 md:grid-cols-3 gap-2 text-xs lg:text-sm mb-4">
                        <div class="text-left">ทะเบียน: <b>{{ vehicle.plate_no }} {{ vehicle.plate_province }}</b></div>
                        <div class="text-left">ยี่ห้อ/รุ่น: <b>{{ vehicle.brand }} {{ vehicle.model }}</b></div>
                        <div class="text-left">หน่วยงานเจ้าของ: <b><OrgUnitCell :owner="detail.owner" inline /></b></div>
                        <div class="text-left">แบบตรวจ: <b>{{ vehicle.form ? vehicle.form.form_title : "-" }}</b></div>
                        <div class="text-left">วันที่ตรวจ: <b>{{ thaiDate(detail.inspection.inspection_date) }}</b></div>
                        <div class="text-left">เลขไมล์: <b>{{ detail.inspection.mile !== null ? detail.inspection.mile : "-" }}</b></div>
                        <div class="text-left">สี (ตามที่ผู้ตรวจยืนยัน): <b>{{ inspectedColor || vehicle.color || "-" }}</b></div>
                    </div>

                    <div v-if="colorMismatch"
                        class="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs lg:text-sm text-amber-900 text-left flex flex-wrap items-center justify-between gap-2">
                        <span>
                            ⚠ สีที่ผู้ตรวจบันทึก: <b>{{ inspectedColor }}</b> ·
                            สีในข้อมูลยานพาหนะ: <b>{{ vehicle.color || "ไม่ได้ระบุ" }}</b>
                            <span class="block text-xs">ยานพาหนะอาจทำสีใหม่แล้ว แต่ข้อมูลยานพาหนะยังไม่ได้อัปเดต</span>
                        </span>
                        <button v-if="isSuperadmin" type="button" :disabled="applyingColor" @click="applyColor"
                            class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-navy text-navy hover:bg-navy hover:text-white disabled:opacity-50 transition-colors">
                            <BusySpinner v-if="applyingColor" />
                            {{ applyingColor ? "กำลังดำเนินการ..." : `อัปเดตสีในข้อมูลยานพาหนะเป็น "${inspectedColor}"` }}
                        </button>
                    </div>

                    <!-- มือถือ (ต่ำกว่า 768px): บรรทัดละหมวด คะแนนชิดขวาเป็นแนวเดียวกัน ปุ่มคู่มือเล็กท้ายบรรทัด -->
                    <ul class="md:hidden border-t border-line mb-3">
                        <li v-for="row in scoreRows" :key="'m-' + row.key"
                            class="flex items-center gap-2 py-2 border-b border-line">
                            <div class="flex-1 min-w-0 text-left">
                                <p class="text-navy">{{ row.name }}</p>
                                <p v-if="row.pending" class="text-xs text-orange-600">{{ row.pending }}</p>
                            </div>
                            <span class="shrink-0 font-semibold text-navy">
                                {{ fmt(row.score) }} <span class="font-normal text-slate-500">/ {{ row.max }}</span>
                            </span>
                            <button type="button" @click="guideTopic = row.guide"
                                class="shrink-0 bg-navy border border-navy text-white hover:bg-navy-deep rounded-lg px-2 py-0.5 text-xs transition-colors">
                                คู่มือ
                            </button>
                        </li>
                        <li class="flex items-center gap-2 py-2 font-bold text-navy">
                            <span class="flex-1 text-left">รวม</span>
                            <span>{{ fmt(result.total) }} <span class="font-normal text-slate-500">/ {{ result.total_max }}</span></span>
                        </li>
                    </ul>

                    <table class="hidden md:table min-w-full text-xs lg:text-sm mb-3">
                        <thead class="bg-blue-200 text-navy border-b-2">
                            <tr>
                                <th class="text-center py-2 px-2">หมวดการตรวจ</th>
                                <th class="text-center py-2 px-2">คะแนน</th>
                                <th class="text-center py-2 px-2">เต็ม</th>
                                <th class="text-center py-2 px-2">คู่มือ</th>
                            </tr>
                        </thead>
                        <tbody>
                            <!-- หมวดตรวจหน้างาน 4 หมวดถูกยุบเป็นบรรทัดเดียวใน scoreRows
                                 ให้ตรงกับหัวข้อในหน้าให้คะแนน -->
                            <tr v-for="row in scoreRows" :key="row.key" class="border-t border-line">
                                <td class="py-2 px-2 text-center">
                                    {{ row.name }}
                                    <span v-if="row.pending" class="text-xs text-orange-600 block">
                                        {{ row.pending }}
                                    </span>
                                </td>
                                <td class="text-center py-2 px-2 font-medium">{{ fmt(row.score) }}</td>
                                <td class="text-center py-2 px-2 text-slate-500">{{ row.max }}</td>
                                <td class="text-center py-2 px-2">
                                    <button type="button" @click="guideTopic = row.guide"
                                        class="bg-navy border border-navy text-white hover:bg-navy-deep font-medium rounded-lg px-3 py-1 text-xs lg:text-sm transition-colors">
                                        ดูคู่มือ
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                        <tfoot>
                            <tr class="border-t-2 border-navy/20 font-bold text-navy">
                                <td class="py-2 px-2">รวม</td>
                                <td class="text-center py-2 px-2">{{ fmt(result.total) }}</td>
                                <td class="text-center py-2 px-2">{{ result.total_max }}</td>
                                <td></td>
                            </tr>
                        </tfoot>
                    </table>

                    <div class="flex flex-wrap items-center gap-2">
                        <span class="px-3 py-1 rounded text-xs lg:text-sm font-medium" :class="result.verdict === 'incomplete'
                            ? 'bg-gray-200 text-gray-700'
                            : result.verdict === 'unfit'
                                ? 'bg-red-600 text-white'
                                : 'bg-green-600 text-white'">
                            {{ result.verdict === "incomplete"
                                ? "ยังให้คะแนนไม่ครบ"
                                : result.verdict === "unfit"
                                    ? "คะแนนต่ำกว่าเกณฑ์ " + fmt(result.unfit_threshold)
                                    : "คะแนนไม่ต่ำกว่าเกณฑ์" }}
                        </span>
                        <button type="button" @click="guideTopic = 'summary'"
                            class="bg-navy border border-navy text-white hover:bg-navy-deep font-medium rounded-lg px-3 py-1 text-xs lg:text-sm transition-colors">
                            วิธีสรุปผล
                        </button>
                        <!-- สถานะของงานทุกขั้น เปลี่ยนตามทันทีหลังลงนาม/อนุมัติ/ตีกลับ (โหลดใหม่จาก load) -->
                        <span data-testid="job-status" class="inline-flex items-center gap-1.5 text-xs lg:text-sm text-slate-500">
                            สถานะ:
                            <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-navy whitespace-nowrap"
                                :style="pillStyle(signInfo.statusid)">
                                <span :style="{ backgroundColor: statusColor(signInfo.statusid) }" class="w-2 h-2 rounded-full"></span>
                                {{ signInfo.status_name || "-" }}
                            </span>
                        </span>
                    </div>

                    <p v-if="signInfo.tor_pending" class="mt-3 text-xs lg:text-sm text-orange-700">
                        คะแนนหมวด ตรอ. ยังว่าง รอ กพน-ห. กรอกตอนอนุมัติ
                        (คะแนนที่แสดงยังไม่รวมส่วนนี้)
                    </p>
                </div>

                <!-- ============ ผู้ลงนาม ============ -->
                <div class="bg-white border border-line rounded-xl shadow-sm p-4">
                    <h2 class="font-bold text-sm lg:text-lg text-navy mb-3">ผู้ลงนามและผู้อนุมัติ</h2>

                    <div v-if="anyChangedAfterSign"
                        class="mb-3 p-3 rounded bg-orange-100 border border-orange-300 text-orange-900 text-xs lg:text-sm">
                        <b>ผลการตรวจถูกแก้ไขหลังการลงนามหรือการอนุมัติ</b>
                        <p class="mt-1">
                            คะแนนปัจจุบัน {{ fmt(signInfo.current_score) }}
                            ไม่ตรงกับคะแนนตอนลงนามหรืออนุมัติก่อนหน้า
                            ตรวจสอบก่อนอนุมัติ หรือตีกลับให้ผู้ตรวจยืนยันใหม่
                        </p>
                    </div>

                    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px): การ์ดรายคน แทนตาราง 9 คอลัมน์ที่เบียดแม้บนแท็บเล็ต
                         ขอบทอง = งานที่เราต้องทำ (highlightIndex ตัวเดียวกับแถวสีทองในตาราง)
                         เบอร์โทรเป็นลิงก์ แตะแล้วโทรออกได้เลย -->
                    <ul class="lg:hidden space-y-2">
                        <!-- การ์ดรายคน 3 ชั้น: หัว (บทบาท + สถานะเม็ดยา, ชื่อตัวหนา) / เนื้อหา (ป้าย + ค่า)
                             ขอบทอง = งานที่เราต้องทำ (highlightIndex ตัวเดียวกับแถวสีทองในตาราง) -->
                        <li v-for="(s, i) in rows" :key="'c-' + i"
                            class="rounded-lg border text-left overflow-hidden"
                            :class="i === highlightIndex ? 'border-gold border-2 bg-gold/10' : 'border-line bg-white'">
                            <div class="px-3 py-2.5">
                                <div class="flex items-center justify-between gap-2">
                                    <span class="text-xs text-slate-500">{{ roleLabel(s) }}</span>
                                    <span class="inline-flex items-center gap-1 shrink-0 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap"
                                        :class="s.signed ? 'bg-green-50 border-green-300 text-green-800' : 'bg-gray-50 border-gray-300 text-gray-600'">
                                        {{ s.signed ? "✔" : "○" }} {{ rowStatus(s) }}
                                    </span>
                                </div>
                                <p class="mt-0.5 text-sm font-semibold text-navy">{{ s.name || "—" }}</p>
                            </div>

                            <div v-if="s.usercode || s.position || s.orgabbr || s.tel || s.approve_date"
                                class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                                <template v-if="s.usercode">
                                    <span class="text-xs text-slate-500">รหัสพนักงาน :</span>
                                    <span class="text-navy">{{ s.usercode }}</span>
                                </template>
                                <template v-if="s.position">
                                    <span class="text-xs text-slate-500">ตำแหน่ง :</span>
                                    <span class="text-navy">{{ s.position }}</span>
                                </template>
                                <template v-if="s.orgabbr">
                                    <span class="text-xs text-slate-500">ฝ่าย :</span>
                                    <span class="text-navy">{{ s.orgabbr }}</span>
                                </template>
                                <template v-if="s.tel">
                                    <span class="text-xs text-slate-500">โทร :</span>
                                    <a :href="'tel:' + s.tel" class="text-navy underline">{{ s.tel }}</a>
                                </template>
                                <template v-if="s.approve_date">
                                    <span class="text-xs text-slate-500">{{ s.role === "approve" ? "อนุมัติเมื่อ :" : "ลงนามเมื่อ :" }}</span>
                                    <span class="text-navy">{{ thaiDateTime(s.approve_date) }}</span>
                                    <span class="text-xs text-slate-500">คะแนนขณะนั้น :</span>
                                    <span class="text-navy">{{ fmt(s.score_at_sign) }}</span>
                                </template>
                            </div>
                        </li>
                    </ul>

                    <div class="hidden lg:block overflow-x-auto">
                        <table class="min-w-full text-xs lg:text-sm">
                            <thead class="bg-blue-200 text-navy border-b-2">
                                <tr>
                                    <th class="text-center py-2 px-2">บทบาท</th>
                                    <th class="text-center py-2 px-2">รหัสพนักงาน</th>
                                    <th class="text-center py-2 px-2">ชื่อ - สกุล</th>
                                    <th class="text-center py-2 px-2">ตำแหน่ง</th>
                                    <th class="text-center py-2 px-2">โทรศัพท์</th>
                                    <th class="text-center py-2 px-2">ฝ่าย</th>
                                    <th class="text-center py-2 px-2">สถานะ</th>
                                    <th class="text-center py-2 px-2">วันเวลาที่ลงนาม/อนุมัติ</th>
                                    <th class="text-center py-2 px-2">คะแนนขณะนั้น</th>
                                </tr>
                            </thead>
                            <tbody>
                                <!-- แถวสีทองเห็นเฉพาะคนที่มีเรื่องต้องทำ ใช้ my_action ตัวเดียวกับปุ่ม
                                     ผู้ลงนามเห็นแถวของตัวเอง ผู้อนุมัติเห็นช่องที่ยังว่าง
                                     ช่องผู้อนุมัติที่ยังไม่มีคนกด ไม่มีชื่อ เพราะไม่รู้ล่วงหน้าว่าใครจะอนุมัติ -->
                                <tr v-for="(s, i) in rows" :key="i" class="border-t border-line"
                                    :class="i === highlightIndex ? 'bg-gold/20' : ''">
                                    <td class="text-center py-2 px-2 text-xs">{{ roleLabel(s) }}</td>
                                    <td class="text-center py-2 px-2 font-medium">{{ s.usercode || "-" }}</td>
                                    <td class="py-2 px-2 text-center">{{ s.name || "-" }}</td>
                                    <td class="py-2 px-2 text-center">{{ s.position || "-" }}</td>
                                    <td class="text-center py-2 px-2">{{ s.tel || "-" }}</td>
                                    <td class="py-2 px-2 text-center">{{ s.orgabbr || "-" }}</td>
                                    <td class="text-center py-2 px-2">
                                        <span class="px-2 py-1 rounded text-xs whitespace-nowrap"
                                            :class="s.signed ? 'bg-green-600 text-white' : 'bg-gray-300 text-gray-700'">
                                            {{ rowStatus(s) }}
                                        </span>
                                    </td>
                                    <td class="text-center py-2 px-2">{{ thaiDateTime(s.approve_date) }}</td>
                                    <td class="text-center py-2 px-2">{{ fmt(s.score_at_sign) }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <!-- ผู้ลงนามที่ถึงคิว -->
                    <div v-if="signInfo.my_action === 'sign'" class="mt-4 pt-3 border-t border-line max-w-md mx-auto">
                        <!-- ปุ่มทอง เป็นสีเดียวกับปุ่มในหน้ารายการ จะได้รู้ว่าเป็นงานเดียวกัน
                             และไม่ชนกับสีเขียวที่ใช้บอกว่า "ลงนามแล้ว" ในตารางด้านบน -->
                        <button type="button" :disabled="saving" :aria-busy="busyAction === 'sign'" @click="sign"
                            class="w-full inline-flex items-center justify-center gap-2 bg-gold hover:bg-gold-deep disabled:opacity-50 text-navy rounded-lg px-4 py-2 font-semibold transition-colors">
                            <BusySpinner v-if="busyAction === 'sign'" />
                            {{ busyAction === "sign" ? "กำลังดำเนินการ..." : "ลงนาม" }}
                        </button>
                    </div>

                    <!-- superadmin ที่อนุมัติงานนี้ได้ -->
                    <div v-else-if="signInfo.my_action === 'approve'"
                        class="mt-4 pt-3 border-t border-line max-w-md mx-auto space-y-2">
                        <label v-if="showTorInput" class="block">
                            <span class="text-xs lg:text-sm text-slate-600">
                                คะแนน ตรอ. (0-{{ signInfo.tor_max }})
                                {{ needTorScore ? "· ต้องกรอกก่อนอนุมัติปิดงาน" : "· กรอกตอนนี้ หรือให้ผู้อนุมัติคนถัดไปกรอกก็ได้" }}
                            </span>
                            <input v-model="torScore" type="number" min="0" :max="signInfo.tor_max" step="0.01"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:border-navy focus:ring-2 focus:ring-navy/15"
                                placeholder="0 - 20" />
                        </label>

                        <button type="button" :disabled="saving" :aria-busy="busyAction === 'approve'" @click="approve"
                            class="w-full inline-flex items-center justify-center gap-2 bg-gold hover:bg-gold-deep disabled:opacity-50 text-navy rounded-lg px-4 py-2 font-semibold transition-colors">
                            <BusySpinner v-if="busyAction === 'approve'" />
                            {{ busyAction === "approve" ? "กำลังดำเนินการ..." : isFinalApproval ? "อนุมัติปิดงาน" : "อนุมัติ" }}
                        </button>
                    </div>

                    <p v-else class="mt-4 text-xs lg:text-sm"
                        :class="signInfo.stage === 'done' ? 'text-green-700 font-medium' : 'text-slate-500'">
                        {{ idleText }}
                    </p>

                    <!-- ตีกลับ: เฉพาะผู้ดูแลระบบ -->
                    <div v-if="canReturn" class="mt-4 pt-3 border-t border-line max-w-md mx-auto text-center">
                        <!-- แดงทึบ แต่เล็กกว่าปุ่ม "อนุมัติ" ด้านบน ให้เห็นว่าอนุมัติคือทางหลัก -->
                        <button type="button" @click="showReturn = !showReturn" :aria-expanded="showReturn ? 'true' : 'false'"
                            class="bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg px-4 py-1.5 text-xs lg:text-sm transition-colors">
                            ตีกลับให้ผู้ตรวจแก้ไข
                        </button>

                        <div v-if="showReturn" class="mt-2 space-y-2">
                            <textarea v-model="returnReason" rows="2"
                                class="w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 text-xs lg:text-sm focus:outline-none focus:bg-white focus:border-navy focus:ring-2 focus:ring-navy/15"
                                placeholder="เหตุผลที่ตีกลับ (จำเป็น)"></textarea>
                            <button type="button" :disabled="saving" :aria-busy="busyAction === 'return'" @click="sendBack"
                                class="w-full inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-xs lg:text-sm font-medium transition-colors">
                                <BusySpinner v-if="busyAction === 'return'" />
                                {{ busyAction === "return" ? "กำลังดำเนินการ..." : "ยืนยันการตีกลับ" }}
                            </button>
                        </div>
                    </div>

                    <!-- ประวัติการตีกลับ -->
                    <div v-if="signInfo.returns.length" class="mt-4 pt-3 border-t border-line">
                        <ReturnHistory :returns="signInfo.returns" />
                    </div>
                </div>
            </template>
        </div>

        <InspectionGuide mode="modal" :topic="guideTopic" :template="detail ? detail.template : null" :result="result"
            @close="guideTopic = null" />
    </div>
</template>
