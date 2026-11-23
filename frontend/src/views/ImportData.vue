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
            // มือถือ: ปุ่มเล็ก ไม่ตัดบรรทัด เลื่อนซ้ายขวาในแถวเดียว / PC ขนาดเดิม
            const base = "shrink-0 whitespace-nowrap px-3 py-1.5 lg:px-4 lg:py-2 rounded-lg text-xs lg:text-base font-medium transition-colors ";
            return this.tab === key
                ? base + "bg-navy text-gold shadow-sm"
                : base + "bg-blue-200 text-navy hover:bg-blue-300";
        },
    },
};
</script>

<template>
    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัว 16px หัวขั้น 14px คำอธิบาย 12px / จอ PC คงขนาดเดิม -->
    <div class="min-h-screen bg-mist text-[13px] lg:text-base">
        <div class="container mx-auto p-4 max-w-5xl">
            <div class="flex items-center gap-3 my-3 lg:my-6">
                <button type="button" @click="$router.push({ name: 'ManageHome' })"
                    class="bg-white border border-line text-navy rounded px-3 py-1 lg:py-1.5 text-xs lg:text-sm hover:bg-gray-50">
                    &larr; กลับ
                </button>
                <h1 class="text-navy text-base lg:text-3xl font-bold">นำเข้าข้อมูล</h1>
            </div>

            <div class="flex flex-nowrap md:flex-wrap overflow-x-auto gap-2 mb-2">
                <button type="button" :class="tabClass('vehicle')" @click="tab = 'vehicle'">ยานพาหนะ</button>
                <button type="button" :class="tabClass('org')" @click="tab = 'org'">หน่วยงาน</button>
                <button type="button" :class="tabClass('user')" @click="tab = 'user'">ผู้ใช้งาน</button>
            </div>
            <!-- ไฟล์รถอ้างรหัสหน่วยงาน ถ้าหน่วยงานยังไม่มีในระบบ รถคันนั้นจะถูกข้าม -->
            <p class="mb-3 lg:mb-4 text-xs text-gray-600 text-left md:text-center">
                ให้นำเข้าหน่วยงานก่อนเสมอ เพราะไฟล์ยานพาหนะและไฟล์ผู้ใช้งานอ้างถึงหน่วยงาน
                แถวที่อ้างหน่วยงานที่ยังไม่มีในระบบจะถูกข้าม
            </p>

            <VehicleImportPanel v-show="tab === 'vehicle'" />
            <OrgImportPanel v-show="tab === 'org'" />
            <UserImportPanel v-show="tab === 'user'" />
        </div>
    </div>
</template>
