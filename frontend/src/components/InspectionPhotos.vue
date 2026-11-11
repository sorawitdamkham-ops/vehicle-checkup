<!--ภาพถ่ายประกอบการตรวจสภาพ 6 ช่อง ใช้ในหน้าบันทึกผล (VehicleScoring)-->
<!--
  ชื่อช่องตายตัวตามประเภทรถ (มาจาก backend/services/photoSlots.js ผ่าน getOne)
  ผู้ตรวจไม่ต้องตั้งชื่อรูปเอง จะได้เป็นมาตรฐานเดียวกันทุกคัน

  ตอนส่งผล ทุกช่องต้องมีรูป หรือมีเหตุผลว่าทำไมถ่ายไม่ได้
  และทั้งรอบต้องมีรูปอย่างน้อย 1 รูป (ด่านตรวจอยู่ที่ backend)

  รูปอัปโหลดทันทีที่เลือก ส่วนเหตุผลเป็นข้อมูลในฟอร์ม
  บันทึกพร้อมปุ่มบันทึกฉบับร่างหรือส่งผล หน้าแม่จึงถือค่าไว้ผ่าน v-model

  รอบตรวจเดิมที่ผู้ตรวจตั้งชื่อรูปเองไว้ ยังแสดงชื่อเดิมกำกับ
-->
<script>
import Swal from "sweetalert2";
import api from "@/services/api";

export default {
    name: "InspectionPhotos",
    props: {
        inspectionId: { type: [String, Number], required: true },
        // [{ index, name, hint }] ตามประเภทรถ
        slotDefs: { type: Array, default: () => [] },
        // เหตุผลที่ถ่ายไม่ได้ รายช่อง { 6: "..." }
        modelValue: { type: Object, default: () => ({}) },
    },
    emits: ["update:modelValue"],
    data() {
        return {
            slots: [],
            editable: false,
            uploadingIndex: null,
            error: "",
        };
    },
    computed: {
        // รวมช่องจากเซิร์ฟเวอร์ (มีรูปหรือไม่) กับชื่อช่องตามประเภทรถ
        rows() {
            return this.slots.map((slot) => {
                const def = this.slotDefs.find((d) => d.index === slot.file_index) || {};
                const oldTitle = slot.file_title && slot.file_title !== def.name ? slot.file_title : "";
                return { slot, name: def.name || `รูปที่ ${slot.file_index}`, hint: def.hint || "", oldTitle };
            });
        },
        filledCount() {
            return this.slots.filter((s) => s.file_path).length;
        },
        reasonCount() {
            return this.slots.filter((s) => !s.file_path && this.reasonOf(s.file_index)).length;
        },
        missingCount() {
            return this.slots.length - this.filledCount - this.reasonCount;
        },
    },
    created() {
        this.load();
    },
    methods: {
        async load() {
            try {
                const res = await api.get(`/vehicle-inspection/${this.inspectionId}/files`);
                this.slots = res.data.slots;
                this.editable = res.data.editable;
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดภาพถ่ายไม่สำเร็จ";
            }
        },

        // รูปถูกเสิร์ฟที่ <api base>/uploads/<ชื่อไฟล์>
        imageUrl(filePath) {
            return `${process.env.VUE_APP_API_BASE_URL}/${filePath}`;
        },

        reasonOf(index) {
            return String(this.modelValue[index] || "").trim();
        },

        setReason(index, value) {
            this.$emit("update:modelValue", { ...this.modelValue, [index]: value });
        },

        pickFile(index) {
            if (!this.editable) return;
            this.$refs[`fileInput${index}`][0].click();
        },

        async onFileChange(event, slot) {
            const file = event.target.files[0];
            event.target.value = ""; // เลือกไฟล์เดิมซ้ำได้
            if (!file) return;

            this.uploadingIndex = slot.file_index;
            this.error = "";

            try {
                const formData = new FormData();
                formData.append("file", file);
                formData.append("file_index", slot.file_index);
                // ไม่ส่งชื่อรูป ชื่อช่องตายตัวมาจาก photoSlots.js
                // และรูปที่เคยตั้งชื่อเองไว้ก็ยังเก็บชื่อเดิม
                formData.append("file_title", slot.file_title || "");

                await api.post(`/vehicle-inspection/${this.inspectionId}/files`, formData, {
                    headers: { "Content-Type": "multipart/form-data" },
                });

                await this.load();
            } catch (e) {
                this.error = e.response?.data?.message || "อัปโหลดรูปไม่สำเร็จ";
            } finally {
                this.uploadingIndex = null;
            }
        },

        async removePhoto(row) {
            const confirm = await Swal.fire({
                title: "ลบรูปนี้?",
                text: `ช่อง "${row.name}"`,
                icon: "warning",
                showCancelButton: true,
                confirmButtonColor: "#d33",
                cancelButtonColor: "#3085d6",
                confirmButtonText: "ลบรูป",
                cancelButtonText: "ยกเลิก",
            });

            if (!confirm.isConfirmed) return;

            try {
                await api.delete(
                    `/vehicle-inspection/${this.inspectionId}/files/${row.slot.file_index}`,
                );
                await this.load();
            } catch (e) {
                this.error = e.response?.data?.message || "ลบรูปไม่สำเร็จ";
            }
        },
    },
};
</script>

