<script>
import imageCompression from "browser-image-compression";
import apiConfig from "@/config/apiConfig";
import api from "@/services/api";
import heic2any from "heic2any";

export default {
  data() {
    return {
      // อัพโหลดรูปภาพได้สูงสุด 6 รูป
      uploadedImages: Array(6)
        .fill()
        .map(() => ({ path: null, title: "" })),
      currentStatus: null,
    };
  },
  computed: {
    receivedmachineid() {
      return this.$route.query.machineid;
    },
    receivedinspectionid() {
      return this.$route.query.inspectionid;
    },
    receivedplanid() {
      return this.$route.query.planid;
    },
    buttonText() {
      if (!this.currentStatus || this.currentStatus < 3) {
        return "บันทึกผล";
      }
      return "แก้ไขข้อมูล";
    },
  },
  async mounted() {
    try {
      const response = await api.get(
        `${apiConfig.apiBaseUrl}/file/inspection/${this.receivedinspectionid}`,
      );

      response.data.forEach((file) => {
        const idx = file.file_index - 1;

        if (idx >= 0 && idx < this.uploadedImages.length) {
          this.uploadedImages[
            idx
          ].path = `${apiConfig.apiBaseUrl}/${file.file_path}`;

          this.uploadedImages[idx].title = file.file_title || "";
        }
      });
    } catch (error) {
      console.error("Error fetching images:", error);
    }
  },
  methods: {
    goBack() {
      this.$router.go(-1);
    },
    triggerFileUpload(index) {
      const input = this.$refs[`fileInput${index}`];

      if (Array.isArray(input)) {
        input[0]?.click();
      } else {
        input?.click();
      }
    },

    async saveTitle(index) {
      try {
        const response = await api.put("/file/updatetitle", {
          inspection_id: this.receivedinspectionid,
          file_index: index + 1,
          file_title: this.uploadedImages[index].title,
        });
        this.uploadedImages[index].title = response.data.data.file_title;

        alert("บันทึกข้อความเรียบร้อย");
      } catch (error) {
        console.error("Error saving title:", error);

        alert("เกิดข้อผิดพลาดในการบันทึกข้อความ");
      }
    },
    async handleFileUpload(event, index) {
      const file = event.target.files[0];
      if (!file) {
        console.error("No file selected");
        return;
      }

      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/gif",
        "image/webp",
        "image/heic",
        "image/heif",
      ];

      if (!allowedTypes.includes(file.type)) {
        alert("กรุณาอัพโหลดไฟล์ภาพเท่านั้น");
        return;
      }

      try {
        const options = {
          maxSizeMB: 1,
          maxWidthOrHeight: 1280,
          useWebWorker: true,
        };

        let uploadFile = file;

        if (file.type === "image/heic" || file.type === "image/heif") {
          const convertedBlob = await heic2any({
            blob: file,
            toType: "image/jpeg",
            quality: 0.8,
          });

          uploadFile = new File(
            [convertedBlob],
            file.name.replace(/\.(heic|heif)$/i, ".jpg"),
            {
              type: "image/jpeg",
            },
          );
        }

        const compressedFile = await imageCompression(uploadFile, options);

        const formData = new FormData();
        formData.append("file", compressedFile, file.name);
        formData.append("inspection_id", this.receivedinspectionid);
        formData.append("fileindex", index + 1);

        const response = await api.post(`/file/uploads`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        const filePath = response.data.data.file_path;

        this.uploadedImages[index].path = filePath
          ? `${apiConfig.apiBaseUrl}/${filePath}`
          : null;

        this.uploadedImages[index].title =
          response.data.data.file_title || this.uploadedImages[index].title;

        alert("File uploaded successfully!");
      } catch (error) {
        console.error("Error uploading file:", error);
        alert("เกิดข้อผิดพลาดในการอัพโหลดไฟล์");
      }
    },

    async createinspection() {
      const planid = this.receivedplanid;

      // update status=3 หรือก็คือบันทึกผล
      try {
        await this.updateStatus(planid, 3);

        this.$router.push({
          name: "Sign",
        });
      } catch (error) {
        console.error("Error updating status:", error);
      }
    },
    async updateStatus(planid, statusid) {
      try {
        const response = await api.put(`/plan/updatestatus/${planid}`, {
          statusid,
        });
      } catch (error) {
        throw new Error("Failed to update the status in the database");
      }
    },
  },
};
</script>

