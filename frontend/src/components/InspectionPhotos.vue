<!--ภาพถ่ายประกอบการตรวจสภาพ 6 ช่อง ใช้ในหน้าบันทึกผล (VehicleScoring)-->
<!--ผู้ตรวจตั้งชื่อช่องเอง และไม่บังคับว่าต้องแนบครบ-->
<script>
import Swal from "sweetalert2";
import api from "@/services/api";

export default {
    name: "InspectionPhotos",
    props: {
        inspectionId: { type: [String, Number], required: true },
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
        filledCount() {
            return this.slots.filter((s) => s.file_path).length;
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

        async saveTitle(slot) {
            if (!this.editable) return;

            try {
                await api.put(`/vehicle-inspection/${this.inspectionId}/files/${slot.file_index}`, {
                    file_title: slot.file_title || "",
                });
            } catch (e) {
                this.error = e.response?.data?.message || "บันทึกชื่อรูปไม่สำเร็จ";
            }
        },

        async removePhoto(slot) {
            const confirm = await Swal.fire({
                title: "ลบรูปนี้?",
                text: slot.file_title ? `ช่อง "${slot.file_title}"` : `ช่องที่ ${slot.file_index}`,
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
                    `/vehicle-inspection/${this.inspectionId}/files/${slot.file_index}`,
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
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="font-bold text-lg">ภาพถ่ายประกอบการตรวจ</h2>
            <span class="text-sm text-gray-500">
                แนบแล้ว {{ filledCount }}/{{ slots.length }} รูป
            </span>
        </div>

        <p v-if="error" class="mb-3 p-2 rounded bg-red-100 text-red-800 text-sm">{{ error }}</p>

        <p v-if="!editable" class="mb-3 text-sm text-orange-700">
            ผลการตรวจนี้ปิดงานแล้ว แก้ไขภาพถ่ายได้เฉพาะผู้ดูแลระบบ
        </p>

        <!-- 2 คอลัมน์ ไม่ใช่ 3 เพราะคอมโพเนนต์นี้อยู่ในคอลัมน์ซ้ายของหน้าให้คะแนน
             ซึ่งกว้างราว 2 ใน 3 ของหน้า ถ้าแบ่ง 3 คอลัมน์รูปจะแคบจนดูไม่ออก
             6 ช่องจึงเรียงเป็น 2 คอลัมน์ 3 แถว -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div v-for="slot in slots" :key="slot.file_index" class="border rounded p-3">
                <input v-model="slot.file_title" :disabled="!editable" @change="saveTitle(slot)"
                    :placeholder="`ชื่อรูปที่ ${slot.file_index}`"
                    class="border rounded px-2 py-1 w-full text-sm mb-2 disabled:bg-gray-100" />

                <div class="border rounded h-56 lg:h-64 bg-gray-50 flex items-center justify-center overflow-hidden">
                    <!-- รูปถูกเสิร์ฟหลัง requireAuth ต้องใส่ crossorigin ให้เบราว์เซอร์
                         ส่ง cookie ไปด้วย ไม่งั้นตอน dev (คนละพอร์ต) จะได้ 401 -->
                    <img v-if="slot.file_path" :src="imageUrl(slot.file_path)" :alt="slot.file_title"
                        crossorigin="use-credentials" class="max-h-full max-w-full object-contain" />
                    <span v-else class="text-sm text-gray-400">ไม่มีภาพ</span>
                </div>

                <div class="flex gap-2 mt-2">
                    <!-- รับ HEIC/HEIF ด้วย เพราะคนที่ใช้ iPhone ไม่รู้ว่ารูปของตัวเองเป็นชนิดนี้
                         เซิร์ฟเวอร์แปลงเป็น JPEG ให้ตอนบันทึก (services/imageConvert.js)
                         ต้องใส่ทั้ง mimetype และนามสกุล เพราะบางเครื่องไม่รู้จัก mimetype ของ heic -->
                    <input :ref="`fileInput${slot.file_index}`" type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                        class="hidden" @change="onFileChange($event, slot)" />

                    <button type="button" :disabled="!editable || uploadingIndex === slot.file_index"
                        @click="pickFile(slot.file_index)"
                        class="flex-1 bg-slate-600 hover:bg-slate-700 disabled:opacity-50 text-white rounded px-3 py-1.5 text-xs">
                        {{ uploadingIndex === slot.file_index
                            ? "กำลังอัปโหลด..."
                            : slot.file_path ? "เปลี่ยนรูป" : "อัปโหลดรูป" }}
                    </button>

                    <button v-if="slot.file_path" type="button" :disabled="!editable" @click="removePhoto(slot)"
                        class="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded px-3 py-1.5 text-xs">
                        ลบ
                    </button>
                </div>
            </div>
        </div>

        <p class="mt-3 text-xs text-gray-500">
            รองรับไฟล์ JPG, PNG, WEBP, HEIC ขนาดไม่เกิน 10 MB ต่อรูป
            
        </p>
    </section>
</template>
