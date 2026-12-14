<!-- เนื้อหาคู่มือการตรวจ แยกตามหมวด ใช้ร่วมกันทั้งหน้าบันทึกผลและหน้าลงนาม
     ตัวเลขทุกตัวอ่านจากแบบตรวจของยานพาหนะคันนั้น ถ้าแก้เกณฑ์ในฐานข้อมูล คู่มือจะเปลี่ยนตามเอง -->
<script>
const KM_FORMAT = new Intl.NumberFormat("en-US");

// ปัดเศษแบบเดียวกับ services/scoring.js ตัวอย่างในคู่มือจึงตรงกับคะแนนจริง
function scoreOfSection(max, normal, counted) {
    return Math.floor((2 * max * 100 * normal + counted) / (2 * counted)) / 100;
}

export default {
    name: "InspectionGuideContent",
    props: {
        topic: { type: String, required: true },
        template: { type: Object, required: true },
        result: { type: Object, default: null },
    },
    computed: {
        ageMonths() {
            return this.result?.age?.total_months ?? null;
        },
        mileage() {
            return this.result?.mileage?.value ?? null;
        },
        ageRows() {
            return this.bandRows("AGE", this.ageMonths, this.ageBandLabel);
        },
        mileRows() {
            return this.bandRows("MILEAGE", this.mileage, this.mileBandLabel);
        },
        ageMileItem() {
            return this.itemOfType("AGE_MILE");
        },
        torItem() {
            return this.itemOfType("TOR");
        },
        checklistItems() {
            return this.template.items.filter((i) => i.item_type === "CHECKLIST");
        },
        checklistMax() {
            return this.checklistItems.reduce((sum, i) => sum + Number(i.total_score), 0);
        },
        torAgeText() {
            return this.ageText(this.template.form.tor_min_age_months);
        },
        torRequired() {
            return this.result?.tor?.required ?? null;
        },
        // ตัวอย่างใช้หมวดย่อยจริงหมวดแรกของแบบตรวจนี้
        checklistExample() {
            const item = this.checklistItems[0];
            if (!item) return null;

            const fixed = item.subitems.filter((s) => !s.is_other).length;
            const max = Number(item.total_score);

            return {
                name: item.item_name,
                fixed,
                max,
                oneAbnormal: scoreOfSection(max, fixed - 1, fixed),
                withOther: scoreOfSection(max, fixed, fixed + 1),
            };
        },
        summaryRows() {
            const rows = [
                { key: "age", name: "1. อายุหรือระยะทาง", items: [this.ageMileItem] },
                { key: "tor", name: "2. ตรอ./กรมขนส่งทางบก", items: [this.torItem] },
                { key: "checklist", name: "3. ประเมินสภาพโดยหน่วยงานเจ้าของยานพาหนะ", items: this.checklistItems },
            ];

            return rows.map((row) => {
                const scores = row.items.map((i) => this.scoreOfItem(i));
                return {
                    key: row.key,
                    name: row.name,
                    max: row.items.reduce((sum, i) => sum + Number(i.total_score), 0),
                    // ยังมีหมวดที่ไม่ได้คะแนนจะไม่แสดงผลรวมบางส่วน เหมือนแผงสรุปคะแนน
                    score: scores.includes(null) ? null : scores.reduce((sum, s) => sum + s, 0),
                };
            });
        },
        threshold() {
            return this.template.form.unfit_threshold;
        },
        totalMax() {
            return this.summaryRows.reduce((sum, row) => sum + row.max, 0);
        },
        verdictText() {
            const verdict = this.result?.verdict;
            if (!verdict || verdict === "incomplete") return "ยังสรุปผลไม่ได้ เพราะคะแนนยังไม่ครบ";
            return verdict === "unfit" ? "ไม่ควรใช้งานต่อ" : "คะแนนไม่ต่ำกว่าเกณฑ์";
        },
    },
    methods: {
        itemOfType(type) {
            return this.template.items.find((i) => i.item_type === type);
        },
        scoreOfItem(item) {
            const section = this.result?.sections?.find((s) => s.item_id === item.item_id);
            return section ? section.score : null;
        },
        // เงื่อนไขของช่วงต้องตรงกับ bandScoreH ใน services/scoring.js
        bandRows(type, value, labelOf) {
            return this.template.bands
                .filter((b) => b.band_type === type)
                .map((b) => ({
                    key: `${b.band_type}-${b.score}`,
                    label: labelOf(b),
                    score: b.score,
                    current:
                        value !== null &&
                        (b.over_value === null || value > b.over_value) &&
                        (b.up_to_value === null || value <= b.up_to_value),
                }));
        },
        ageText(months) {
            const years = Math.floor(months / 12);
            const rest = months % 12;
            if (!years) return `${rest} เดือน`;
            return rest ? `${years} ปี ${rest} เดือน` : `${years} ปี`;
        },
        ageBandLabel(band) {
            if (band.over_value === null) return `ไม่เกิน ${this.ageText(band.up_to_value)}`;
            if (band.up_to_value === null) return `${this.ageText(band.over_value)} ขึ้นไป`;
            return `${this.ageText(band.over_value)} ถึง ${this.ageText(band.up_to_value)}`;
        },
        // เลขไมล์เป็นจำนวนเต็ม จึงแสดงเลขเริ่มต้นของช่วงตรง ๆ ได้
        mileBandLabel(band) {
            if (band.over_value === null) return `ไม่เกิน ${this.km(band.up_to_value)} กม.`;
            if (band.up_to_value === null) return `ตั้งแต่ ${this.km(band.over_value + 1)} กม. ขึ้นไป`;
            return `${this.km(band.over_value + 1)} ถึง ${this.km(band.up_to_value)} กม.`;
        },
        km(value) {
            return KM_FORMAT.format(value);
        },
        fmt(value) {
            if (value === null || value === undefined) return "-";
            return Number.isInteger(value) ? String(value) : Number(value).toFixed(2);
        },
        rowClass(current) {
            return current ? "bg-gold/20 font-semibold" : "";
        },
    },
};
</script>

