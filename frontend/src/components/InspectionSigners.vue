<!-- แผงผู้ลงนาม ใช้ในหน้าบันทึกผลการตรวจ (VehicleScoring) -->
<!-- ที่นี่ทำแค่ 2 อย่าง: ระบุรหัสพนักงานผู้ลงนาม 1 คน และดูสถานะการลงนาม/การอนุมัติ -->
<!-- ส่วนการลงนาม การอนุมัติ และการตีกลับ อยู่ที่หน้า "ลงนาม" (VehicleSign.vue) -->
<script>
import api from "@/services/api";
import { SIGNER_LABEL, roleLabel, rowStatus, displayRows } from "@/utils/signerRoles";
import BusySpinner from "@/components/BusySpinner.vue";
import ReturnHistory from "@/components/ReturnHistory.vue";

export default {
    name: "InspectionSigners",
    components: { BusySpinner, ReturnHistory },
    props: {
        inspectionId: { type: [String, Number], required: true },
        // ใช้เติมรหัสของคนที่กำลังกรอกไว้ล่วงหน้า
        currentUser: { type: Object, default: null },
    },
    emits: ["changed"],
    data() {
        return {
            info: null,
            signerUsercode: "",
            loading: false,
            error: "",
            message: "",
            signerLabel: SIGNER_LABEL,
        };
    },
    computed: {
        rows() {
            return displayRows(this.info);
        },
        anyChangedAfterSign() {
            return !!this.info && this.info.signers.some((s) => s.changed_after_sign);
        },
        // ข้อความบอกว่างานอยู่ขั้นไหน
        stageText() {
            if (!this.info) return "";
            const done = this.info.approvals_done;
            const need = this.info.approvals_required;
            switch (this.info.stage) {
                case "sign":
                    return this.info.my_action === "sign" ? "ถึงคิวลงนามของคุณแล้ว" : "รอผู้ลงนามลงนาม";
                case "approve":
                    return `รออนุมัติจาก กพน-ห. (อนุมัติแล้ว ${done}/${need} คน)`;
                case "returned":
                    return "ถูกตีกลับ รอผู้ตรวจแก้ไขและส่งผลใหม่";
                case "done":
                    return this.info.legacy ? "ลงนามครบทุกคนแล้ว" : "อนุมัติครบ ปิดงานแล้ว";
                default:
                    return "";
            }
        },
    },
    created() {
        this.load();
    },
    methods: {
        async load() {
            try {
                const res = await api.get(`/vehicle-inspection/${this.inspectionId}/signers`);
                this.info = res.data;
                if (this.signerUsercode === "" && this.currentUser) {
                    // ผู้ตรวจกรอกรหัสตัวเองได้ถ้าอยู่ฝ่ายเดียวกับรถ จึงเติมให้เป็นค่าเริ่มต้น
                    // ถ้าจะให้ผู้แทนหน่วยงานคนอื่นลงนามก็ลบแล้วพิมพ์ใหม่
                    this.signerUsercode = this.currentUser.usercode || "";
                }
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดข้อมูลผู้ลงนามไม่สำเร็จ";
            }
        },

        async assign() {
            this.loading = true;
            this.message = "";
            this.error = "";
            try {
                const res = await api.post(`/vehicle-inspection/${this.inspectionId}/signers`, {
                    signer_usercode: this.signerUsercode,
                });
                this.message = res.data.message;
                await this.load();
                this.$emit("changed");
            } catch (e) {
                this.error = e.response?.data?.message || "ระบุผู้ลงนามไม่สำเร็จ";
            } finally {
                this.loading = false;
            }
        },

        goToSignPage() {
            this.$router.push({
                name: "VehicleSign",
                query: { inspectionid: this.inspectionId, year: this.$route.query.year },
            });
        },

        roleLabel,
        rowStatus,
        thaiDateTime(value) {
            if (!value) return "";
            return new Date(value).toLocaleString("th-TH", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            });
        },
        fmt(n) {
            return n === null || n === undefined ? "—" : Number(n).toFixed(2).replace(/\.00$/, "");
        },
    },
};
</script>

