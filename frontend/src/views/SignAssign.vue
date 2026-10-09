<script>
import Swal from "sweetalert2";
import api from "@/services/api";
import { generatePdf } from "@/utils/pdfGenerator";

export default {
  name: "SignAssign",

  data() {
    return {
      inspectors: [
        {
          order_approve: 1,
          inspector_id: "",
          inspector_name: "",
          inspector_pos: "",
          inspector_tel: "",
          status: 0,
        },
        {
          order_approve: 2,
          inspector_id: "",
          inspector_name: "",
          inspector_pos: "",
          inspector_tel: "",
          status: 0,
        },
        {
          order_approve: 3,
          inspector_id: "",
          inspector_name: "",
          inspector_pos: "",
          inspector_tel: "",
          status: 0,
        },
      ],
      inspectionlist: [],
      currentUser: null,
      loading: false,
      error: null,
    };
  },

  computed: {
    receivedplanid() {
      return this.$route.query.plan_id;
    },
    receivedinspectionid() {
      return this.$route.query.inspection_id;
    },
    displayInspectors() {
      if (this.currentUser?.role === "admin") {
        return this.inspectors;
      }
      return this.inspectors.filter((ins) => ins.order_approve === 3);
    },
  },

  async created() {
    await this.fetchCurrentUser();
    await this.fetchMachineInspection();
    await this.fetchinspectiondata();
  },

  methods: {
    async fetchCurrentUser() {
      try {
        const response = await api.get("/auth/check");
        this.currentUser = response.data;
      } catch (error) {
        console.error("Error fetching current user:", error);
        this.currentUser = null;
      }
    },

    isMySignature(inspector) {
      if (!this.currentUser) return false;
      const loginUserCode = String(
        this.currentUser?.usercode || this.currentUser?.username || "",
      ).replace(/^00/, "");
      const inspectorCode = String(inspector.inspector_id || "").replace(
        /^00/,
        "",
      );
      return loginUserCode && inspectorCode && loginUserCode === inspectorCode;
    },

    // เป็นส่วนสำคัญสำหรับการกำหนดลำดับการลงนาม
    // แต่ละคนถูกกำหนดลำกับไว้ด้วย index ในส่วนนี้จะเรียง 1->2->3 อยู่
    // แต่ลำดับ 1->3->2 จะถูกกำหนดไว้โดยเงื่อนไข if 
    async signInspector(index) {
      const orderApprove = this.inspectors[index].order_approve;
      // เมื่อถึงคิวคนที่ 3 (คนที่ 2 ในการลงนาม)
      if (orderApprove === 3) {
        const inspector1 = this.inspectors[0];
        // ถ้าเซ็นแล้ว -> status=1
        if (Number(inspector1.status) !== 1) {
          Swal.fire(
            "ไม่สามารถลงนามได้",
            `กรุณาให้ผู้ลงนามลำดับที่ 1 (${
              inspector1.inspector_name || "ผู้ตรวจสังกัด อหข. คนที่ 1"
            }) ลงนามให้เรียบร้อยก่อน`,
            "warning",
          );
          return;
        }
      } 
      // เมื่อถึงคิวคนที่ 2 (คนที่ 3 ในการลงนาม)
      else if (orderApprove === 2) {
        const inspector3 = this.inspectors[2];
        if (Number(inspector3.status) !== 1) {
          Swal.fire(
            "ไม่สามารถลงนามได้",
            `กรุณาให้หน่วยงานเจ้าของเครื่องจักรกล (ลำดับที่ 3) ลงนามให้เรียบร้อยก่อน`,
            "warning",
          );
          return;
        }
      }
      if (!this.isMySignature(this.inspectors[index])) {
        Swal.fire(
          "แจ้งเตือน",
          "คุณสามารถลงนามได้เฉพาะชื่อของตนเองเท่านั้น",
          "warning",
        );
        return;
      }

      const recordId = this.inspectors[index].id;
      let statusId = 0;

      switch (orderApprove) {
        case 1:
          statusId = 4;
          break;
        case 2:
          statusId = 6;
          break;
        case 3:
          statusId = 5;
          break;
        default:
          statusId = 0;
      }

      if (!recordId) {
        Swal.fire("แจ้งเตือน", "ไม่พบข้อมูลผู้ลงนาม", "warning");
        return;
      }

      if (!this.isInspectorsComplete()) {
        Swal.fire(
          "แจ้งเตือน",
          "กรุณาระบุผู้ลงนามให้ครบ 3 คนก่อนลงนาม",
          "warning",
        );
        return;
      }

      const result = await Swal.fire({
        title: "ต้องการลงนาม หรือไม่?",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
        confirmButtonText: "ตกลง",
        cancelButtonText: "ยกเลิก",
      });

      if (!result.isConfirmed) return;

      try {
        this.inspectors[index].disabled = true;
        await api.put(`/inspector/update-status/${recordId}`, { status: 1 });
        this.inspectors[index].status = 1;

        await api.put(`/plan/updatestatus/${this.receivedplanid}`, {
          statusid: statusId,
        });

        Swal.fire("ลงนามแล้ว", "", "success").then(() => {
          this.$router.push({ name: "Sign" });
        });
      } catch (error) {
        console.error("Error updating inspector status:", error);
        Swal.fire("เกิดข้อผิดพลาด", "ไม่สามารถลงนามได้", "error");
        this.inspectors[index].disabled = false;
      }
    },

    async fetchMachineInspection() {
      try {
        const response = await api.get(`/plan/find/${this.receivedplanid}`);
        this.inspectionlist = Array.isArray(response.data)
          ? response.data
          : [response.data];
      } catch (error) {
        console.error("Error fetching inspection:", error);
        this.inspectionlist = [];
      }
    },

    getInspectionId(item) {
      return item.inspections?.[0]?.inspection_id || this.receivedinspectionid;
    },

    getInspectionPercent(item) {
      const score = item.inspections?.[0]?.summary_score;
      return score === null || score === undefined || score === ""
        ? "-"
        : `${score}%`;
    },

    isInspectorsComplete() {
      return (
        this.inspectors.length === 3 &&
        this.inspectors.every(
          (item) => item.inspector_id && item.inspector_name,
        )
      );
    },

    getSummaryResult(item) {
      const result = item.inspections?.[0]?.summary_result;
      if (result === "usable") return "ใช้งาน";
      if (result === "repair") return "ชำรุดควรซ่อมก่อนใช้งาน";
      if (result === "unusable") return "ชำรุด";
      return result || "-";
    },

    canGeneratePdf(item) {
      return (
        item.machineid &&
        this.getInspectionId(item) &&
        item.detail?.form?.form_type
      );
    },

    async handleGeneratePdf(machineId, inspectionId, formType) {
      try {
        await generatePdf(machineId, inspectionId, formType);
      } catch (error) {
        Swal.fire("เกิดข้อผิดพลาด", "ไม่สามารถสร้าง PDF ได้", "error");
      }
    },

    async fetchinspectiondata() {
      try {
        const response = await api.get(
          `/inspector/${this.receivedinspectionid}`,
        );
        const newInspectorsData = response.data;
        if (!Array.isArray(newInspectorsData)) return;

        this.inspectors = this.inspectors.map((inspector) => {
          const matchedData = newInspectorsData.find(
            (data) => data.order_approve === inspector.order_approve,
          );
          if (!matchedData) return inspector;
          return {
            ...inspector,
            id: matchedData.id,
            inspector_id: matchedData.inspector_id,
            inspector_name: matchedData.inspector_name,
            inspector_pos: matchedData.inspector_pos,
            inspector_tel: matchedData.inspector_tel,
            status: Number(matchedData.status),
            disabled: Number(matchedData.status) === 1,
          };
        });
      } catch (error) {
        console.error("Error fetching inspector:", error);
      }
    },

    getInspectorName(inspector) {
      return inspector.inspector_name || "-";
    },
    getInspectorPosition(inspector) {
      return inspector.inspector_pos || "-";
    },
    getInspectorTel(inspector) {
      return inspector.inspector_tel || "-";
    },

    async getPersonData(index) {
      const personCode = String(this.inspectors[index].personCode || "").trim();
      if (!personCode) {
        Swal.fire("แจ้งเตือน", "กรุณาระบุรหัสพนักงาน", "warning");
        return;
      }
      this.loading = true;
      try {
        const hrCode = personCode.startsWith("00")
          ? personCode
          : `00${personCode}`;
          // ยิงไปหา personController.js -> chk_apiservice.js เพื่อดึงข้อมูลบุคลากรแบบ manaul
        const response = await api.get(`/person/${hrCode}`);
        if (!response.data?.data?.length) {
          Swal.fire("ไม่พบข้อมูล", "", "warning");
          return;
        }

        const person = response.data.data[0];
        const inspectorData = {
          inspection_id: this.receivedinspectionid,
          order_approve: index + 1,
          inspector_id: personCode,
          inspector_name: person.person_thai_name,
          inspector_pos: person.position_key,
          inspector_tel:
            person.work_location?.[0]?.location?.phone_number || "",
          status: 0,
        };

        let existingInspector = null;
        try {
          const existingResponse = await api.get(
            `/inspector/find/${inspectorData.inspection_id}/${inspectorData.order_approve}`,
          );
          existingInspector = existingResponse.data;
        } catch (err) {
          if (err.response?.status !== 404) throw err;
        }

        if (existingInspector?.id) {
          await api.put(
            `/inspector/update/${existingInspector.id}`,
            inspectorData,
          );
        } else {
          await api.post(`/inspector/create`, inspectorData);
        }
        await this.fetchinspectiondata();
        Swal.fire("บันทึกข้อมูลแล้ว", "", "success");
      } catch (error) {
        Swal.fire("เกิดข้อผิดพลาด", "ไม่สามารถบันทึกข้อมูลได้", "error");
      } finally {
        this.loading = false;
      }
    },

    confirm() {
      this.$router.go(-1);
    },
  },
};
</script>

