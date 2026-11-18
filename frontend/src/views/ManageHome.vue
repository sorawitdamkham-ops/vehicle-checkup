<!--หน้ารวมเมนูจัดการข้อมูล (เฉพาะผู้ดูแลระบบ)-->
<!--เลือกก่อนว่าจะจัดการอะไร แล้วค่อยเข้าหน้านั้น-->
<script>
export default {
    name: "ManageHome",
    computed: {
        cards() {
            return [
                {
                    key: "org",
                    title: "หน่วยงาน",
                    description: "ฝ่าย กอง แผนก และตัวย่อที่ใช้จับคู่ตอนนำเข้าข้อมูล",
                    route: "OrgManage",
                    ready: true,
                },
                {
                    key: "vehicle",
                    title: "ยานพาหนะ",
                    description: "ทะเบียน เลข กฟผ. แบบตรวจ และหน่วยงานที่สังกัด",
                    route: "VehicleManage",
                    ready: true,
                },
                {
                    key: "user",
                    title: "ผู้ใช้งาน",
                    description: "รหัสพนักงาน สิทธิ์การใช้งานรายปี และการรีเซ็ตรหัสผ่าน",
                    route: "UserManage",
                    ready: true,
                },
                {
                    key: "import",
                    title: "นำเข้าข้อมูล",
                    description: "นำเข้ารายการยานพาหนะและผังหน่วยงานจากไฟล์ Excel (รายชื่อผู้ใช้งานประจำปีจะเพิ่มภายหลัง)",
                    route: "ImportData",
                    ready: true,
                },
            ];
        },
    },
    methods: {
        open(card) {
            if (!card.ready) return;
            this.$router.push({ name: card.route });
        },
    },
};
</script>

<template>
    <div class="min-h-screen bg-gray-100">
        <div class="container mx-auto p-4">
            <h1 class="text-navy text-3xl font-bold my-6">จัดการข้อมูล</h1>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button v-for="card in cards" :key="card.key" type="button" :disabled="!card.ready"
                    @click="open(card)"
                    class="text-left bg-white rounded-lg shadow p-5 min-h-[160px] flex flex-col transition"
                    :class="card.ready
                        ? 'hover:shadow-lg hover:ring-2 hover:ring-yellow-500 cursor-pointer'
                        : 'opacity-60 cursor-not-allowed'">
                    <h2 class="font-bold text-xl mb-2 text-navy">{{ card.title }}</h2>
                    <p class="text-sm text-gray-600 flex-1">{{ card.description }}</p>

                    <span class="mt-3 text-xs px-2 py-1 rounded self-start"
                        :class="card.ready ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-200 text-gray-600'">
                        {{ card.ready ? "เปิดใช้งาน" : "ยังไม่เปิดใช้งาน" }}
                    </span>
                </button>
            </div>
        </div>
    </div>
</template>
