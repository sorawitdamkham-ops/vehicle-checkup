<!--อยู่ในเมนูสร้างแบบฟอร์ม เอาไว่เลือกหน่วยงานที่จะตรวจสภาพยานพาหนะ-->
<script>
// มีการฝัง baseUrl ในการยิง api ฝังไว้อยู่แล้วใน "api"(จริงๆคือ axios instance แต่ export มาในชื่อ "api")
import api from "@/services/api";

export default {
  data() {
    return {
      // กำหนด array เปล่าเอาไว้เพื่อรอรับ object ข้อมูลที่ backend response กลับมา
      orgs: [],
      selectedOrg: "",
      selectedOrgName: "",
      selectedOrgCostctr: "",
    };
  },
  created() {
    this.fetchOrgs();
  },
  // กำหนดให้การยิง api เขียนไว้ใน method
  methods: {
    async fetchOrgs() {
      try {
        // ดึงรายชื่อหน่วยงานจาก chk_organize โดยตรง (organizeRoute.js)
        const response = await api.get(`/org`);
        // ยัดข้อมูลเข้าอาร์เรย์ orgs
        this.orgs = response.data;
      } catch (error) {
        console.error("Error fetching organization data:", error);
      }
    },
    emitSelectedOrg() {
      const selectedOrg = this.orgs.find(
        (org) => org.costctr === this.selectedOrg,
      );
      if (selectedOrg) {
        this.$emit("org-selected", selectedOrg);
      }
    },
  },
};
</script>


<template>
  <div>
    <!--v-model คือการกำหนดค่าให้กับ input นั้นๆ-->
    <select
      id="orgDropdown"
      v-model="selectedOrg"
      @change="emitSelectedOrg"
      required
    >
      <option value="">--เลือกหน่วยงาน--</option>
      <option v-for="org in orgs" :key="org.costctr" :value="org.costctr">
        {{ org.name }} ({{ org.costctr }})
      </option>
    </select>
  </div>
</template>