<template>
    <section v-if="info" class="bg-white rounded-lg shadow p-4">
        <h2 class="font-bold text-sm lg:text-lg mb-3">การลงนามและการอนุมัติ</h2>

        <p v-if="error" class="mb-3 p-2 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>
        <p v-if="message" class="mb-3 p-2 rounded bg-green-100 text-green-800 text-xs lg:text-sm">{{ message }}</p>

        <!-- ยังไม่ได้ระบุผู้ลงนาม: กรอกรหัสพนักงาน 1 คน -->
        <div v-if="info.can_assign">
            <label class="block">
                <span class="text-xs lg:text-sm text-gray-600">{{ signerLabel }}</span>
                <input v-model="signerUsercode" class="mt-1 w-full border rounded px-3 py-2"
                    placeholder="รหัสพนักงาน" />
            </label>
            <p class="mt-1 text-xs text-gray-500">
                ต้องอยู่ฝ่ายเดียวกับยานพาหนะ จะเป็นผู้ตรวจเองหรือผู้แทนหน่วยงานคนอื่นก็ได้ ·
                ตรวจรหัสให้ถูกก่อนบันทึก เพราะบันทึกแล้วเปลี่ยนไม่ได้
            </p>

            <!-- บันทึกแล้วหลังบ้านส่งอีเมลถึงผู้ลงนาม ใช้เวลาราว 2 วินาที -->
            <button type="button" :disabled="loading" :aria-busy="loading" @click="assign"
                class="mt-3 w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded px-4 py-2 text-xs lg:text-sm font-medium">
                <BusySpinner v-if="loading" />
                {{ loading ? "กำลังดำเนินการ..." : "บันทึกผู้ลงนาม" }}
            </button>
        </div>

        <!-- ระบุแล้ว: แสดงผู้ลงนาม และช่องผู้อนุมัติ -->
        <div v-else-if="info.signers.length">
            <!-- การ์ดรายคน แบบเดียวกับหน้าลงนาม (VehicleSign) ใช้ทั้งมือถือและ PC เพราะบน PC แผงนี้อยู่คอลัมน์แคบ
                 หัว = บทบาท + สถานะ และชื่อ / เนื้อหา (เฉพาะคนที่ทำแล้ว) = วันเวลา และคะแนนขณะนั้น -->
            <ol class="space-y-2 text-[13px] lg:text-sm">
                <!-- คนที่ลงนาม/อนุมัติแล้วพื้นเขียวอ่อนทั้งใบ มองปราดเดียวแยกจากคนที่ยังรอ (พื้นขาว) -->
                <li v-for="(s, i) in rows" :key="i" class="rounded-lg border text-left overflow-hidden"
                    :class="s.signed ? 'border-green-300 bg-green-50' : 'border-line bg-white'">
                    <div class="px-3 py-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-xs text-slate-500">{{ roleLabel(s) }}</span>
                            <span class="inline-flex items-center gap-1 shrink-0 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap"
                                :class="s.signed ? 'bg-white border-green-300 text-green-800' : 'bg-gray-50 border-gray-300 text-gray-600'">
                                {{ s.signed ? "✔" : "○" }} {{ rowStatus(s) }}
                            </span>
                        </div>
                        <p class="mt-0.5 text-sm lg:text-base font-semibold text-navy">
                            {{ s.placeholder ? "—" : s.name || s.usercode }}
                        </p>
                    </div>

                    <div v-if="s.signed" class="border-t border-green-200 px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                        <span class="text-xs text-slate-500">{{ s.role === "approve" ? "อนุมัติเมื่อ :" : "ลงนามเมื่อ :" }}</span>
                        <span class="text-navy">{{ thaiDateTime(s.approve_date) || "-" }}</span>
                        <span class="text-xs text-slate-500">คะแนนขณะนั้น :</span>
                        <span class="text-navy">{{ fmt(s.score_at_sign) }}</span>
                    </div>
                </li>
            </ol>

            <!-- เตือนคนที่ต้องตัดสินใจคนถัดไปว่าผลถูกแก้หลังมีคนลงนามหรืออนุมัติไปแล้ว -->
            <div v-if="anyChangedAfterSign"
                class="mt-3 p-3 rounded bg-orange-100 border border-orange-300 text-orange-900 text-xs lg:text-sm">
                <b>ผลการตรวจถูกแก้ไขหลังการลงนามหรือการอนุมัติ</b>
                <p class="mt-1">
                    คะแนนปัจจุบัน {{ fmt(info.current_score) }} ไม่ตรงกับคะแนนตอนลงนามหรืออนุมัติก่อนหน้า
                    ตรวจสอบก่อนอนุมัติ หรือตีกลับให้ผู้ตรวจยืนยันใหม่
                </p>
            </div>

            <p v-if="info.tor_pending" class="mt-3 text-xs lg:text-sm text-orange-700">
                คะแนนหมวด ตรอ. ยังว่าง รอ กพน-ห. กรอกตอนอนุมัติ
                (คะแนนปัจจุบัน {{ fmt(info.current_score) }} ยังไม่รวมส่วนนี้)
            </p>

            <!-- การลงนามและการอนุมัติจริงทำที่หน้า "ลงนาม" ไม่ใช่ที่นี่ -->
            <div class="mt-4 pt-3 border-t">
                <p class="text-xs lg:text-sm mb-2"
                    :class="info.my_action ? 'text-green-700 font-medium' : 'text-gray-500'">
                    {{ info.my_action === "approve" ? "งานนี้รอการอนุมัติจากคุณ" : stageText }}
                </p>

                <button type="button" @click="goToSignPage"
                    class="w-full bg-blue-600 hover:bg-blue-700 text-white rounded px-4 py-2 text-xs lg:text-sm font-medium">
                    ไปหน้าลงนาม
                </button>
            </div>

            <!-- ประวัติการตีกลับ -->
            <div v-if="info.returns.length" class="mt-4 pt-3 border-t">
                <ReturnHistory :returns="info.returns" />
            </div>
        </div>

        <p v-else class="text-xs lg:text-sm text-gray-500">
            ส่งผลการตรวจก่อน จึงจะระบุผู้ลงนามได้
        </p>
    </section>
</template>
