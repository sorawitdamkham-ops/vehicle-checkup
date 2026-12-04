<!--หน้ารวมเมนูจัดการข้อมูล (เฉพาะผู้ดูแลระบบ)-->
<!--เลือกก่อนว่าจะจัดการอะไร แล้วค่อยเข้าหน้านั้น-->
<script>
export default {
    name: "ManageHome",
    data() {
        return {
            // ไอคอนเส้นของแต่ละเมนู (ข้อความคงที่ในโค้ด ไม่ได้มาจากผู้ใช้ จึงใช้ v-html ได้)
            icons: {
                org: '<path d="M4 21h16M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M10 7h1M13 7h1M10 11h1M13 11h1M10 15h1M13 15h1"/>',
                vehicle: '<path d="M4 16v-4l2-5h12l2 5v4h-2M8 16h8M6 16H4M4 12h16"/><circle cx="8" cy="16.5" r="1.8"/><circle cx="16" cy="16.5" r="1.8"/>',
                user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.5 3.6-6 8-6s8 2.5 8 6"/>',
                import: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
                criteria: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m8.5 11 1.5 1.5 3-3M8.5 16.5h7"/>',
            },
        };
    },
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
                    description: "นำเข้ารายการยานพาหนะ ผังหน่วยงาน และรายชื่อผู้ใช้งานประจำปีจากไฟล์ Excel",
                    route: "ImportData",
                    ready: true,
                },
                {
                    key: "criteria",
                    title: "เกณฑ์คะแนนและรูปประกอบ",
                    description: "ช่วงคะแนนอายุและเลขไมล์ เกณฑ์ไม่ควรใช้งานต่อ และชื่อรูปประกอบ (รถยนต์ 8 ช่อง / รถจักรยานยนต์ 6 ช่อง) ของแต่ละแบบตรวจ",
                    route: "CriteriaManage",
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
    <!-- มือถือ (ต่ำกว่า 768px): รายการเมนูแบบหน้าตั้งค่าของมือถือ ไอคอนซ้าย ลูกศร › ขวา ให้รู้ว่ากดเข้าไปได้
         แตะแล้วแถวเป็นพื้นฟ้าอ่อน / แท็บเล็ตขึ้นไป: การ์ดเรียงแถวเหมือนเดิม เพิ่มไอคอนกับลูกศร
         ตัวอักษร < 1024px หัว 16px ชื่อเมนู 14px คำอธิบาย 12px / PC ขนาดเดิม -->
    <div class="min-h-screen bg-mist text-[13px] lg:text-base">
        <div class="container mx-auto p-4">
            <h1 class="text-navy text-base lg:text-3xl font-bold my-3 lg:my-6">จัดการข้อมูล</h1>

            <!-- มือถือ -->
            <ul class="md:hidden bg-white border border-line rounded-xl shadow-sm divide-y divide-line overflow-hidden">
                <li v-for="card in cards" :key="'m-' + card.key">
                    <button type="button" :disabled="!card.ready" @click="open(card)"
                        class="w-full flex items-center gap-3 px-3 py-3 text-left transition-colors active:bg-mist disabled:opacity-60">
                        <span class="shrink-0 w-9 h-9 rounded-full bg-navy text-gold flex items-center justify-center">
                            <svg viewBox="0 0 24 24" class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8"
                                stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="icons[card.key]"></svg>
                        </span>
                        <span class="min-w-0 flex-1">
                            <span class="block text-sm font-semibold text-navy">{{ card.title }}</span>
                            <span class="block text-xs text-slate-500 line-clamp-2">{{ card.description }}</span>
                        </span>
                        <span class="shrink-0 text-xl leading-none text-slate-400" aria-hidden="true">›</span>
                    </button>
                </li>
            </ul>

            <!-- แท็บเล็ตขึ้นไป: PC แถวละ 3 การ์ด (5 เมนู = 3 + 2 ไม่เหลือการ์ดเดี่ยวโดด ๆ) -->
            <div class="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                <button v-for="card in cards" :key="card.key" type="button" :disabled="!card.ready"
                    @click="open(card)"
                    class="text-left bg-white border border-line rounded-lg shadow p-5 min-h-[160px] flex flex-col transition"
                    :class="card.ready
                        ? 'hover:shadow-lg hover:ring-2 hover:ring-gold cursor-pointer'
                        : 'opacity-60 cursor-not-allowed'">
                    <span class="w-11 h-11 rounded-full bg-navy text-gold flex items-center justify-center mb-3">
                        <svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8"
                            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="icons[card.key]"></svg>
                    </span>
                    <h2 class="font-bold text-lg lg:text-xl mb-2 text-navy flex items-center justify-between gap-2 w-full">
                        {{ card.title }}
                        <span class="text-2xl leading-none text-slate-400 font-normal" aria-hidden="true">›</span>
                    </h2>
                    <p class="text-sm text-gray-600 flex-1">{{ card.description }}</p>
                </button>
            </div>
        </div>
    </div>
</template>
