<!-- ประวัติการตีกลับ การ์ดละ 1 ครั้ง ใช้ในแผงผู้ลงนามของหน้าให้คะแนน (InspectionSigners) และหน้าลงนาม (VehicleSign)
     หัวการ์ด = ครั้งที่ + วันเวลา / เนื้อหา = ผู้ตีกลับ และเหตุผล -->
<script>
export default {
    name: "ReturnHistory",
    props: {
        // [{ round_no, returned_at, returned_by, reason }]
        returns: { type: Array, required: true },
    },
    methods: {
        thaiDateTime(value) {
            if (!value) return "-";
            return new Date(value).toLocaleString("th-TH", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
            });
        },
    },
};
</script>

<template>
    <div class="text-left">
        <p class="text-[13px] lg:text-sm font-semibold text-navy mb-2">ประวัติการตีกลับ</p>
        <ul class="space-y-2 text-[13px] lg:text-sm">
            <li v-for="r in returns" :key="r.round_no"
                class="rounded-lg border border-orange-200 bg-orange-50 overflow-hidden">
                <div class="flex items-center justify-between gap-2 px-3 py-2">
                    <b class="text-navy">ครั้งที่ {{ r.round_no }}</b>
                    <span class="text-xs text-slate-500">{{ thaiDateTime(r.returned_at) }}</span>
                </div>
                <div class="border-t border-orange-200 px-3 py-2 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
                    <span class="text-xs text-slate-500">ผู้ตีกลับ :</span>
                    <span class="text-navy">{{ r.returned_by || "-" }}</span>
                    <span class="text-xs text-slate-500">เหตุผล :</span>
                    <span class="text-navy break-words min-w-0">{{ r.reason || "-" }}</span>
                </div>
            </li>
        </ul>
    </div>
</template>
