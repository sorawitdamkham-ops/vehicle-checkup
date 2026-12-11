<!--หน้า "ลงนาม" -->
<!--งานที่เกี่ยวกับผู้ใช้คนนี้ แบ่งเป็น ถึงคิวฉัน / มีชื่อลงนาม / รออนุมัติ (superadmin) / ลงนามหรืออนุมัติแล้ว-->
<script>
import api from "@/services/api";
import { statusColor, RESULT_COLORS } from "@/utils/statusPalette";
import OrgUnitCell from "@/components/OrgUnitCell.vue";
import TablePager from "@/components/TablePager.vue";
import { tablePaging } from "@/utils/tablePaging";

export default {
    name: "VehicleSignList",
    components: { OrgUnitCell, TablePager },
    mixins: [tablePaging({ rows: "filteredItems", resetOn: ["activeTab", "searchKeyword"] })],
    data() {
        return {
            activeTab: "my_turn",
            items: [],
            counts: { my_turn: 0, to_approve: 0, waiting: 0, signed: 0 },
            searchKeyword: "",
            loading: true,
            error: "",
        };
    },
    computed: {
        isSuperadmin() {
            return this.$store.state.user?.role === "superadmin";
        },
        tabs() {
            const tabs = [
                { key: "my_turn", label: "ถึงคิวฉัน", count: this.counts.my_turn },
                { key: "waiting", label: "มีชื่อลงนาม", count: this.counts.waiting },
            ];
            // งานรออนุมัติมีเฉพาะ superadmin
            if (this.isSuperadmin) {
                tabs.push({ key: "to_approve", label: "รออนุมัติ", count: this.counts.to_approve });
            }
            tabs.push({ key: "signed", label: "ลงนาม/อนุมัติแล้ว", count: this.counts.signed });
            return tabs;
        },
        filteredItems() {
            let rows = this.items.filter((i) => i.bucket === this.activeTab);

            const keyword = this.searchKeyword.trim().toLowerCase();
            if (keyword) {
                rows = rows.filter((i) => {
                    const v = i.vehicle || {};
                    // owner มีทั้งหน่วยงานจริงและฝ่าย ทั้งตัวย่อและชื่อเต็ม
                    return [v.plate_no, v.brand, v.model, ...Object.values(i.owner || {})]
                        .map((x) => String(x || "").toLowerCase())
                        .some((x) => x.includes(keyword));
                });
            }

            return rows;
        },
    },
    created() {
        this.load();
    },
    methods: {
        statusColor,

        // ป้ายสถานะแบบเม็ดยาในการ์ดมือถือ: พื้นอ่อน (สีสถานะโปร่ง 12%) ขอบจาง ตัวอักษรกรมท่า
        pillStyle(statusid) {
            const c = statusColor(statusid);
            return { backgroundColor: c + "1f", borderColor: c + "66" };
        },

        // คะแนนในการ์ด: เขียว = ผ่าน แดง = ต่ำกว่าเกณฑ์ ยังไม่มีผล = กรมท่า
        scoreStyle(item) {
            if (item.is_unfit === 1) return { color: RESULT_COLORS.fail };
            if (item.is_unfit === 0) return { color: RESULT_COLORS.pass };
            return { color: "#0b2a5b" };
        },

        // สีของปุ่มแท็บ ใช้กฎเดียวกับปุ่มหมวดในหน้า SaveData เพื่อให้ทั้งเว็บเป็นภาษาเดียวกัน
        // แท็บที่เลือกอยู่: พื้นกรมเข้ม ตัวอักษรทอง / แท็บอื่น: พื้นฟ้าอ่อน ตัวอักษรกรม
        tabClass(key) {
            // shrink-0 + nowrap: มือถือแท็บอยู่แถวเดียวเลื่อนได้ / ขนาดเท่าหน้าบันทึกข้อมูล (12px จนถึงแท็บเล็ต)
            const base = "shrink-0 whitespace-nowrap px-3 py-1.5 lg:py-2 rounded-lg text-xs lg:text-base font-medium transition-colors ";
            return this.activeTab === key
                ? base + "bg-navy text-gold shadow-sm"
                : base + "bg-blue-200 text-navy hover:bg-blue-300";
        },

        async load() {
            this.loading = true;
            try {
                const res = await api.get("/vehicle-inspection/pending-signatures");
                this.items = res.data.items || [];
                this.counts = res.data.counts;
                this.error = "";

                // เปิดหน้ามาแล้วไม่มีงานที่ถึงคิว ให้เด้งไปแท็บที่มีงานต้องทำก่อน
                if (this.counts.my_turn === 0) {
                    if (this.counts.to_approve > 0) this.activeTab = "to_approve";
                    else if (this.counts.waiting > 0) this.activeTab = "waiting";
                }
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดรายการลงนามไม่สำเร็จ";
                this.items = [];
            } finally {
                this.loading = false;
            }
        },

        openSign(item) {
            this.$router.push({
                name: "VehicleSign",
                query: { inspectionid: item.inspection_id, year: item.year },
            });
        },

        thaiDate(ymd) {
            if (!ymd) return "-";
            const [y, m, d] = ymd.split("-").map(Number);
            return new Date(y, m - 1, d).toLocaleDateString("th-TH", {
                day: "2-digit",
                month: "2-digit",
                year: "2-digit",
            });
        },
        fmt(n) {
            return n === null || n === undefined ? "-" : Number(n).toFixed(2).replace(/\.00$/, "");
        },
        // บทบาทของผู้ใช้คนนี้ในงานนั้น
        roleText(item) {
            if (item.my_role === "legacy") return `ลงนามคนที่ ${item.my_order} (แบบเดิม)`;
            if (item.my_role === "sign") return "ผู้ลงนาม";
            if (item.my_role === "approve") return "ผู้อนุมัติ";
            return `ผู้อนุมัติ (อนุมัติแล้ว ${item.approvals_done}/${item.approvals_required})`;
        },
        actionText(item) {
            if (item.bucket === "my_turn") return "ลงนาม";
            if (item.bucket === "to_approve") return "อนุมัติ";
            return "ดูรายละเอียด";
        },
    },
};
</script>

