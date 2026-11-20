<!--ไฟล์แนบแบบ "โหมดรายการ" ใช้กับรูปจุดที่ดัดแปลง เอกสารแนบ และรูปจุดชำรุด-->
<!--
  ต่างจาก InspectionPhotos.vue ที่เป็นรูปสภาพรถ 6 ช่องตายตัว
    ช่องตายตัว  กล่องเกิดก่อนรูป  วาดกล่องว่างรอไว้ 6 กล่อง อ้างแถวด้วยเลขช่อง
    โหมดรายการ  รูปเกิดก่อนกล่อง  วาดเท่าที่มีไฟล์จริง มีปุ่มเพิ่ม อ้างแถวด้วย id

  ทำเป็นคอมโพเนนต์แยก ไม่ได้ยัดสองโหมดไว้ในตัวเดียว เพราะ InspectionPhotos
  ผูกกับเลขช่องแทบทุกบรรทัด (ref ของ input, ปุ่ม, การวาดกล่องว่าง)
  ถ้าแตกเป็นสองทางในนั้นจะเสี่ยงทำของที่ใช้งานได้อยู่แล้วพัง
  ส่วน endpoint กับตารางยังใช้ร่วมกันทั้งหมด

  จำนวนรูป = จำนวนจุดที่ดัดแปลง ไม่ต้องให้ผู้ใช้กรอกจำนวนก่อน
  เพราะถ้าเก็บจำนวนแยกจะกลายเป็นข้อมูลสองชุดที่ขัดกันเองได้
-->
<script>
import Swal from "sweetalert2";
import api from "@/services/api";

// ค่าที่ต่างกันตามชนิด รวมไว้ที่เดียวเพื่อให้ตัวที่เรียกส่งแค่ kind
const CONFIG = {
    modify_photo: {
        title: "รูปจุดที่ดัดแปลง",
        noun: "รูป",
        addLabel: "เพิ่มรูป",
        required: true,
        preview: true,
        accept: "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif",
        captionPlaceholder: "ดัดแปลงอะไร เช่น ติดตั้งแร็คหลังคา",
        // บังคับคำอธิบายตอนส่งผล (ด่านตรวจอยู่ที่ backend) ไม่งั้นรูปกว้าง ๆ จะดูไม่ออกว่าคือจุดไหน
        captionRequired: true,
        
    },
    modify_doc: {
        title: "เอกสารที่เกี่ยวข้อง",
        noun: "เอกสาร",
        addLabel: "เพิ่มเอกสาร",
        required: false,
        preview: false,
        accept: "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.heic,.heif",
        captionPlaceholder: "คำอธิบายเอกสาร",
        hint: "",
    },
    // แยกจากรูป 6 ช่องหลัก เพื่อให้ 6 ช่องเป็นมาตรฐานเดียวกันทุกคัน
    // แต่ยังมีที่ให้แนบหลักฐานของข้อบกพร่องที่พบ
    defect_photo: {
        title: "รูปจุดชำรุดที่พบ (ถ้ามี)",
        noun: "รูป",
        addLabel: "เพิ่มรูป",
        required: false,
        preview: true,
        accept: "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif",
        captionPlaceholder: "ชำรุดอะไร เช่น กันชนหน้าแตก",
        captionRequired: true,
        hint: "แนบเพิ่มเมื่อพบจุดชำรุด ไม่บังคับ และจะแสดงในหน้าแนบท้ายใบรายงาน",
    },
};