<style scoped>
.container {
  width: 90%;
  margin: 0 auto;
  font-family: "Arial", sans-serif;
}
.main-table,
.detail-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 20px;
}
.main-table th,
.detail-table th,
.main-table td,
.detail-table td {
  padding: 10px;
  border: 1px solid #ddd;
}
.text-center {
  text-align: center;
}
.btn-signature {
  color: white;
  border: none;
  padding: 5px 10px;
  cursor: pointer;
}
.status {
  padding: 5px;
}
.approved {
  color: green;
  font-weight: bold;
}
.pending {
  color: orange;
}
.btn-signed {
  background-color: #d3d3d3;
  color: white;
  cursor: not-allowed;
}
.btn-pending {
  background-color: #f44336;
  color: white;
  cursor: pointer;
}
</style>

<template>
  <div class="min-h-screen bg-gray-100">
    <NavBar />

    <div class="container mx-auto p-4">
      <div class="bg-white shadow-md rounded my-6 p-4">
        <h1 class="text-green-800 text-3xl font-bold mb-4">
          รายการเครื่องจักรกล
        </h1>

        <div class="overflow-x-auto">
          <table class="main-table">
            <thead class="bg-orange-300 text-white">
              <tr>
                <th>ลำดับ</th>
                <th>หมายเลขเครื่องจักรกล</th>
                <th>หน่วยงาน</th>
                <th>ผลการตรวจสภาพ</th>
                <th>สรุปผลการตรวจสภาพ</th>
                <th>แบบฟอร์ม</th>
              </tr>
            </thead>

            <tbody>
              <tr v-if="inspectionlist.length === 0">
                <td colspan="6" class="text-center text-gray-500">
                  ไม่พบข้อมูล
                </td>
              </tr>

              <tr
                v-for="(item, index) in inspectionlist"
                :key="item.id"
                class="even:bg-gray-100"
              >
                <td class="text-center">{{ index + 1 }}</td>
                <td class="text-center">{{ item.machineid || "-" }}</td>
                <td class="text-center">
                  {{ item.organization?.name || item.detail?.newdept || "-" }}
                </td>
                <td class="text-center">{{ getInspectionPercent(item) }}</td>
                <td class="text-center">{{ getSummaryResult(item) }}</td>
                <td class="text-center">
                  <button
                    v-if="canGeneratePdf(item)"
                    type="button"
                    @click="
                      handleGeneratePdf(
                        item.machineid,
                        getInspectionId(item),
                        item.detail?.form?.form_type,
                      )
                    "
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke-width="1.5"
                      stroke="currentColor"
                      class="size-6 mx-auto"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
                      />
                    </svg>
                  </button>
                  <span v-else>-</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="overflow-x-auto mt-6">
          <table class="detail-table min-w-[1000px]">
            <thead class="bg-orange-300 text-white">
              <tr>
                <th>ผู้ตรวจสภาพเครื่องจักรกล</th>
                <th>ชื่อ - สกุล</th>
                <th>ตำแหน่ง</th>
                <th>โทรศัพท์</th>
                <th>ลายมือชื่อ</th>
                <th>สถานะ</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="(inspector, index) in displayInspectors"
                :key="inspector.order_approve"
                class="even:bg-gray-100"
              >
                <td
                  v-if="
                    currentUser?.role === 'admin' &&
                    Number(inspector.status) !== 1
                  "
                >
                  <div
                    class="flex flex-col items-center justify-center gap-2 text-center my-1"
                  >
                    <span
                      class="inline-block font-semibold px-2.5 py-1 rounded"
                    >
                      {{
                        inspector.order_approve === 1
                          ? "ผู้ตรวจสังกัด อหข. คนที่ 1"
                          : inspector.order_approve === 2
                          ? "ผู้ตรวจสังกัด อหข. คนที่ 2"
                          : "หน่วยงานเจ้าของเครื่องจักรกล"
                      }}
                    </span>
                    <div class="flex items-center justify-center">
                      <input
                        v-model="inspector.personCode"
                        type="text"
                        placeholder="ระบุรหัสพนักงาน"
                        class="border rounded px-2 py-1 text-sm w-36 text-center"
                      />
                      <button
                        type="button"
                        @click="getPersonData(inspector.order_approve - 1)"
                        class="bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded ml-2 text-sm"
                      >
                        บันทึก
                      </button>
                    </div>
                  </div>
                </td>
                <td v-else class="text-center">
                  <div class="text-xs font-semibold text-gray-400 mb-1">
                    {{
                      inspector.order_approve === 1
                        ? "ผู้ตรวจสังกัด อหข. คนที่ 1"
                        : inspector.order_approve === 2
                        ? "ผู้ตรวจสังกัด อหข. คนที่ 2"
                        : "หน่วยงานเจ้าของเครื่องจักรกล"
                    }}
                  </div>
                  <div class="font-medium text-gray-800">
                    {{ inspector.inspector_id || "-" }}
                  </div>
                </td>
                <td class="text-center">{{ getInspectorName(inspector) }}</td>
                <td class="text-center">
                  {{ getInspectorPosition(inspector) }}
                </td>
                <td class="text-center">{{ getInspectorTel(inspector) }}</td>
                <td
                  v-if="inspector.inspector_id || inspector.personData"
                  class="text-center"
                >
                  <button
                    v-if="isMySignature(inspector)"
                    class="btn-signature"
                    @click="signInspector(inspector.order_approve - 1)"
                    :class="
                      Number(inspector.status) === 1
                        ? 'btn-signed'
                        : 'btn-pending'
                    "
                    :disabled="
                      inspector.disabled || Number(inspector.status) === 1
                    "
                  >
                    ลงนาม
                  </button>
                  <span
                    v-else-if="Number(inspector.status) === 1"
                    class="text-green-600 font-bold"
                  >
                    ลงนามแล้ว
                  </span>
                  <span v-else class="text-gray-400"> รอผู้ลงนาม </span>
                </td>
                <td v-else class="text-center">-</td>
                <td
                  v-if="inspector.inspector_id || inspector.personData"
                  class="text-center"
                >
                  <span
                    class="status"
                    :class="
                      Number(inspector.status) === 1 ? 'approved' : 'pending'
                    "
                  >
                    {{
                      Number(inspector.status) === 1 ? "ลงนามแล้ว" : "รอลงนาม"
                    }}
                  </span>
                </td>
                <td v-else class="text-center">-</td>
              </tr>
            </tbody>
          </table>
        </div>

        <button
          @click="confirm"
          class="bg-green-600 text-white px-6 py-2 rounded mt-6"
        >
          ย้อนกลับ
        </button>
      </div>
    </div>

    <Footer />
  </div>
</template>


