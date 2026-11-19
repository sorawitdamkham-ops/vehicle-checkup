<!--เมนูนำเข้าข้อมูล (เฉพาะผู้ดูแลระบบ) มี 2 แท็บ แต่ละแท็บเป็นคอมโพเนนต์ของตัวเอง
      ยานพาหนะ -> components/VehicleImportPanel.vue  (POST /import/vehicles)
      หน่วยงาน -> components/OrgImportPanel.vue      (POST /import/orgs)
      ผู้ใช้งาน -> components/UserImportPanel.vue     (POST /import/users)
    หน้านี้มีแค่หัวหน้า ปุ่มแท็บ และคำเตือนเรื่องลำดับการนำเข้า-->
<script>
import VehicleImportPanel from "@/components/VehicleImportPanel.vue";
import OrgImportPanel from "@/components/OrgImportPanel.vue";
import UserImportPanel from "@/components/UserImportPanel.vue";

export default {
    name: "ImportData",
    components: { VehicleImportPanel, OrgImportPanel, UserImportPanel },
    data() {
        return {
            // แท็บที่เปิดอยู่: vehicle | org | user
            // ใช้ v-show ทั้งสองแท็บ สลับไปมาแล้วผลการตรวจที่ทำค้างไว้ไม่หาย
            tab: "vehicle",
        };
    },
    methods: {
        // สีปุ่มแท็บใช้กฎเดียวกับหน้าอื่น: แท็บที่เลือก พื้นกรมเข้ม ตัวอักษรทอง
        tabClass(key) {
            const base = "px-4 py-2 rounded-lg text-sm md:text-base font-medium transition-colors ";
            return this.tab === key
                ? base + "bg-navy text-gold shadow-sm"
                : base + "bg-blue-200 text-navy hover:bg-blue-300";
        },
    },
};
</script>

<template>
    <div class="min-h-screen bg-gray-100">
        <div class="container mx-auto p-4 max-w-5xl">
            <div class="flex items-center gap-3 my-6">
                <button type="button" @click="$router.push({ name: 'ManageHome' })"
                    class="bg-white border rounded px-3 py-1.5 text-sm hover:bg-gray-50">
                    &larr; กลับ
                </button>
                <h1 class="text-green-800 text-3xl font-bold">นำเข้าข้อมูล</h1>
            </div>

            <div class="flex flex-wrap gap-2 mb-2">
                <button type="button" :class="tabClass('vehicle')" @click="tab = 'vehicle'">ยานพาหนะ</button>
                <button type="button" :class="tabClass('org')" @click="tab = 'org'">หน่วยงาน</button>
                <button type="button" :class="tabClass('user')" @click="tab = 'user'">ผู้ใช้งาน</button>
            </div>
            <!-- ไฟล์รถอ้างรหัสหน่วยงาน ถ้าหน่วยงานยังไม่มีในระบบ รถคันนั้นจะถูกข้าม -->
            <p class="mb-4 text-xs text-gray-600">
                ให้นำเข้าหน่วยงานก่อนเสมอ เพราะไฟล์ยานพาหนะและไฟล์ผู้ใช้งานอ้างถึงหน่วยงาน
                แถวที่อ้างหน่วยงานที่ยังไม่มีในระบบจะถูกข้าม
            </p>

            <VehicleImportPanel v-show="tab === 'vehicle'" />
            <OrgImportPanel v-show="tab === 'org'" />
            <UserImportPanel v-show="tab === 'user'" />
        </div>
    </div>
</template>