<template>
    <section class="bg-white rounded-lg shadow p-4">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
            <h2 class="font-bold text-lg">
                ภาพถ่ายประกอบการตรวจ <span class="text-red-600">*</span>
            </h2>
            <span class="text-sm text-gray-500">
                แนบแล้ว {{ filledCount }}/{{ slots.length }} รูป
                <template v-if="reasonCount"> · ระบุเหตุผล {{ reasonCount }} ช่อง</template>
            </span>
        </div>
        <p class="mb-3 text-xs text-gray-500">
            ทุกช่องต้องมีรูป หรือระบุเหตุผลว่าทำไมถ่ายไม่ได้ และต้องมีรูปอย่างน้อย 1 รูป
        </p>

        <p v-if="error" class="mb-3 p-2 rounded bg-red-100 text-red-800 text-sm">{{ error }}</p>

        <p v-if="!editable" class="mb-3 text-sm text-orange-700">
            ผลการตรวจนี้ปิดงานแล้ว แก้ไขภาพถ่ายได้เฉพาะผู้ดูแลระบบ
        </p>

        <!-- 2 คอลัมน์ ไม่ใช่ 3 เพราะคอมโพเนนต์นี้อยู่ในคอลัมน์ซ้ายของหน้าให้คะแนน
             ซึ่งกว้างราว 2 ใน 3 ของหน้า ถ้าแบ่ง 3 คอลัมน์รูปจะแคบจนดูไม่ออก
             6 ช่องจึงเรียงเป็น 2 คอลัมน์ 3 แถว -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div v-for="row in rows" :key="row.slot.file_index" class="border rounded p-3">
                <p class="text-sm font-semibold text-navy">{{ row.slot.file_index }}. {{ row.name }}</p>
                <p v-if="row.hint" class="text-xs text-gray-500 mb-2">{{ row.hint }}</p>
                <p v-if="row.oldTitle" class="text-xs text-gray-500 mb-2">ชื่อรูปเดิม: {{ row.oldTitle }}</p>

                <div class="border rounded h-56 lg:h-64 bg-gray-50 flex items-center justify-center overflow-hidden">
                    <!-- รูปถูกเสิร์ฟหลัง requireAuth ต้องใส่ crossorigin ให้เบราว์เซอร์
                         ส่ง cookie ไปด้วย ไม่งั้นตอน dev (คนละพอร์ต) จะได้ 401 -->
                    <img v-if="row.slot.file_path" :src="imageUrl(row.slot.file_path)" :alt="row.name"
                        crossorigin="use-credentials" class="max-h-full max-w-full object-contain" />
                    <span v-else class="text-sm text-gray-400">ไม่มีภาพ</span>
                </div>

                <div class="flex gap-2 mt-2">
                    <!-- รับ HEIC/HEIF ด้วย เพราะคนที่ใช้ iPhone ไม่รู้ว่ารูปของตัวเองเป็นชนิดนี้
                         เซิร์ฟเวอร์แปลงเป็น JPEG ให้ตอนบันทึก (services/imageConvert.js)
                         ต้องใส่ทั้ง mimetype และนามสกุล เพราะบางเครื่องไม่รู้จัก mimetype ของ heic -->
                    <input :ref="`fileInput${row.slot.file_index}`" type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                        class="hidden" @change="onFileChange($event, row.slot)" />

                    <button type="button" :disabled="!editable || uploadingIndex === row.slot.file_index"
                        @click="pickFile(row.slot.file_index)"
                        class="flex-1 bg-slate-600 hover:bg-slate-700 disabled:opacity-50 text-white rounded px-3 py-1.5 text-xs">
                        {{ uploadingIndex === row.slot.file_index
                            ? "กำลังอัปโหลด..."
                            : row.slot.file_path ? "เปลี่ยนรูป" : "อัปโหลดรูป" }}
                    </button>

                    <button v-if="row.slot.file_path" type="button" :disabled="!editable" @click="removePhoto(row)"
                        class="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded px-3 py-1.5 text-xs">
                        ลบ
                    </button>
                </div>

                <!-- ไม่มีรูป ต้องบอกเหตุผล ซ่อนเมื่อมีรูปแล้ว เพราะใบรายงานแสดงรูปแทนเสมอ -->
                <div v-if="!row.slot.file_path" class="mt-2">
                    <label class="block text-xs text-gray-600 mb-1">
                        ถ้าถ่ายรูปนี้ไม่ได้ ระบุเหตุผล <span class="text-red-600">*</span>
                    </label>
                    <textarea :value="modelValue[row.slot.file_index] || ''" :disabled="!editable"
                        @input="setReason(row.slot.file_index, $event.target.value)" rows="2" maxlength="200"
                        placeholder="เช่น หมายเลขคัสซีถูกบังด้วยแผ่นกันกระแทก"
                        class="bg-mist border border-line text-navy rounded-lg px-2 py-1 w-full text-sm disabled:bg-gray-100 focus:outline-none focus:bg-white focus:border-navy"></textarea>
                </div>
            </div>
        </div>

        <p v-if="missingCount && editable" class="mt-3 text-sm text-orange-700">
            ยังขาดอีก {{ missingCount }} ช่อง (ไม่มีทั้งรูปและเหตุผล)
        </p>

        <p class="mt-3 text-xs text-gray-500">
            รองรับไฟล์ JPG, PNG, WEBP, HEIC ขนาดไม่เกิน 10 MB ต่อรูป ·
            เหตุผลจะถูกบันทึกเมื่อกดบันทึกฉบับร่างหรือส่งผลการตรวจ
        </p>
    </section>
</template>
