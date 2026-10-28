<!-- แผงผู้ลงนาม ใช้ในหน้าบันทึกผลการตรวจ (VehicleScoring) -->
<!-- ที่นี่ทำแค่ 2 อย่าง: ผู้ตรวจระบุรหัสพนักงานผู้ลงนาม 3 คน และดูสถานะการลงนาม -->
<!-- ส่วนการลงนามจริงกับการตีกลับ อยู่ที่หน้า "ลงนาม" (VehicleSign.vue) -->
<script>
import api from "@/services/api";

export default {
    name: "InspectionSigners",
    props: {
        inspectionId: { type: [String, Number], required: true },
        // ใช้เทียบว่าคนที่เปิดดูอยู่เป็น superadmin หรือไม่
        currentUser: { type: Object, default: null },
    },
    emits: ["changed"],
    data() {
        return {
            info: null,
            form: { signer1_usercode: "", signer2_usercode: "", signer3_usercode: "" },
            loading: false,
            error: "",
            message: "",
        };
    },
    computed: {
        anyChangedAfterSign() {
            return !!this.info && this.info.signers.some((s) => s.changed_after_sign);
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
                if (this.form.signer1_usercode === "" && this.currentUser) {
                    // คนที่ 1 ต้องเป็นผู้ตรวจที่กำลังกรอก เติมให้ล่วงหน้า
                    this.form.signer1_usercode = this.currentUser.usercode || "";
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
                const res = await api.post(
                    `/vehicle-inspection/${this.inspectionId}/signers`,
                    this.form,
                );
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

        orderLabel(order) {
            if (order === 1) return "ผู้ตรวจ";
            if (order === 2) return "หน่วยงานเดียวกับผู้ตรวจ";
            return "ผู้ดูแลระบบ (กพน.-ห.)";
        },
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
        <h2 class="font-bold text-lg mb-3">การลงนาม</h2>

        <p v-if="error" class="mb-3 p-2 rounded bg-red-100 text-red-800 text-sm">{{ error }}</p>
        <p v-if="message" class="mb-3 p-2 rounded bg-green-100 text-green-800 text-sm">{{ message }}</p>

        <!-- ยังไม่ได้ระบุผู้ลงนาม: ผู้ตรวจกรอกรหัสพนักงาน 3 คน -->
        <div v-if="info.can_assign">
            <p class="text-sm text-gray-600 mb-3">
                กรอกรหัสพนักงานของผู้ลงนามทั้ง 3 คน · คนที่ 2 ต้องอยู่ฝ่ายเดียวกับผู้ตรวจ ·
                คนที่ 3 ต้องเป็นผู้ดูแลระบบ
            </p>

            <div class="space-y-2">
                <label class="block">
                    <span class="text-sm text-gray-600">1. ผู้ตรวจ (ตัวท่านเอง)</span>
                    <input v-model="form.signer1_usercode" class="mt-1 w-full border rounded px-3 py-2"
                        placeholder="รหัสพนักงาน" />
                </label>
                <label class="block">
                    <span class="text-sm text-gray-600">2. ผู้ลงนามในฝ่ายเดียวกัน</span>
                    <input v-model="form.signer2_usercode" class="mt-1 w-full border rounded px-3 py-2"
                        placeholder="รหัสพนักงาน" />
                </label>
                <label class="block">
                    <span class="text-sm text-gray-600">3. ผู้ดูแลระบบ (กพน.-ห.)</span>
                    <input v-model="form.signer3_usercode" class="mt-1 w-full border rounded px-3 py-2"
                        placeholder="รหัสพนักงาน" />
                </label>
            </div>

            <button type="button" :disabled="loading" @click="assign"
                class="mt-3 w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded px-4 py-2 text-sm font-medium">
                บันทึกรายชื่อผู้ลงนาม
            </button>
        </div>

        <!-- ระบุแล้ว: แสดงสถานะการลงนาม -->
        <div v-else-if="info.signers.length">
            <ol class="space-y-2 text-sm">
                <li v-for="s in info.signers" :key="s.order_approve" class="border rounded p-2"
                    :class="s.signed ? 'bg-green-50 border-green-200' : 'bg-gray-50'">
                    <div class="flex justify-between items-start gap-2">
                        <div>
                            <b>{{ s.order_approve }}. {{ s.name || s.usercode }}</b>
                            <span class="text-gray-500"> · {{ orderLabel(s.order_approve) }}</span>
                            <p v-if="s.signed" class="text-xs text-gray-600">
                                ลงนาม {{ thaiDateTime(s.approve_date) }} · คะแนนตอนลงนาม {{ fmt(s.score_at_sign) }}
                            </p>
                            <p v-else class="text-xs text-gray-500">ยังไม่ลงนาม</p>
                        </div>
                        <span class="text-xs px-2 py-1 rounded whitespace-nowrap"
                            :class="s.signed ? 'bg-green-600 text-white' : 'bg-gray-300 text-gray-700'">
                            {{ s.signed ? "ลงนามแล้ว" : "รอลงนาม" }}
                        </span>
                    </div>
                </li>
            </ol>

            <!-- แนวทาง ค.: เตือนผู้ลงนามคนถัดไปว่าผลถูกแก้หลังมีคนลงนามไปแล้ว -->
            <div v-if="anyChangedAfterSign"
                class="mt-3 p-3 rounded bg-orange-100 border border-orange-300 text-orange-900 text-sm">
                <b>ผลการตรวจถูกแก้ไขหลังการลงนาม</b>
                <p class="mt-1">
                    คะแนนปัจจุบัน {{ fmt(info.current_score) }} ไม่ตรงกับคะแนนที่ผู้ลงนามก่อนหน้ารับรองไว้
                    ตรวจสอบก่อนลงนาม หรือตีกลับให้ผู้ตรวจยืนยันใหม่
                </p>
            </div>

            <p v-if="info.tor_pending" class="mt-3 text-sm text-orange-700">
                คะแนนหมวด ตรอ. ยังว่าง รอผู้ดูแลระบบกรอกตอนลงนามคนที่ 3
                (คะแนนปัจจุบัน {{ fmt(info.current_score) }} ยังไม่รวมส่วนนี้)
            </p>

            <!-- การลงนามจริงทำที่หน้า "ลงนาม" ไม่ใช่ที่นี่ -->
            <div class="mt-4 pt-3 border-t">
                <p v-if="info.my_turn" class="text-sm text-green-700 font-medium mb-2">
                    ถึงคิวลงนามของคุณแล้ว
                </p>
                <p v-else-if="info.next_order" class="text-sm text-gray-500 mb-2">
                    ขณะนี้รอผู้ลงนามคนที่ {{ info.next_order }}
                </p>
                <p v-else class="text-sm text-green-700 font-medium mb-2">ลงนามครบทุกคนแล้ว</p>

                <button type="button" @click="goToSignPage"
                    class="w-full bg-blue-600 hover:bg-blue-700 text-white rounded px-4 py-2 text-sm font-medium">
                    ไปหน้าลงนาม
                </button>
            </div>

            <!-- ประวัติการตีกลับ -->
            <div v-if="info.returns.length" class="mt-4 pt-3 border-t">
                <p class="text-sm font-medium text-gray-700 mb-1">ประวัติการตีกลับ</p>
                <ul class="text-xs text-gray-600 space-y-1">
                    <li v-for="r in info.returns" :key="r.round_no">
                        ครั้งที่ {{ r.round_no }} · {{ thaiDateTime(r.returned_at) }} ·
                        {{ r.returned_by }} — {{ r.reason }}
                    </li>
                </ul>
            </div>
        </div>

        <p v-else class="text-sm text-gray-500">
            ส่งผลการตรวจก่อน จึงจะระบุผู้ลงนามได้
        </p>
    </section>
</template>