export default {
    name: "InspectionAttachments",
    props: {
        inspectionId: { type: [String, Number], required: true },
        kind: { type: String, required: true },
    },
    emits: ["count-changed"],
    data() {
        return {
            items: [],
            editable: false,
            uploading: false,
            error: "",
        };
    },
    computed: {
        config() {
            return CONFIG[this.kind];
        },
        filledCount() {
            return this.items.filter((i) => i.file_path).length;
        },
        untitledCount() {
            if (!this.config.captionRequired) return 0;
            return this.items.filter((i) => i.file_path && !String(i.file_title || "").trim()).length;
        },
    },
    created() {
        this.load();
    },
    methods: {
        base() {
            return `/vehicle-inspection/${this.inspectionId}/files/kind/${this.kind}`;
        },

        async load() {
            try {
                const res = await api.get(this.base());
                this.items = res.data.items || [];
                this.editable = res.data.editable;
                this.error = "";
                // ให้หน้าแม่รู้จำนวน เพื่อเตือนก่อนกดส่งผลได้
                this.$emit("count-changed", this.filledCount);
            } catch (e) {
                this.error = e.response?.data?.message || `โหลด${this.config.noun}ไม่สำเร็จ`;
            }
        },

        // ไฟล์ถูกเสิร์ฟที่ <api base>/uploads/<ชื่อไฟล์>
        fileUrl(filePath) {
            return `${process.env.VUE_APP_API_BASE_URL}/${filePath}`;
        },

        extOf(filePath) {
            const m = String(filePath || "").match(/\.([a-z0-9]+)$/i);
            return m ? m[1].toUpperCase() : "FILE";
        },

        pickFile() {
            if (!this.editable || this.uploading) return;
            this.$refs.fileInput.click();
        },

        async onFileChange(event) {
            const file = event.target.files[0];
            event.target.value = ""; // เลือกไฟล์เดิมซ้ำได้
            if (!file) return;

            this.uploading = true;
            this.error = "";

            try {
                const formData = new FormData();
                formData.append("file", file);

                // เอกสาร: ตั้งคำกำกับเริ่มต้นจากชื่อไฟล์ที่ผู้ใช้เลือก เพราะชื่อนั้นมีความหมาย
                // (เซิร์ฟเวอร์ตั้งชื่อไฟล์ใหม่เอง ชื่อเดิมจึงหายไปถ้าไม่เก็บไว้ที่นี่)
                // รูป: ไม่ตั้งให้ เพราะชื่ออย่าง IMG_1234 ไม่ได้บอกว่าดัดแปลงอะไร
                if (!this.config.preview) {
                    const name = String(file.name || "").replace(/\.[^.]+$/, "");
                    formData.append("file_title", name.slice(0, 120));
                }

                await api.post(this.base(), formData, {
                    headers: { "Content-Type": "multipart/form-data" },
                });

                await this.load();
            } catch (e) {
                this.error = e.response?.data?.message || `แนบ${this.config.noun}ไม่สำเร็จ`;
            } finally {
                this.uploading = false;
            }
        },

        async saveTitle(item) {
            if (!this.editable) return;

            try {
                await api.put(`${this.base()}/${item.id}`, { file_title: item.file_title || "" });
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "บันทึกคำกำกับไม่สำเร็จ";
            }
        },

        async removeItem(item, position) {
            const confirm = await Swal.fire({
                title: `ลบ${this.config.noun}นี้?`,
                text: item.file_title || `${this.config.noun}ที่ ${position}`,
                icon: "warning",
                showCancelButton: true,
                confirmButtonColor: "#d33",
                cancelButtonColor: "#3085d6",
                confirmButtonText: "ลบ",
                cancelButtonText: "ยกเลิก",
            });

            if (!confirm.isConfirmed) return;

            try {
                await api.delete(`${this.base()}/${item.id}`);
                await this.load();
            } catch (e) {
                this.error = e.response?.data?.message || "ลบไม่สำเร็จ";
            }
        },
    },
};
</script>