<template>
    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษร 13px หัวข้อ 16px แท็บ 12px เท่าหน้าบันทึกข้อมูล จอ PC ขนาดเดิม -->
    <div class="min-h-screen bg-mist text-[13px] lg:text-base">
        <div class="container mx-auto p-4">
            <div class="bg-white border border-line rounded-xl shadow-sm my-6 overflow-hidden">
                <div class="h-1"></div>
                <div class="p-4">
                <h1 class="text-navy text-base lg:text-3xl font-bold mb-4">ลงนามผลการตรวจสภาพยานพาหนะ</h1>

                <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-sm">{{ error }}</p>

                <input v-model="searchKeyword" placeholder="ค้นหา (ทะเบียน, ยี่ห้อ, หน่วยงาน, ฝ่าย)"
                    class="text-[13px] lg:text-base bg-mist border border-line text-navy text-center rounded-lg py-1.5 lg:py-2 px-4 mb-4 w-full md:w-80 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />

                <!-- มือถือ: แท็บแถวเดียวเลื่อนซ้ายขวาได้ / แท็บเล็ตขึ้นไปตัดบรรทัดตามปกติ -->
                <div ref="listTop" class="scroll-mt-20 flex flex-nowrap md:flex-wrap gap-2 mb-4 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
                    <button v-for="tab in tabs" :key="tab.key" @click="activeTab = tab.key" :class="tabClass(tab.key)">
                        {{ tab.label }}
                        <!-- ป้ายจำนวนเป็นพื้นขาวตัวอักษรกรม ใช้ได้ทั้งบนพื้นกรมและพื้นฟ้าอ่อน
                             จึงไม่ต้องสลับสีป้ายตามแท็บที่เลือก -->
                        <span v-if="tab.count" class="ml-1 bg-white text-navy font-semibold rounded-full px-2 text-xs">
                            {{ tab.count }}
                        </span>
                    </button>
                </div>

                <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดทีละงานแทนตาราง (แบบเดียวกับหน้าบันทึกข้อมูล) ──
                     ปุ่มทอง = ถึงคิวเรา (ลงนาม/อนุมัติ) / ปุ่มขอบ = ดูรายละเอียด แยกให้เห็นว่างานไหนต้องทำ -->
                <div class="md:hidden">
                    <p v-if="loading" class="text-center py-6 text-slate-500">กำลังโหลดข้อมูล...</p>
                    <p v-else-if="filteredItems.length === 0" class="text-center py-6 text-slate-500">ไม่มีรายการในกลุ่มนี้</p>

                    <ul v-else class="space-y-3">
                        <!-- การ์ด 3 ชั้นแบบเดียวกับหน้าบันทึกข้อมูล: หัว / เนื้อหา (ป้าย + ค่า) / ปุ่ม
                             คะแนนสีเขียว = ผ่าน สีแดง = ต่ำกว่าเกณฑ์ -->
                        <li v-for="item in pagedRows" :key="'card-' + item.inspection_id"
                            class="border border-line rounded-xl bg-white text-left overflow-hidden">
                            <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                                <p class="text-sm font-semibold text-navy leading-snug">
                                    {{ item.vehicle?.plate_no || "-" }}
                                    <span class="text-xs font-normal text-slate-500">{{ item.vehicle?.plate_province }}</span>
                                </p>
                                <span class="inline-flex items-center gap-1.5 shrink-0 rounded-full border px-2 py-0.5 text-xs text-navy whitespace-nowrap"
                                    :style="pillStyle(item.statusid)">
                                    <span :style="{ backgroundColor: statusColor(item.statusid) }" class="w-2 h-2 rounded-full"></span>
                                    {{ item.status_name || "-" }}
                                </span>
                            </div>

                            <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1 items-center">
                                <span class="text-xs text-slate-500">ยี่ห้อ/รุ่น :</span>
                                <span class="text-navy">{{ [item.vehicle?.brand, item.vehicle?.model].filter(Boolean).join(" ") || "-" }}</span>
                                <span class="text-xs text-slate-500">หน่วยงานเจ้าของ :</span>
                                <OrgUnitCell class="text-navy" :owner="item.owner" inline />
                                <span class="text-xs text-slate-500">วันที่ตรวจ :</span>
                                <span class="text-navy">{{ thaiDate(item.inspection_date) }}</span>
                                <span class="text-xs text-slate-500">คะแนน :</span>
                                <span class="font-semibold" :style="scoreStyle(item)">
                                    {{ fmt(item.summary_score) }}
                                    <span v-if="item.is_unfit === 1" class="text-xs font-normal">(ต่ำกว่าเกณฑ์)</span>
                                </span>
                                <span class="text-xs text-slate-500">บทบาทของฉัน :</span>
                                <span class="text-navy">{{ roleText(item) }}</span>
                            </div>

                            <div class="border-t border-line px-3 py-2.5">
                                <button type="button" @click="openSign(item)"
                                    class="w-full min-h-[36px] px-3 rounded-lg transition-colors" :class="item.is_my_turn
                                        ? 'bg-gold hover:bg-gold-deep text-navy font-semibold'
                                        : 'border border-navy text-navy font-medium hover:bg-mist'">
                                    {{ actionText(item) }}
                                </button>
                            </div>
                        </li>
                    </ul>
                </div>

                <!-- แท็บเล็ตขึ้นไป (768px+) ใช้ตารางเหมือนเดิม -->
                <div class="hidden md:block overflow-x-auto">
                    <table class="min-w-full bg-white">
                        <thead class="bg-blue-200 text-navy border-b-2">
                            <tr>
                                <th class="text-center py-2">ลำดับ</th>
                                <th class="text-center py-2">ทะเบียน</th>
                                <th class="text-center py-2">ยี่ห้อ / รุ่น</th>
                                <th class="text-center py-2 whitespace-nowrap">หน่วยงานเจ้าของ</th>
                                <th class="text-center py-2">วันที่ตรวจ</th>
                                <th class="text-center py-2">คะแนน</th>
                                <th class="text-center py-2">สถานะ</th>
                                <th class="text-center py-2">บทบาทของฉัน</th>
                                <th class="text-center py-2">การดำเนินการ</th>
                            </tr>
                        </thead>

                        <tbody>
                            <tr v-if="loading">
                                <td colspan="9" class="text-center py-4 text-slate-500">กำลังโหลดข้อมูล...</td>
                            </tr>

                            <tr v-else-if="filteredItems.length === 0">
                                <td colspan="9" class="text-center py-4 text-slate-500">ไม่มีรายการในกลุ่มนี้</td>
                            </tr>

                            <tr v-else v-for="(item, index) in pagedRows" :key="item.inspection_id"
                                class="even:bg-mist/40 hover:bg-mist transition-colors">
                                <td class="text-center py-2">{{ pageStart + index + 1 }}</td>
                                <td class="text-center py-2">
                                    {{ item.vehicle?.plate_no || "-" }}
                                    <span class="text-slate-500 text-sm">{{ item.vehicle?.plate_province }}</span>
                                </td>
                                <td class="text-center py-2">
                                    {{ [item.vehicle?.brand, item.vehicle?.model].filter(Boolean).join(" ") || "-" }}
                                </td>
                                <td class="text-center py-2"><OrgUnitCell :owner="item.owner" /></td>
                                <td class="text-center py-2">{{ thaiDate(item.inspection_date) }}</td>
                                <td class="text-center py-2">
                                    {{ fmt(item.summary_score) }}
                                    <span v-if="item.is_unfit === 1" class="text-red-600 text-xs block">
                                        ต่ำกว่าเกณฑ์
                                    </span>
                                </td>
                                <td class="text-center py-2">{{ item.status_name || "-" }}</td>
                                <td class="text-center py-2 text-sm">{{ roleText(item) }}</td>
                                <td class="text-center py-2">
                                    <!-- ปุ่มทองคือปุ่มลงมือทำ ใช้สีเดียวกับปุ่มในตารางหน้าอื่น
                                         ส่วนรายการที่ยังไม่ถึงคิวเป็นปุ่มโปร่ง เพื่อบอกว่ากดได้แต่ไม่ใช่งานของเราตอนนี้ -->
                                    <button @click="openSign(item)"
                                        class="px-4 py-2 rounded-lg transition-colors whitespace-nowrap" :class="item.is_my_turn
                                            ? 'bg-gold hover:bg-gold-deep text-navy font-semibold'
                                            : 'bg-gold hover:bg-gold-deep text-navy font-medium'">
                                        {{ actionText(item) }}
                                    </button>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <TablePager v-if="!loading" :page="page" :page-count="pageCount" :total-rows="rowCount"
                    :page-size="perPage" v-model:size-choice="pageSize" @update:page="goPage" />
                </div>
            </div>
        </div>
    </div>
</template>