<template>
    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) เนื้อหา 13px หัวตาราง 12px แถวตารางเตี้ยลง / จอ PC คงขนาดเดิม -->
    <div class="text-[13px] lg:text-sm text-slate-700 space-y-4 lg:space-y-5">
        <!-- ============ ข้อ 1 อายุหรือระยะทาง ============ -->
        <template v-if="topic === 'age'">
            <div>
                <h3 class="font-bold text-navy mb-1">วิธีคิดคะแนน</h3>
                <ol class="list-decimal pl-5 space-y-1">
                    <li>ดูคะแนนตามอายุยานพาหนะจากตารางที่ 1</li>
                    <li>ดูคะแนนตามระยะทางจากตารางที่ 2</li>
                    <li>นำทั้งสองค่ามาเทียบกัน แล้วใช้ค่าที่ต่ำกว่าเป็นคะแนนของข้อนี้
                        (เต็ม {{ ageMileItem.total_score }} คะแนน)</li>
                </ol>
                <p class="mt-2">ต้องกรอกเลขไมล์ทุกคันก่อนส่งผลการตรวจ</p>
            </div>

            <div v-if="result" class="p-2.5 lg:p-3 rounded-lg bg-mist border border-line">
                <p class="font-bold text-navy mb-1">ยานพาหนะคันนี้</p>
                <!-- ข้อมูลยานพาหนะชิดซ้าย คะแนนชิดขวา อ่านเทียบคะแนนอายุกับระยะทางได้ง่าย -->
                <p v-if="ageMonths === null">อายุ <b>ยังไม่ทราบ</b></p>
                <p v-else class="flex justify-between gap-3">
                    <span>อายุ <b>{{ ageText(ageMonths) }}</b></span>
                    <span class="shrink-0"><b>{{ fmt(result.age.score) }}</b> คะแนน</span>
                </p>
                <p v-if="mileage === null">ระยะทาง <b>ยังไม่ได้กรอก</b></p>
                <p v-else class="flex justify-between gap-3">
                    <span>ระยะทาง <b>{{ km(mileage) }} กม.</b></span>
                    <span class="shrink-0"><b>{{ fmt(result.mileage.score) }}</b> คะแนน</span>
                </p>
                <p class="mt-1 pt-1 border-t border-line flex justify-between gap-3">
                    <span>คะแนนของข้อนี้ (ค่าที่ต่ำกว่า)</span>
                    <span class="shrink-0"><b>{{ fmt(scoreOfItem(ageMileItem)) }}</b> คะแนน</span>
                </p>
            </div>

            <div>
                <h3 class="font-bold text-navy mb-1">ตารางที่ 1 คะแนนตามอายุยานพาหนะ</h3>
                <table class="w-full border border-line">
                    <thead class="bg-blue-200 text-navy border-b-2 text-xs lg:text-sm">
                        <tr>
                            <th class="text-left py-1.5 lg:py-2 px-2.5 lg:px-3">อายุยานพาหนะ</th>
                            <th class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3 w-24">คะแนน</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="row in ageRows" :key="row.key" class="border-t border-line"
                            :class="rowClass(row.current)">
                            <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">{{ row.label }}</td>
                            <td class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3">{{ fmt(row.score) }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div>
                <h3 class="font-bold text-navy mb-1">ตารางที่ 2 คะแนนตามระยะทาง</h3>
                <table class="w-full border border-line">
                    <thead class="bg-blue-200 text-navy border-b-2 text-xs lg:text-sm">
                        <tr>
                            <th class="text-left py-1.5 lg:py-2 px-2.5 lg:px-3">ระยะทาง</th>
                            <th class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3 w-24">คะแนน</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="row in mileRows" :key="row.key" class="border-t border-line"
                            :class="rowClass(row.current)">
                            <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">{{ row.label }}</td>
                            <td class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3">{{ fmt(row.score) }}</td>
                        </tr>
                    </tbody>
                </table>
                <p class="mt-2 text-xs text-slate-500">แถบสีเหลืองคือช่วงของยานพาหนะคันนี้</p>
            </div>
        </template>

        <!-- ============ ข้อ 2 ตรอ. ============ -->
        <template v-else-if="topic === 'tor'">
            <div>
                <h3 class="font-bold text-navy mb-1">วิธีคิดคะแนน</h3>
                <p>ข้อนี้เต็ม {{ torItem.total_score }} คะแนน และแบ่งตามอายุยานพาหนะเป็น 2 กรณี</p>
            </div>

            <table class="w-full border border-line">
                <thead class="bg-blue-200 text-navy border-b-2 text-xs lg:text-sm">
                    <tr>
                        <th class="text-left py-1.5 lg:py-2 px-2.5 lg:px-3 whitespace-nowrap">อายุยานพาหนะ</th>
                        <th class="text-left py-1.5 lg:py-2 px-2.5 lg:px-3">วิธีให้คะแนน</th>
                    </tr>
                </thead>
                <tbody>
                    <tr class="border-t border-line" :class="rowClass(torRequired === true)">
                        <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">เกิน {{ torAgeText }}</td>
                        <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">
                            ต้องตรวจ ตรอ. ผ่านได้ {{ torItem.total_score }} คะแนน ไม่ผ่านได้ 0 คะแนน
                        </td>
                    </tr>
                    <tr class="border-t border-line" :class="rowClass(torRequired === false)">
                        <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">ไม่เกิน {{ torAgeText }}</td>
                        <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">
                            กพน-ห. เป็นผู้ให้คะแนน 0-{{ torItem.total_score }} ตอนอนุมัติ
                        </td>
                    </tr>
                </tbody>
            </table>

            <p v-if="torRequired === null" class="text-orange-700">
                ต้องทราบอายุยานพาหนะก่อน จึงจะรู้ว่ายานพาหนะคันนี้อยู่กรณีไหน
            </p>
            <p v-else class="text-xs text-slate-500">แถบสีเหลืองคือกรณีของยานพาหนะคันนี้</p>

            <p>
                กรณีที่ กพน-ห. เป็นผู้ให้คะแนน ผู้ตรวจส่งผลการตรวจได้เลยโดยไม่ต้องรอคะแนนข้อนี้
            </p>
        </template>

        <!-- ============ ข้อ 3 ตรวจโดยหน่วยงานเจ้าของยานพาหนะ ============ -->
        <template v-else-if="topic === 'checklist'">
            <div>
                <h3 class="font-bold text-navy mb-1">วิธีคิดคะแนน</h3>
                <p>
                    ข้อนี้เต็ม {{ checklistMax }} คะแนน แบ่งเป็น {{ checklistItems.length }} หมวดย่อย
                    แต่ละหมวดคิดคะแนนแยกกัน แล้วนำมารวมกัน
                </p>
                <p class="mt-2 p-2.5 lg:p-3 rounded-lg bg-mist border border-line font-medium text-navy">
                    คะแนนหมวด = คะแนนเต็มของหมวด × จำนวนข้อปกติ ÷ จำนวนข้อที่นับ
                </p>
            </div>

            <div>
                <h3 class="font-bold text-navy mb-1">กติกาการตอบ</h3>
                <ul class="list-disc pl-5 space-y-1">
                    <li>ข้อที่มีดอกจันต้องตอบทุกข้อ</li>
                    <li>ตอบ "ไม่ปกติ" แล้วต้องกรอกหมายเหตุทุกครั้ง</li>
                    <li>คะแนนหมวดจะแสดงเมื่อตอบข้อที่มีดอกจันครบแล้ว</li>
                </ul>
            </div>

            <div>
                <h3 class="font-bold text-navy mb-1">ข้อ "อื่นๆ"</h3>
                <ul class="list-disc pl-5 space-y-1">
                    <li>ใช้เมื่อพบสิ่งผิดปกติที่ไม่มีในรายการ ถ้าไม่พบให้ปล่อยว่างไว้</li>
                    <li>เลือกได้เฉพาะ "ไม่ปกติ" และต้องกรอกหมายเหตุ</li>
                    <li>เมื่อใช้แล้วจะถูกนับเป็นข้อที่ไม่ปกติ 1 ข้อ คะแนนหมวดจึงลดลง</li>
                    <li>ถ้าเลือกผิด กดปุ่ม "ล้าง" เพื่อยกเลิก</li>
                </ul>
            </div>

            <div v-if="checklistExample">
                <h3 class="font-bold text-navy mb-1">ตัวอย่าง</h3>
                <p class="mb-2">
                    หมวด "{{ checklistExample.name }}" เต็ม {{ checklistExample.max }} คะแนน
                    มีข้อที่มีดอกจัน {{ checklistExample.fixed }} ข้อ
                </p>
                <table class="w-full border border-line">
                    <thead class="bg-blue-200 text-navy border-b-2 text-xs lg:text-sm">
                        <tr>
                            <th class="text-left py-1.5 lg:py-2 px-2.5 lg:px-3">กรณี</th>
                            <th class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3 w-24">คะแนน</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr class="border-t border-line">
                            <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">ปกติครบทุกข้อ</td>
                            <td class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3">{{ fmt(checklistExample.max) }}</td>
                        </tr>
                        <tr class="border-t border-line">
                            <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">
                                ไม่ปกติ 1 ข้อ
                                <span class="block text-xs text-slate-500">
                                    {{ checklistExample.max }} × {{ checklistExample.fixed - 1 }}
                                    ÷ {{ checklistExample.fixed }}
                                </span>
                            </td>
                            <td class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3">{{ fmt(checklistExample.oneAbnormal) }}</td>
                        </tr>
                        <tr class="border-t border-line">
                            <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">
                                ปกติครบทุกข้อ แต่เพิ่มข้อ "อื่นๆ"
                                <span class="block text-xs text-slate-500">
                                    {{ checklistExample.max }} × {{ checklistExample.fixed }}
                                    ÷ {{ checklistExample.fixed + 1 }}
                                </span>
                            </td>
                            <td class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3">{{ fmt(checklistExample.withOther) }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <div>
                <h3 class="font-bold text-navy mb-1">คะแนนของยานพาหนะคันนี้</h3>
                <table class="w-full border border-line">
                    <thead class="bg-blue-200 text-navy border-b-2 text-xs lg:text-sm">
                        <tr>
                            <th class="text-left py-1.5 lg:py-2 px-2.5 lg:px-3">หมวดย่อย</th>
                            <th class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3 w-24">คะแนน</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="item in checklistItems" :key="item.item_id" class="border-t border-line">
                            <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">{{ item.item_name }}</td>
                            <td class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3 whitespace-nowrap">
                                {{ fmt(scoreOfItem(item)) }} / {{ item.total_score }}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </template>

        <!-- ============ วิธีสรุปผล ============ -->
        <template v-else>
            <div>
                <h3 class="font-bold text-navy mb-1">คะแนนรวม</h3>
                <p>นำคะแนนทั้ง 3 ข้อมารวมกัน คะแนนรวมเต็ม {{ totalMax }} คะแนน</p>
            </div>

            <table class="w-full border border-line">
                <thead class="bg-blue-200 text-navy border-b-2 text-xs lg:text-sm">
                    <tr>
                        <th class="text-left py-1.5 lg:py-2 px-2.5 lg:px-3">หมวด</th>
                        <th class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3 w-24">คะแนน</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="row in summaryRows" :key="row.key" class="border-t border-line">
                        <td class="py-1.5 lg:py-2 px-2.5 lg:px-3">{{ row.name }}</td>
                        <td class="text-center py-1.5 lg:py-2 px-2.5 lg:px-3 whitespace-nowrap">{{ fmt(row.score) }} / {{ row.max }}</td>
                    </tr>
                </tbody>
            </table>

            <div>
                <h3 class="font-bold text-navy mb-1">เกณฑ์สรุปผล</h3>
                <ul class="list-disc pl-5 space-y-1">
                    <li>คะแนนรวมตั้งแต่ {{ fmt(threshold) }} ขึ้นไป: คะแนนไม่ต่ำกว่าเกณฑ์</li>
                    <li>คะแนนรวมต่ำกว่า {{ fmt(threshold) }}: ไม่ควรใช้งานต่อ</li>
                </ul>
            </div>

            <p class="p-2.5 lg:p-3 rounded-lg bg-mist border border-line">
                ผลของยานพาหนะคันนี้: <b>{{ verdictText }}</b>
            </p>

            <p>
                ถ้ายานพาหนะคันนี้รอ กพน-ห. ให้คะแนนข้อ 2 จะสรุปผลได้หลังจากกรอกคะแนนตอนอนุมัติ
            </p>
            <p>การดัดแปลงยานพาหนะและคำรับรองของผู้ตรวจไม่มีผลต่อคะแนน</p>
        </template>
    </div>
</template>