<style scoped>
.cursor-pointer {
  cursor: pointer;
}
</style>


<template>
  <div class="min-h-screen bg-gray-100">
    <div class="container mx-auto p-4">
      <div class="p-4 bg-white">
        <div class="text-left">
          <button
            @click="goBack"
            class="bg-blue-500 hover:bg-blue-600 text-white py-2 px-4 rounded-lg"
          >
            ย้อนกลับ
          </button>
        </div>

        <h2 class="text-green-800 text-2xl font-bold mb-6">
          บันทึกภาพถ่ายเครื่องจักรกล {{ receivedmachineid }}
        </h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            v-for="(image, index) in uploadedImages"
            :key="index"
            class="border-2 border-slate-600 p-4 rounded"
          >
            <div class="mb-2">
              <input
                type="text"
                v-model="image.title"
                placeholder="ระบุรายละเอียดของรูป"
                class="border p-2 rounded w-full"
              />
            </div>
            <div class="flex justify-center gap-2 mt-2">
              <button
                @click="saveTitle(index)"
                class="px-3 py-1.5 rounded-md bg-slate-600 hover:bg-slate-700 text-white text-xs font-medium shadow-sm hover:shadow-md transition-all duration-200"
              >
                บันทึกข้อความ
              </button>
              <button
                @click="triggerFileUpload(index)"
                class="px-3 py-1.5 rounded-md bg-slate-600 hover:bg-slate-700 text-white text-xs font-medium shadow-sm hover:shadow-md transition-all duration-200"
              >
                {{ image.path ? "เปลี่ยนรูป" : "อัปโหลดรูป" }}
              </button>
            </div>

            <input
              type="file"
              :ref="'fileInput' + index"
              class="hidden"
              @change="handleFileUpload($event, index)"
              accept="image/*"
            />

            <!--ส่วนของการแสดงรูปภาพ-->
            <div
              class="border-2 border-slate-600 rounded-lg h-48 bg-gray-50 overflow-hidden gap-2 mt-2"
            >
            <!--หากมีรูปภาพให้แสดงรูปภาพให้ดู และกดเพื่อให้แสดงรูปภาพในแท็บใหม่ได้-->
              <a
                v-if="image.path && image.path.trim() !== ''"
                :href="image.path"
                target="_blank"
                class="w-full h-full flex items-center justify-center"
              >
                <img
                  :src="image.path"
                  class="max-h-full max-w-full object-contain"
                  @error="image.path = null"
                />
              </a>
              <div
                v-else
                class="w-full h-full flex flex-col items-center justify-center text-gray-400"
              >
              <!--กรณียังไม่มีรูปภาพ ให้แสดงเป็นรูปภาพ svg-->
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  class="w-12 h-12 mb-2 opacity-50"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.5"
                    d="M3 16l4-4a3 3 0 014 0l5 5m-1-1l1-1a3 3 0 014 0l1 1M3 8h.01M6 3h12a3 3 0 013 3v12a3 3 0 01-3 3H6a3 3 0 01-3-3V6a3 3 0 013-3z"
                  />
                </svg>

                <span class="text-sm">ไม่มีภาพ</span>
              </div>
            </div>
          </div>
        </div>

        <button
          @click="createinspection"
          class="bg-green-600 text-white px-6 py-2 rounded mt-6"
        >
          {{ buttonText }}
        </button>
      </div>
    </div>
  </div>
</template>