<template>
    <section class="border rounded-lg p-3">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 class="font-semibold">
                {{ config.title }}
                <span v-if="config.required" class="text-red-600">*</span>
            </h3>
            <span class="text-xs lg:text-sm text-gray-500">แนบแล้ว {{ filledCount }} รายการ</span>
        </div>

        <p v-if="error" class="mb-2 p-2 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>

        <p v-if="config.required && filledCount === 0" class="mb-2 text-xs lg:text-sm text-orange-700">
            ต้องแนบอย่างน้อย 1 {{ config.noun }} ก่อนส่งผลการตรวจ
        </p>

        <p v-if="untitledCount" class="mb-2 text-xs lg:text-sm text-orange-700">
            ยังไม่ได้ระบุคำอธิบาย {{ untitledCount }} {{ config.noun }} ต้องระบุก่อนส่งผลการตรวจ
        </p>

        <!-- ไม่มีกล่องว่างรอไว้ รายการเกิดขึ้นเมื่อมีไฟล์จริง -->
        <ul v-if="items.length" class="space-y-2">
            <!-- ใช้ flex-wrap แทนการสลับแนวตามขนาดจอ
                 เพราะคอมโพเนนต์นี้อยู่ในคอลัมน์ซ้ายที่กว้างราว 2 ใน 3 ของหน้า
                 จุดตัดของ Tailwind อิงความกว้าง "จอ" ไม่ใช่ความกว้าง "คอลัมน์"
                 จึงดูไม่ออกว่าที่จริงเหลือที่เท่าไร
                 ปล่อยให้ flex-wrap ตัดสินเองจากที่ว่างจริง ช่องคำกำกับจะตกลง
                 บรรทัดใหม่เมื่อเหลือที่ไม่ถึง 12rem โดยไม่ต้องกำหนดจุดตัด -->
            <li v-for="(item, idx) in items" :key="item.id"
                class="flex flex-wrap items-center gap-2 border rounded p-2">
                <!-- เลขที่ผู้ใช้เห็นคือลำดับในรายการ ไม่ใช่ id ในฐานข้อมูล
                     ลบตัวกลางออกแล้วเลขจะเลื่อนต่อเนื่องเอง ไม่มีช่องว่าง -->
                <span class="text-xs text-gray-500 w-6 shrink-0">{{ idx + 1 }}.</span>

                <a v-if="config.preview" :href="fileUrl(item.file_path)" target="_blank" rel="noopener"
                    class="shrink-0 border rounded w-24 h-20 bg-gray-50 flex items-center justify-center overflow-hidden">
                    <!-- รูปถูกเสิร์ฟหลัง requireAuth ต้องใส่ crossorigin ให้เบราว์เซอร์
                         ส่ง cookie ไปด้วย ไม่งั้นตอน dev (คนละพอร์ต) จะได้ 401 -->
                    <img :src="fileUrl(item.file_path)" :alt="item.file_title"
                        crossorigin="use-credentials" class="max-h-full max-w-full object-contain" />
                </a>

                <span v-else
                    class="shrink-0 w-14 text-center text-xs font-semibold bg-slate-100 text-slate-700 rounded px-2 py-1">
                    {{ extOf(item.file_path) }}
                </span>

                <!-- min-w-0 จำเป็น ไม่ใช่ใส่เผื่อ
                     ช่องกรอกใน flex มีความกว้างขั้นต่ำตามเนื้อหาของตัวเอง
                     ถ้าไม่สั่ง min-w-0 มันจะไม่ยอมหดจนดันให้ทั้งแถวล้นกรอบ -->
                <input v-model="item.file_title" :disabled="!editable" @change="saveTitle(item)"
                    :placeholder="config.captionRequired ? `${config.captionPlaceholder} *` : config.captionPlaceholder"
                    :class="config.captionRequired && !String(item.file_title || '').trim()
                        ? 'border-orange-400 bg-orange-50' : ''"
                    class="border rounded px-2 py-1 text-xs lg:text-sm disabled:bg-gray-100 flex-1 min-w-[12rem]" />

                <div class="flex gap-2 shrink-0">
                    <a :href="fileUrl(item.file_path)" target="_blank" rel="noopener"
                        class="bg-slate-600 hover:bg-slate-700 text-white rounded px-3 py-1.5 text-xs">
                        เปิดดู
                    </a>
                    <button type="button" :disabled="!editable" @click="removeItem(item, idx + 1)"
                        class="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded px-3 py-1.5 text-xs">
                        ลบ
                    </button>
                </div>
            </li>
        </ul>

        <p v-else class="text-xs lg:text-sm text-gray-400 py-2">ยังไม่มี{{ config.noun }}</p>

        <input ref="fileInput" type="file" :accept="config.accept" class="hidden" @change="onFileChange" />

        <button type="button" :disabled="!editable || uploading" @click="pickFile"
            class="mt-2 w-full border-2 border-dashed border-gray-300 hover:border-yellow-500 hover:text-yellow-700 disabled:opacity-50 rounded px-4 py-2 text-xs lg:text-sm font-medium">
            {{ uploading ? "กำลังอัปโหลด..." : `+ ${config.addLabel}` }}
        </button> 

        <p class="mt-2 text-xs text-gray-500">{{ config.hint }}</p>
    </section>
</template>
