<!--ภาพถ่ายประกอบการตรวจสภาพ (รถยนต์ 8 / จักรยานยนต์ 6 / รอบเก่า 6 ช่อง) ใช้ในหน้าบันทึกผล (VehicleScoring)-->
<!--
  ชื่อช่องตามแบบตรวจ ชุดที่ล็อกไว้ตอนเริ่มตรวจ (มาจาก getOne, superadmin แก้ได้ที่เมนูเกณฑ์คะแนนและรูปประกอบ)
  ผู้ตรวจไม่ต้องตั้งชื่อรูปเอง จะได้เป็นมาตรฐานเดียวกันทุกคัน

  ตอนส่งผล ช่องบังคับ (required) ต้องมีรูปจริงเท่านั้น ระบุเหตุผลแทนไม่ได้
  ช่องไม่บังคับเว้นว่างได้ (ด่านตรวจอยู่ที่ backend)

  รูปอัปโหลดทันทีที่เลือก ไม่ต้องรอปุ่มบันทึก

  รอบตรวจเดิมที่ผู้ตรวจตั้งชื่อรูปเองไว้ ยังแสดงชื่อเดิมกำกับ
-->
<script>
import Swal, { SWAL_DANGER } from "@/utils/swal";
import api from "@/services/api";

export default {
    name: "InspectionPhotos",
    props: {
        inspectionId: { type: [String, Number], required: true },
        // [{ index, name, hint, required }] ตามประเภทรถ
        slotDefs: { type: Array, default: () => [] },
    },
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
                return {
                    slot,
                    name: def.name || `รูปที่ ${slot.file_index}`,
                    hint: def.hint || "",
                    // ยังโหลดชื่อช่องไม่มา ถือว่าบังคับไว้ก่อน ด่านจริงอยู่ที่ backend
                    required: def.required !== false,
                    oldTitle,
                };
            });
        },
        filledCount() {
            return this.slots.filter((s) => s.file_path).length;
        },
        // นับเฉพาะช่องบังคับที่ยังไม่มีรูป ช่องไม่บังคับเว้นได้
        missingCount() {
            return this.rows.filter((r) => r.required && !r.slot.file_path).length;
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
                // ไม่ส่งชื่อรูป ชื่อช่องมาจาก photo_slots ของ getOne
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
                customClass: SWAL_DANGER,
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
            <h2 class="font-bold text-sm lg:text-lg">
                ภาพถ่ายประกอบการตรวจ <span class="text-red-600">*</span>
            </h2>
            <span class="text-xs lg:text-sm text-gray-500">
                แนบแล้ว {{ filledCount }}/{{ slots.length }} รูป
            </span>
        </div>
        <p class="mb-3 text-xs text-gray-500">
            ช่องที่มี <span class="text-red-600">*</span> ต้องแนบรูปให้ครบก่อนส่งผลการตรวจ
            ช่องที่เขียนว่า "ไม่บังคับ" เว้นว่างได้ถ้ายานพาหนะไม่มีส่วนนั้น
        </p>

        <p v-if="error" class="mb-3 p-2 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>

        <p v-if="!editable" class="mb-3 text-xs lg:text-sm text-orange-700">
            <!-- แก้ไม่ได้มี 2 เหตุ: ปิดงานแล้ว หรือรถอยู่นอกฝ่ายของผู้ใช้ แถบด้านบนของหน้าบอกเหตุผลไว้แล้ว -->
            ภาพถ่ายชุดนี้ดูได้อย่างเดียว แก้ไขไม่ได้
        </p>

        <!-- 2 คอลัมน์ ไม่ใช่ 3 เพราะคอมโพเนนต์นี้อยู่ในคอลัมน์ซ้ายของหน้าให้คะแนน
             ซึ่งกว้างราว 2 ใน 3 ของหน้า ถ้าแบ่ง 3 คอลัมน์รูปจะแคบจนดูไม่ออก
             6 ช่องเรียงเป็น 2 คอลัมน์ 3 แถว / 8 ช่อง 2 คอลัมน์ 4 แถว -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div v-for="row in rows" :key="row.slot.file_index" class="border rounded p-3">
                <p class="text-xs lg:text-sm font-semibold text-navy">
                    {{ row.slot.file_index }}. {{ row.name }}
                    <span v-if="row.required" class="text-red-600">*</span>
                    <span v-else
                        class="ml-1 align-middle text-xs font-normal px-1.5 rounded bg-mist text-navy border border-line">ไม่บังคับ</span>
                </p>
                <p v-if="row.hint" class="text-xs text-gray-500 mb-2">{{ row.hint }}</p>
                <p v-if="row.oldTitle" class="text-xs text-gray-500 mb-2">ชื่อรูปเดิม: {{ row.oldTitle }}</p>

                <div class="border rounded h-56 lg:h-64 bg-gray-50 flex items-center justify-center overflow-hidden">
                    <!-- รูปถูกเสิร์ฟหลัง requireAuth ต้องใส่ crossorigin ให้เบราว์เซอร์
                         ส่ง cookie ไปด้วย ไม่งั้นตอน dev (คนละพอร์ต) จะได้ 401 -->
                    <img v-if="row.slot.file_path" :src="imageUrl(row.slot.file_path)" :alt="row.name"
                        crossorigin="use-credentials" class="max-h-full max-w-full object-contain" />
                    <span v-else class="text-xs lg:text-sm text-gray-400">ไม่มีภาพ</span>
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
            </div>
        </div>

        <p v-if="missingCount && editable" class="mt-3 text-xs lg:text-sm text-orange-700">
            ยังขาดรูปบังคับอีก {{ missingCount }} ช่อง
        </p>

        <p class="mt-3 text-xs text-gray-500">
            รองรับไฟล์ JPG, PNG, WEBP, HEIC ขนาดไม่เกิน 10 MB ต่อรูป ·
            รูปจะบันทึกทันทีที่อัปโหลด
        </p>
    </section>
</template>
