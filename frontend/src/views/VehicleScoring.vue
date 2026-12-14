<!-- บันทึกผลการตรวจสภาพยานพาหนะของรอบตรวจ 1 รอบ (เปิดจากหน้า SaveData และ VehicleSign) -->
<script>
import api from "@/services/api";
import InspectionSigners from "@/components/InspectionSigners.vue";
import InspectionPhotos from "@/components/InspectionPhotos.vue";
import InspectionAttachments from "@/components/InspectionAttachments.vue";
import InspectionGuide from "@/components/InspectionGuide.vue";
import BusySpinner from "@/components/BusySpinner.vue";
import OrgUnitCell from "@/components/OrgUnitCell.vue";

function todayYmd() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default {
    name: "VehicleScoring",
    components: { InspectionSigners, InspectionPhotos, InspectionAttachments, InspectionGuide, BusySpinner, OrgUnitCell },
    data() {
        return {
            selectedVehicle: null, // มาจากรอบตรวจที่เปิดอยู่
            vehicleOwner: null, // หน่วยงานและฝ่ายของรถที่ใช้แสดง { unit, org }
            // สีที่ผู้ตรวจยืนยัน เติมจากข้อมูลรถไว้ให้ แก้ได้ถ้ารถทำสีใหม่ (ไม่เปลี่ยนสีในข้อมูลรถ)
            vehicleColor: "",
            template: null,
            inspectionDate: todayYmd(),
            mileage: "",
            ageYears: "",
            ageMonths: "",
            torResult: null,
            torManualScore: "",
            answers: {}, // { [subitem_id]: { result: 1 | 0 | null, remark: "" } }
            result: null, // ผลคำนวณจาก server
            error: "",
            loading: false,
            timer: null,
            seq: 0, // กันคำตอบเก่าที่ตอบกลับช้ามาทับคำตอบใหม่
            // context เมื่อถูกเรียกจากหน้าบันทึกข้อมูล (SaveData) ผ่าน query string
            planInspectionId: "",
            planStatusId: null,
            signersKey: 0,
            editable: true,
            // ฝ่ายเจ้าของรถ เมื่อผู้ใช้อยู่นอกฝ่าย (null = ผู้ใช้ทำได้)
            // แยกจาก editable เพื่อขึ้นแถบแจ้งให้ถูกเรื่อง: นอกฝ่าย กับ ปิดงานแล้ว
            orgLockedOwner: null,
            supportContact: "", // ช่องทางติดต่อจากหลังบ้าน แสดงในแถบปิดงานแล้ว
            saving: false,
            // ปุ่มที่กำลังรอ (draft | submit) ไอคอนหมุนขึ้นเฉพาะปุ่มที่กด
            // ส่งผลใหม่หลังถูกตีกลับ หลังบ้านจะส่งอีเมลถึงผู้ลงนาม ใช้เวลาราว 2 วินาที
            savingMode: null,
            saveMessage: "",
            submitIssues: [],
            // การดัดแปลงรถ ไม่มีผลต่อคะแนน จึงไม่อยู่ใน buildPayload() ที่ใช้คำนวณ
            // null = ยังไม่ตอบ ซึ่งต่างจาก 0 ที่ตอบแล้วว่าไม่มี
            isModified: null,
            modifyNote: "",
            modifyPhotoCount: 0,
            // ชื่อและช่องบังคับของรูปประกอบการตรวจ (รถยนต์ 8 / จักรยานยนต์ 6) มาจากเซิร์ฟเวอร์ตามประเภทรถ
            photoSlots: [],
            // เพดานหมายเหตุมาจากเซิร์ฟเวอร์ ซึ่งเป็นผู้บังคับจริงตอนบันทึก
            remarkMax: 0,
            remarkTotalMax: 0,
            // คำรับรอง เริ่มที่ไม่ติ๊กทุกครั้งที่เปิดหน้า เพราะต้องรับรองข้อมูลชุดที่ส่งจริง
            // ไม่ใช่สืบทอดการติ๊กครั้งก่อนมา
            certified: false,
            certificationText: "",
            certifiedAt: null,
            certifiedName: "",
            guideTopic: null, // คู่มือที่เปิดอยู่: age, tor, checklist, summary หรือ null
        };
    },
    computed: {
        // สีที่ผู้ตรวจกรอกต่างจากสีในข้อมูลรถไหม (ว่างทั้งคู่ถือว่าตรง)
        colorDiffers() {
            if (!this.selectedVehicle) return false;
            return this.vehicleColor.trim() !== String(this.selectedVehicle.color || "").trim() && this.vehicleColor.trim() !== "";
        },
        colorSuggestions() {
            return ["ขาว", "ดำ", "เทา", "บรอนซ์เงิน", "บรอนซ์ทอง", "น้ำตาล", "แดง", "ส้ม", "เหลือง", "เขียว", "ฟ้า", "น้ำเงิน", "ชมพู", "ม่วง"];
        },
        hasFirstUseDate() {
            return !!(this.selectedVehicle && this.selectedVehicle.first_use_date);
        },
        checklistItems() {
            return this.template ? this.template.items.filter((i) => i.item_type === "CHECKLIST") : [];
        },
        // คะแนนเต็มของข้อ 3 รวมทั้ง 4 หมวดย่อย
        // รวมจากเทมเพลตแทนการเขียนเลข 40 ไว้ตรงๆ เพราะถ้าวันหลังมีคนแก้คะแนน
        // รายหมวดในฐานข้อมูล หัวข้อจะตามไปเอง ไม่กลายเป็นตัวเลขที่ไม่ตรงกับของจริง
        checklistTotalScore() {
            return this.checklistItems.reduce((sum, i) => sum + Number(i.total_score || 0), 0);
        },
        // ยุบ 4 หมวดตรวจหน้างานให้เป็นก้อนเดียว
        //
        // มีที่เดียวที่ทำการยุบ แล้วทั้งหัวข้อข้อ 3 และแผงสรุปคะแนนเรียกใช้ตัวนี้
        // ถ้าแยกคำนวณสองที่ วันหลังแก้ที่เดียวแล้วตัวเลขสองจุดจะไม่ตรงกันเงียบ ๆ
        checklistSummary() {
            const empty = { score: null, max: 0, answered: 0, required: 0, incomplete: true };
            if (!this.result) return empty;

            const sections = this.checklistItems.map((i) => this.sectionOf(i.item_id));
            if (!sections.length || sections.some((s) => !s)) return empty;

            const sum = (pick) => sections.reduce((n, s) => n + Number(pick(s) || 0), 0);
            const incomplete = sections.some((s) => s.score === null);

            return {
                // คืน null ถ้ายังมีหมวดใดให้คะแนนไม่ครบ ไม่แสดงผลรวมบางส่วน
                // เพราะเลขอย่าง 20/40 ที่มาจากการตอบแค่ 2 หมวด จะทำให้เข้าใจผิด
                // ว่าคะแนนต่ำ ทั้งที่ยังตรวจไม่เสร็จ
                score: incomplete ? null : sum((s) => s.score),
                max: sum((s) => s.max),
                answered: sum((s) => s.answered),
                required: sum((s) => s.required),
                incomplete,
            };
        },
        // หมายเหตุของข้อที่ไม่ปกติ เรียงตามแบบตรวจ เหมือนที่จะพิมพ์ลงรายงาน
        abnormalRemarks() {
            return this.checklistItems
                .flatMap((item) => item.subitems)
                .map((sub) => this.answers[sub.subitem_id])
                .filter((answer) => answer && answer.result === 0)
                .map((answer) => String(answer.remark || "").trim());
        },
        // นับลูกน้ำคั่นด้วย เพราะรายงานต่อข้อความแบบนี้ ตัวเลขจึงตรงกับที่เซิร์ฟเวอร์ตรวจ
        remarkTotalUsed() {
            return this.abnormalRemarks.join(", ").length;
        },
        remarkTotalPercent() {
            if (!this.remarkTotalMax) return 0;
            return Math.min(100, Math.round((this.remarkTotalUsed / this.remarkTotalMax) * 100));
        },
        remarkTotalOver() {
            return this.remarkTotalUsed > this.remarkTotalMax;
        },
        checklistScoreText() {
            return this.fmt(this.checklistSummary.score);
        },
        // แถวในแผงสรุปคะแนน โดยยุบ 4 หมวดตรวจหน้างานเป็นบรรทัดเดียว
        //
        // ไม่อ้างตำแหน่งใน array (sections[0], [1]) แต่เทียบ item_id กับหมวดตรวจ
        // ที่ได้จากเทมเพลต เพื่อว่าถ้าลำดับหมวดในฐานข้อมูลเปลี่ยน การยุบยังถูกอยู่
        summaryRows() {
            if (!this.result) return [];

            const checklistIds = new Set(this.checklistItems.map((i) => i.item_id));
            const rows = [];
            let collapsedAdded = false;

            this.result.sections.forEach((s) => {
                if (!checklistIds.has(s.item_id)) {
                    rows.push({
                        key: `item-${s.item_id}`,
                        name: s.item_name,
                        score: s.score,
                        max: s.max,
                        pending: s.pending_message,
                    });
                    return;
                }

                // ใส่แถวที่ยุบแล้วไว้ตำแหน่งของหมวดตรวจหมวดแรก ลำดับจึงไม่เพี้ยน
                if (collapsedAdded) return;
                collapsedAdded = true;

                const c = this.checklistSummary;
                rows.push({
                    key: "checklist",
                    name: "ประเมินสภาพยานพาหนะโดยหน่วยงานเจ้าของยานพาหนะ",
                    score: c.score,
                    max: c.max,
                    // รวมความคืบหน้าของทั้ง 4 หมวด ไม่ใช่หยิบข้อความของหมวดใดหมวดหนึ่งมา
                    // ซึ่งจะบอกความจริงแค่เศษเดียวของก้อนที่ยุบไว้
                    pending: c.incomplete ? `ตอบแล้ว ${c.answered}/${c.required} ข้อ` : null,
                });
            });

            return rows;
        },
        torYears() {
            return this.template ? this.template.form.tor_min_age_months / 12 : null;
        },
        currentUser() {
            return this.$store.state.user;
        },
        // คะแนน ตรอ. ของรถที่ยังไม่ถึงเกณฑ์ กรอกได้เฉพาะ กพน-ห. (superadmin)
        canScoreTor() {
            return !!this.currentUser && this.currentUser.role === "superadmin";
        },
        // ตอบว่า "ไม่มี" แต่ยังมีข้อมูลการดัดแปลงค้างอยู่
        //
        // ระบบไม่ลบไฟล์หรือล้างคำอธิบายให้เอง เพราะไม่ควรทำลายสิ่งที่ผู้ใช้กรอกไว้
        // เพราะกดผิดครั้งเดียว สลับกลับมาตอบ "มี" ก็ได้ของเดิมคืน
        // แต่ต้องบอกให้ผู้ใช้รู้ว่าข้อมูลที่ค้างอยู่จะไม่ถูกนำไปใช้
        hasUnusedModifyData() {
            return this.isModified === 0 && (this.modifyPhotoCount > 0 || !!this.modifyNote.trim());
        },
        verdictText() {
            if (!this.result) return "";
            if (this.result.verdict === "incomplete") return "ยังกรอกไม่ครบ";
            return this.result.verdict === "unfit" ? "ไม่ควรใช้ต่อ" : "คะแนนไม่ต่ำกว่าเกณฑ์";
        },
        verdictClass() {
            if (!this.result || this.result.verdict === "incomplete") return "bg-gray-200 text-slate-700";
            return this.result.verdict === "unfit" ? "bg-red-600 text-white" : "bg-green-600 text-white";
        },
        progressPercent() {
            const p = this.result && this.result.progress;
            return p && p.required ? Math.round((p.answered / p.required) * 100) : 0;
        },
    },
    watch: {
        inspectionDate: "schedulePreview",
        mileage: "schedulePreview",
        ageYears: "schedulePreview",
        ageMonths: "schedulePreview",
        torResult: "schedulePreview",
        torManualScore: "schedulePreview",
        answers: { handler: "schedulePreview", deep: true },
    },
    created() {
        this.planInspectionId = this.$route.query.inspectionid || "";

        // หน้านี้ต้องผูกกับรอบตรวจเสมอ ถ้าเปิดมาโดยไม่มีรอบตรวจให้กลับไปเลือกจากหน้ารายการ
        if (!this.planInspectionId) {
            this.$router.replace({ name: "SaveData" });
            return;
        }

        this.loadInspection();
    },
    beforeUnmount() {
        clearTimeout(this.timer);
    },
    methods: {
        // โหลดรอบตรวจ + แบบตรวจ + คำตอบที่เคยบันทึกไว้ มาจาก endpoint เดียว
        async loadInspection() {
            try {
                const res = await api.get(`/vehicle-inspection/${this.planInspectionId}`);
                const data = res.data;

                this.selectedVehicle = data.vehicle;
                this.vehicleOwner = data.owner;
                this.vehicleColor = data.inspection?.color_snapshot ?? data.vehicle.color ?? "";
                this.template = data.template;
                this.planStatusId = data.plan.statusid;
                this.editable = data.editable;
                this.orgLockedOwner = data.org_access && !data.org_access.can_act ? data.org_access.owner : null;
                this.supportContact = data.support_contact || "";

                const ins = data.inspection;
                if (ins.inspection_date) this.inspectionDate = ins.inspection_date;
                this.mileage = ins.mile === null ? "" : ins.mile;
                this.torResult = ins.tor_result === null ? null : Number(ins.tor_result);
                this.torManualScore = ins.tor_manual_score === null ? "" : Number(ins.tor_manual_score);

                if (ins.age_source === "manual") {
                    this.ageYears = ins.age_years === null ? "" : ins.age_years;
                    this.ageMonths = ins.age_months === null ? "" : ins.age_months;
                }

                this.isModified = ins.is_modified === null ? null : Number(ins.is_modified);
                this.modifyNote = ins.modify_note || "";
                this.photoSlots = data.photo_slots || [];

                // ข้อความคำรับรองมาจากเซิร์ฟเวอร์ ไม่เขียนไว้ที่หน้าเว็บ
                // เพื่อให้ข้อความที่ผู้ใช้เห็นเป็นข้อความเดียวกับที่จะถูกบันทึกเป็นหลักฐาน
                this.certificationText = data.certification_text || "";
                this.remarkMax = data.remark_limits.per_item;
                this.remarkTotalMax = data.remark_limits.total;
                this.certifiedAt = ins.certified_at || null;
                this.certifiedName = ins.certified_name || "";
                this.certified = false;

                // คำตอบเดิม: เก็บเฉพาะข้อที่ตอบไว้แล้ว (null = ยังไม่ตอบ)
                const answers = {};
                Object.entries(data.answers || {}).forEach(([subitemId, a]) => {
                    if (a.result !== null) answers[subitemId] = { result: a.result, remark: a.remark || "" };
                });
                this.answers = answers;

                this.result = data.result;
                this.error = "";
            } catch (e) {
                this.error = e.response?.data?.message || "โหลดข้อมูลผลการตรวจไม่สำเร็จ";
            }
        },

        // บันทึกฉบับร่าง (submit=false) หรือส่งผลการตรวจ (submit=true)
        async saveInspection(submit) {
            if (!this.editable) return;

            this.saving = true;
            this.savingMode = submit ? "submit" : "draft";
            this.saveMessage = "";
            this.submitIssues = [];

            try {
                // buildPayload() ใส่ค่าที่ใช้คำนวณคะแนนมาแล้ว ใช้ชุดเดียวกับการคำนวณพรีวิว
                //
                // ฟิลด์ด้านล่างนี้ใส่ตรงนี้ ไม่ใส่ใน buildPayload() โดยตั้งใจ
                // เพราะมันไม่มีผลต่อคะแนน จึงไม่ควรถูกส่งไปที่ /scoring/preview
                // เป็นเส้นแบ่งเดียวกับที่ฝั่ง backend แยกระหว่าง scoring.js กับ save()
                const res = await api.put(`/vehicle-inspection/${this.planInspectionId}`, {
                    ...this.buildPayload(),
                    is_modified: this.isModified,
                    modify_note: this.modifyNote,
                    certified: this.certified,
                    color: this.vehicleColor,
                    submit,
                });

                this.result = res.data.result;
                this.planStatusId = res.data.statusid;
                this.saveMessage = res.data.message;

                // ส่งผลแล้วอยู่หน้าเดิมต่อ เพราะขั้นถัดไปคือกรอกรหัสพนักงานผู้ลงนาม
                // (กดปุ่ม "กลับหน้าบันทึกข้อมูล" ด้านบนเองเมื่อต้องการออก)
                if (submit) {
                    this.planStatusId = res.data.statusid;
                    this.signersKey += 1; // บังคับให้แผงลงนามโหลดใหม่
                    // โหลดใหม่เพื่อแสดงคำรับรองที่เพิ่งถูกบันทึก (ใคร เมื่อไหร่)
                    // และเพื่อให้ช่องติ๊กกลับไปเป็นไม่ติ๊ก เพราะการส่งครั้งถัดไปต้องรับรองใหม่
                    await this.loadInspection();
                }
            } catch (e) {
                const data = e.response?.data || {};
                this.submitIssues = data.issues || [];
                this.error = data.message || "บันทึกผลการตรวจไม่สำเร็จ";
            } finally {
                this.saving = false;
                this.savingMode = null;
            }
        },

        // ลงนาม/ตีกลับแล้ว สถานะกับสิทธิ์แก้ไขเปลี่ยน ต้องโหลดรอบตรวจใหม่
        async onSignersChanged() {
            await this.loadInspection();
        },

        backToSaveData() {
            this.$router.push({
                name: "SaveData",
                query: { year: this.$route.query.year },
            });
        },

        thaiDate(ymd) {
            if (!ymd) return "";
            const [y, m, d] = ymd.split("-").map(Number);
            return new Date(y, m - 1, d).toLocaleDateString("th-TH", { year: "numeric", month: "long", day: "numeric" });
        },
        // เวลาจาก API เป็น UTC ต้องแปลงก่อนแสดง จะตัดข้อความมาแสดงตรงๆ ไม่ได้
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
        schedulePreview() {
            if (!this.selectedVehicle) return;
            clearTimeout(this.timer);
            this.timer = setTimeout(this.runPreview, 250);
        },
        // คอมโพเนนต์ไฟล์แนบรายงานจำนวนกลับมา เพื่อให้หน้านี้เตือนได้ก่อนกดส่ง
        // ตัวบังคับจริงอยู่ที่ backend หน้าเว็บแค่ช่วยให้ผู้ใช้รู้ตัวก่อน
        onModifyPhotoCount(count) {
            this.modifyPhotoCount = count;
        },
        // ใช้กับตอนผู้ใช้เลือกเองเท่านั้น ไม่ใช้ watch เพราะจะไปดึงเคอร์เซอร์
        // ทุกครั้งที่เปิดรอบตรวจที่เคยตอบว่ามีการดัดแปลงไว้แล้ว
        // ต้องรอ nextTick เพราะช่องกรอกอยู่ใน v-if ยังไม่ถูกสร้างตอนที่ค่าเพิ่งเปลี่ยน
        focusModifyNote() {
            this.$nextTick(() => this.$refs.modifyNoteInput?.focus());
        },

        buildPayload() {
            const blank = (v) => (v === "" ? null : v);
            return {
                vehicle_id: this.selectedVehicle?.vehicle_id,
                // ให้พรีวิวใช้เกณฑ์ที่ล็อกไว้ตอนเริ่มตรวจของรอบนี้ ตรงกับคะแนนที่บันทึกจริง
                inspection_id: this.planInspectionId,
                inspection_date: this.inspectionDate,
                mileage: blank(this.mileage),
                age_manual: this.hasFirstUseDate ? null : { years: blank(this.ageYears), months: blank(this.ageMonths) },
                tor_result: this.torResult,
                tor_manual_score: blank(this.torManualScore),
                answers: this.answers,
            };
        },
        async runPreview() {
            if (!this.selectedVehicle) return;
            const mySeq = ++this.seq;
            this.loading = true;
            try {
                const res = await api.post("/scoring/preview", this.buildPayload());
                if (mySeq === this.seq) {
                    this.result = res.data;
                    this.error = "";
                }
            } catch (e) {
                if (mySeq === this.seq) this.error = "คำนวณคะแนนไม่สำเร็จ";
            } finally {
                if (mySeq === this.seq) this.loading = false;
            }
        },
        // ----- คำตอบรายข้อ -----
        answerOf(id) {
            return this.answers[id] || { result: null, remark: "" };
        },
        setAnswer(id, value) {
            this.answers[id] = { ...this.answerOf(id), result: value };
        },
        clearAnswer(id) {
            delete this.answers[id];
        },
        remarkMissing(id) {
            const a = this.answerOf(id);
            return a.result === 0 && !String(a.remark || "").trim();
        },
        remarkLength(id) {
            return String(this.answerOf(id).remark || "").trim().length;
        },
        btnClass(id, value) {
            const base = "px-4 py-1.5 rounded border text-xs lg:text-sm font-medium ";
            if (this.answerOf(id).result === value) {
                return base + (value === 1 ? "bg-green-600 border-green-600 text-white" : "bg-red-600 border-red-600 text-white");
            }
            return base + "bg-white border-gray-300 text-slate-700 hover:bg-gray-100";
        },
        // ----- แสดงผลคะแนน -----
        sectionOf(itemId) {
            return this.result ? this.result.sections.find((s) => s.item_id === itemId) : null;
        },
        sectionScoreText(itemId) {
            const s = this.sectionOf(itemId);
            return s && s.score !== null ? this.fmt(s.score) : "—";
        },
        sectionProgress(itemId) {
            const s = this.sectionOf(itemId);
            return s && s.required !== null ? `ตอบแล้ว ${s.answered}/${s.required} ข้อ` : "";
        },
        fmt(n) {
            if (n === null || n === undefined) return "—";
            return Number(n).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
        },
    },
};
</script>

<template>
    <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษรทั้งหน้า 13px หัวข้อ 14-16px ข้อความรอง 12px จอ PC ขนาดเดิม
         ช่องกรอก/ช่องเลือก 13px เช่นกัน (style ท้ายไฟล์) iPhone ไม่ซูมหน้าเองเพราะ public/index.html ปิดไว้ -->
    <div class="scoring-page min-h-screen bg-mist text-left text-[13px] lg:text-base">
        <div v-if="!editable"
            class="bg-orange-100 border-b border-orange-300 text-orange-900 text-xs lg:text-sm px-4 py-2 text-center">
            <template v-if="orgLockedOwner">
                ยานพาหนะนี้อยู่ในฝ่าย {{ orgLockedOwner }} ดูได้อย่างเดียว แก้ไขได้เฉพาะผู้ใช้ในฝ่ายนั้น
            </template>
            <template v-else>
                ผลการตรวจนี้อนุมัติครบและปิดงานแล้ว ดูได้แต่แก้ไขไม่ได้<template v-if="supportContact"> หากต้องการแก้ไข กรุณาติดต่อ {{ supportContact }}</template>
            </template>
        </div>

        <div class="container mx-auto p-4">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h1 class="text-base lg:text-2xl font-bold text-navy">ให้คะแนนการตรวจสภาพยานพาหนะ</h1>
                <div class="flex items-center gap-3 text-xs lg:text-sm">
                    
                    <button type="button" @click="backToSaveData"
                        class="bg-white border border-line text-navy hover:bg-mist font-medium rounded-lg px-3 py-1.5 text-xs lg:text-base transition-colors">
                        &larr; กลับหน้าบันทึกข้อมูล
                    </button>
                </div>
            </div>
            <p v-if="error" class="mb-4 p-3 rounded bg-red-100 text-red-800 text-xs lg:text-sm">{{ error }}</p>

            <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <!-- ============ ฝั่งซ้าย: กรอกข้อมูล ============ -->
                <div class="lg:col-span-2 space-y-4">
                    <!-- ข้อมูลรถ: ไม่มีเลขหัวข้อ เพราะไม่ใช่หมวดที่ให้คะแนน
                         เลขหัวข้อเริ่มนับที่หมวดแรกที่มีคะแนน (อายุรถและระยะทาง) -->
                    <section class="bg-white border border-line rounded-xl shadow-sm p-4">
                        <h2 class="font-bold text-sm lg:text-lg mb-3">
                            ยานพาหนะที่ตรวจ
                        </h2>
                        <div v-if="selectedVehicle"
                            class="p-3 rounded-lg bg-mist border border-line text-xs lg:text-sm grid grid-cols-1 md:grid-cols-2 gap-1">
                            <div>ทะเบียน: <b>{{ selectedVehicle.plate_no }} {{ selectedVehicle.plate_province }}</b>
                            </div>
                            <div>ยี่ห้อ/รุ่น: <b>{{ selectedVehicle.brand }} {{ selectedVehicle.model }}</b></div>
                            <div>หน่วยงานเจ้าของ: <b><OrgUnitCell :owner="vehicleOwner" inline /></b></div>
                            <div>แบบตรวจ: <b>{{ selectedVehicle.form ? selectedVehicle.form.form_title : "" }}</b></div>
                            <div>
                                วันเริ่มใช้งาน:
                                <b v-if="hasFirstUseDate">{{ thaiDate(selectedVehicle.first_use_date) }}</b>
                                <b v-else class="text-orange-700">ไม่ทราบ</b>
                            </div>
                        </div>

                        <!-- สีที่ผู้ตรวจเห็นจริง เติมจากข้อมูลรถไว้ให้ ถ้ารถทำสีใหม่ให้แก้ตรงนี้
                             สีในข้อมูลรถไม่เปลี่ยน ผู้อนุมัติจะเห็นแถบเตือนและกดอัปเดตเอง -->
                        <label v-if="selectedVehicle" class="mt-3 block max-w-sm">
                            <span class="text-xs lg:text-sm text-slate-600">สียานพาหนะ (ตามที่เห็นจริงตอนตรวจ)</span>
                            <input v-model.trim="vehicleColor" :disabled="!editable" list="scoringColorList" maxlength="50"
                                class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:border-navy disabled:bg-gray-100"
                                placeholder="เช่น ขาว" />
                            <datalist id="scoringColorList">
                                <option v-for="c in colorSuggestions" :key="c" :value="c" />
                            </datalist>
                            <span v-if="colorDiffers" class="mt-1 block text-xs text-orange-700">
                                ต่างจากสีในข้อมูลยานพาหนะ ({{ selectedVehicle.color || "ไม่ได้ระบุ" }})
                                ผู้อนุมัติจะเห็นและอัปเดตข้อมูลยานพาหนะให้
                            </span>
                        </label>
                    </section>

                    <template v-if="selectedVehicle && template">
                        <!-- 1. อายุ / ระยะทาง -->
                        <!-- โครงที่ใช้ร่วมกันทั้งข้อ 1 2 3 คือกล่องใบเดียวที่มีหัวสีเขียว
                             overflow-hidden จำเป็น เพื่อให้มุมโค้งของกล่องตัดแถบหัวให้พอดี
                             ไม่งั้นแถบหัวจะล้นออกไปเป็นมุมเหลี่ยม -->
                        <section class="bg-white border border-line rounded-xl shadow-sm overflow-hidden">
                            <div class="bg-blue-200 text-navy border-b-2 border-navy/20 px-4 py-3">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <h2 class="font-bold text-sm lg:text-lg">
                                            1. อายุหรือระยะทาง
                                        </h2>
                                        <button type="button" @click="guideTopic = 'age'"
                                            class="bg-navy border border-navy text-white hover:bg-navy-deep font-medium rounded-lg px-3 py-1 text-xs lg:text-sm transition-colors">
                                            ดูคู่มือการตรวจ
                                        </button>
                                    </div>
            
                                    <div class="text-base lg:text-xl font-bold">
                                        {{ result ? sectionScoreText(result.sections[0].item_id) : "—" }} / 40
                                    </div>
                                </div>
                            </div>

                            <div class="p-4">
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <label class="block">
                                    <span class="text-xs lg:text-sm text-slate-600">วันที่ตรวจ</span>
                                    <span class="text-red-600 ml-2">*</span>
                                    <input v-model="inspectionDate" type="date"
                                        class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                </label>
                                <label class="block">
                                    <span class="text-xs lg:text-sm text-slate-600">เลขไมล์ (กม.)</span>
                                    <span class="text-red-600 ml-2">*</span>
                                    <input v-model="mileage" type="number" min="0" placeholder="เช่น 96500"
                                        class="mt-1 w-full bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:border-navy focus:ring-2 focus:ring-navy/15" />
                                    <span v-if="editable && mileage === ''" class="block text-xs text-red-600 mt-1">
                                        ต้องกรอกเลขไมล์ก่อนส่งผลการตรวจ
                                    </span>
                                </label>
                            </div>

                            <div class="mt-3 p-3 rounded-lg bg-mist border border-line">
                                <!-- รถที่ทราบวันเริ่มใช้งาน: คำนวณให้ ไม่ต้องกรอก -->
                                <p v-if="hasFirstUseDate" class="text-xs lg:text-sm">
                                    อายุยานพาหนะ :
                                    <b v-if="result && result.age.total_months !== null">{{ result.age.years }} ปี {{
                                        result.age.months }} เดือน</b>
                                    <span v-else class="text-slate-500">—</span>
                                </p>
                                <!-- รถที่ไม่ทราบวันเริ่มใช้งาน: ผู้ตรวจกรอกอายุเอง -->
                                <div v-else>
                                    <p class="text-xs lg:text-sm text-orange-700 mb-2">ไม่ทราบวันเริ่มใช้งานของยานพาหนะคันนี้
                                        กรุณากรอกอายุยานพาหนะเอง</p><span class="text-red-600">*</span>
                                    <div class="flex items-center gap-2 text-xs lg:text-sm">
                                        <input v-model="ageYears" type="number" min="0" max="100" placeholder="ปี"
                                            class="w-24 bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:border-navy" />
                                        <span>ปี</span>
                                        <input v-model="ageMonths" type="number" min="0" max="11" placeholder="เดือน"
                                            class="w-24 bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:border-navy" />
                                        <span>เดือน (0-11)</span>
                                    </div>
                                </div>
                            </div>

                            <p v-if="result" class="mt-3 text-xs lg:text-sm text-slate-700">
                                คะแนนตามอายุ: <b>{{ fmt(result.age.score) }}</b> · คะแนนตามระยะทาง: <b>{{
                                    fmt(result.mileage.score) }}</b>
                                <span class="text-slate-500"> → ใช้ค่าที่น้อยกว่า</span>
                            </p>
                            </div>
                        </section>

                        <!-- 2. ตรอ. -->
                        <section class="bg-white border border-line rounded-xl shadow-sm overflow-hidden">
                            <div class="bg-blue-200 text-navy border-b-2 border-navy/20 px-4 py-3">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <h2 class="font-bold text-sm lg:text-lg">
                                            2. ตรอ./กรมขนส่งทางบก
                                        </h2>
                                        <button type="button" @click="guideTopic = 'tor'"
                                            class="bg-navy border border-navy text-white hover:bg-navy-deep font-medium rounded-lg px-3 py-1 text-xs lg:text-sm transition-colors">
                                            ดูคู่มือการตรวจ
                                        </button>
                                    </div>
                                    <div class="text-base lg:text-xl font-bold">
                                        {{ result ? sectionScoreText(result.sections[1].item_id) : "—" }} / 20
                                    </div>
                                </div>
                            </div>

                            <div class="p-4">
                            <p v-if="!result || result.tor.required === null" class="text-xs lg:text-sm text-slate-500">
                                ต้องทราบอายุยานพาหนะก่อน จึงจะรู้ว่ายานพาหนะคันนี้ต้องตรวจ ตรอ. หรือไม่
                            </p>
                            <div v-else-if="result.tor.required">
                              
                                <div class="flex gap-2">
                                    <button type="button" @click="torResult = 1"
                                        :class="torResult === 1 ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-300 text-slate-700 hover:bg-gray-100'"
                                        class="px-5 py-1.5 rounded border text-xs lg:text-sm font-medium">ผ่าน (20)</button>
                                    <button type="button" @click="torResult = 0"
                                        :class="torResult === 0 ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-gray-300 text-slate-700 hover:bg-gray-100'"
                                        class="px-5 py-1.5 rounded border text-xs lg:text-sm font-medium">ไม่ผ่าน (0)</button>
                                </div>
                            </div>
                            <div v-else>
                                <p class="text-xs lg:text-sm mb-2">
                                    ยานพาหนะยังไม่ถึงเกณฑ์ตรวจ ({{ torYears }} ปี) หน่วยงาน กพน-ห. เป็นผู้ให้คะแนน 0-20
                                </p>

                                <!-- ผู้ตรวจส่งผลได้เลยโดยไม่ต้องกรอกช่องนี้
                                     ผู้ดูแลระบบจะกรอกตอนอนุมัติที่หน้าลงนาม -->
                                <div v-if="!canScoreTor"
                                    class="p-3 rounded bg-orange-50 border border-orange-200 text-xs lg:text-sm text-orange-900">
                                    <b>{{ torManualScore === "" ? "รอ กพน-ห. ให้คะแนน" : "คะแนนที่ กพน-ห. ให้ไว้: " +
                                        torManualScore }}</b>
                                    <p class="text-xs mt-1">
                                        ช่องนี้เฉพาะผู้ดูแลระบบกรอกได้ · ส่งผลการตรวจได้เลยโดยไม่ต้องรอ
                                    </p>
                                </div>

                                <input v-else v-model="torManualScore" type="number" min="0" max="20" step="0.5"
                                    placeholder="0 - 20" class="w-40 bg-mist border border-line text-navy rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:border-navy" />
                            </div>
                            </div>
                        </section>

                        <!-- 3. หมวดตรวจหน้างาน 4 หมวด รวมอยู่ในกล่องใบเดียว
                             หัวสีเขียวคือข้อ 3 ส่วน 3.1-3.4 เป็นหัวข้อย่อยข้างใน
                             คั่นด้วยเส้นบน (border-t) ตั้งแต่หมวดที่สองลงไป
                             เพื่อให้เห็นว่าแยกหมวดกันแต่ยังเป็นก้อนเดียว

                             เลขหมวดย่อยมาจากลำดับใน array ไม่ได้เก็บในฐานข้อมูล
                             ฐานข้อมูลเก็บแค่ชื่อหมวด (item_name) กับลำดับ (sort_order)
                             เพิ่มหมวดที่ 5 ในฐานข้อมูลจะขึ้น 3.5 เองโดยไม่ต้องแก้โค้ด -->
                        <section v-if="checklistItems.length"
                            class="bg-white border border-line rounded-xl shadow-sm overflow-hidden">
                            <div class="bg-blue-200 text-navy border-b-2 border-navy/20 px-4 py-3">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <h2 class="font-bold text-sm lg:text-lg">
                                            3. ประเมินสภาพยานพาหนะโดยหน่วยงานเจ้าของยานพาหนะ
                                        </h2>
                                        <button type="button" @click="guideTopic = 'checklist'"
                                            class="bg-navy border border-navy text-white hover:bg-navy-deep font-medium rounded-lg px-3 py-1 text-xs lg:text-sm transition-colors">
                                            ดูคู่มือการตรวจ
                                        </button>
                                    </div>
                                    <div class="text-base lg:text-xl font-bold">
                                        {{ checklistScoreText }} / {{ checklistTotalScore }}
                                    </div>
                                </div>
                            </div>

                            <!-- หมายเหตุทุกข้อไปรวมอยู่ในกล่องเดียวของรายงาน PDF
                                 เกินแล้วส่งผลไม่ได้ แต่ยังบันทึกฉบับร่างได้ -->
                            <div v-if="abnormalRemarks.length" class="px-4 pt-3">
                                <div class="flex flex-wrap justify-between gap-2 text-xs mb-1"
                                    :class="remarkTotalOver ? 'text-red-600 font-semibold' : 'text-slate-600'">
                                    <span>พื้นที่ในการกรอกข้อบกพร่อง</span>
                                    <span>{{ remarkTotalUsed }}/{{ remarkTotalMax }} ตัวอักษร</span>
                                </div>
                                <div class="w-full h-2 bg-gray-200 rounded">
                                    <div class="h-2 rounded" :class="remarkTotalOver ? 'bg-red-600' : 'bg-navy'"
                                        :style="{ width: remarkTotalPercent + '%' }"></div>
                                </div>
                                <p v-if="remarkTotalOver" class="text-xs text-red-600 mt-1">
                                    ยาวเกินพื้นที่ในรายงาน กรุณาย่อข้อความก่อนส่งผลการตรวจ
                                </p>
                            </div>

                            <div v-for="(item, idx) in checklistItems" :key="item.item_id"
                                class="p-4" :class="idx > 0 ? 'border-t-4 border-gray-100' : ''">
                            <div class="flex items-center justify-between mb-2">
                                <h3 class="font-bold">
                                    3.{{ idx + 1 }} {{ item.item_name }}
                                    
                                </h3>
                                
                                <div class="text-right">
                                    <div class="text-sm lg:text-lg font-bold">{{ sectionScoreText(item.item_id) }} / {{
                                        item.total_score }}</div>
                                    <div class="text-xs text-slate-500">{{ sectionProgress(item.item_id) }}</div>
                                </div>
                            </div>

                            <div v-for="sub in item.subitems" :key="sub.subitem_id" class="border-t py-3">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <span>{{ sub.subitem_name }}</span>

                                        <!-- ดอกจันแดง = ต้องตอบก่อนส่งผล
                                             ข้อ "อื่นๆ" ไม่ติดดอกจัน เพราะไม่บังคับตอบ
                                             (ติ๊กเฉพาะเมื่อพบสิ่งผิดปกติที่ไม่มีในรายการ)
                                             ใช้ธง is_other ตัวเดียวกับที่ใช้ซ่อนปุ่ม "ปกติ"
                                             จึงไม่มีทางที่สองที่จะขัดกันเอง -->
                                        <span v-if="!sub.is_other" class="text-red-600 font-bold ml-2">*</span>

                                        <span v-if="sub.is_other" class="ml-2 text-xs text-slate-500">(กรอกเฉพาะเมื่อพบสิ่งผิดปกติ
                                            ที่ไม่มีในรายการข้างบน)</span>
                                    </div>
                                    <div class="flex items-center gap-2">
                                        <!-- ข้อ "อื่นๆ" ไม่มีปุ่ม "ปกติ" ให้เลือก
                                             เพราะการติ๊กปกติจะเพิ่มทั้งตัวตั้งและตัวหารของสูตรคะแนนหมวด
                                             ทำให้คะแนนสูงขึ้นฟรีๆ โดยไม่ได้ตรวจอะไรเพิ่ม
                                             (backend กรองซ้ำอีกชั้นใน sanitizeAnswers) -->
                                        <button v-if="!sub.is_other" type="button"
                                            @click="setAnswer(sub.subitem_id, 1)"
                                            :class="btnClass(sub.subitem_id, 1)">ปกติ</button>
                                        <button type="button" @click="setAnswer(sub.subitem_id, 0)"
                                            :class="btnClass(sub.subitem_id, 0)">ไม่ปกติ</button>
                                        <button v-if="sub.is_other && answerOf(sub.subitem_id).result !== null"
                                            type="button" @click="clearAnswer(sub.subitem_id)"
                                            class="text-xs text-slate-500 underline">ล้าง</button>
                                    </div>
                                </div>
                                <div v-if="answerOf(sub.subitem_id).result === 0" class="mt-2">
                                    <textarea v-model="answers[sub.subitem_id].remark" rows="2" :maxlength="remarkMax"
                                        placeholder="ระบุว่าไม่ปกติอย่างไร (จำเป็นต้องกรอก)"
                                        class="w-full border rounded px-3 py-2 text-xs lg:text-sm"
                                        :class="remarkMissing(sub.subitem_id) ? 'border-red-500' : 'border-gray-300'"></textarea>
                                    <div class="flex justify-between gap-2 mt-1 text-xs">
                                        <span class="text-red-600">
                                            {{ remarkMissing(sub.subitem_id) ? "กรุณาระบุหมายเหตุ" : "" }}
                                        </span>
                                        <span :class="remarkLength(sub.subitem_id) >= remarkMax ? 'text-red-600' : 'text-slate-500'">
                                            {{ remarkLength(sub.subitem_id) }}/{{ remarkMax }}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            </div>
                        </section>
                    </template>

                <!-- การดัดแปลงรถ: ไม่มีผลต่อคะแนน เป็นข้อมูลบันทึกไว้
                         อยู่ในคอลัมน์ซ้าย เพื่อให้เส้นแบ่งสองฝั่งลากยาวตลอดหน้า
                     ถ้าวางไว้นอกกริดจะกางเต็มความกว้างแล้วกินพื้นที่ใต้คอลัมน์ขวา -->
                <section class="bg-white rounded-lg shadow p-4 mt-4">
                    <div class="flex flex-wrap items-center gap-2 mb-3">
                        <h2 class="font-bold text-sm lg:text-lg">
                            การดัดแปลงยานพาหนะ <span class="text-red-600">*</span>
                        </h2>
                        <span class="text-xs lg:text-sm text-slate-500">(ไม่มีผลต่อคะแนนการตรวจสภาพ)</span>
                    </div>

                    <div class="flex flex-wrap gap-4 mb-3">
                        <label class="flex items-center gap-2 cursor-pointer">
                            <input type="radio" :value="0" v-model="isModified" :disabled="!editable" />
                            <span>ไม่มีการดัดแปลง</span>
                        </label>
                        <label class="flex items-center gap-2 cursor-pointer">
                            <input type="radio" :value="1" v-model="isModified" :disabled="!editable"
                                @change="focusModifyNote" />
                            <span>มีการดัดแปลง</span>
                        </label>
                    </div>

                    <p v-if="isModified === null" class="text-xs lg:text-sm text-orange-700">
                        ต้องเลือกก่อนส่งผลการตรวจ
                    </p>

                    <p v-if="hasUnusedModifyData"
                        class="text-xs lg:text-sm text-orange-700 bg-orange-50 border border-orange-200 rounded p-2">
                        ตอบว่าไม่มีการดัดแปลง แต่ยังมีคำอธิบายหรือไฟล์แนบค้างอยู่
                        ข้อมูลเหล่านั้นจะไม่ถูกนำไปใช้ · ถ้ากดผิด เลือก "มีการดัดแปลง" เพื่อดูของเดิม
                    </p>

                    <!-- เปิดส่วนนี้เมื่อตอบว่ามีการดัดแปลงเท่านั้น -->
                    <div v-if="isModified === 1" class="mt-3 space-y-3">
                        <div>
                            <label class="block text-[13px] lg:text-sm font-semibold mb-1">
                                ดัดแปลงอะไรไป <span class="text-red-600">*</span>
                            </label>
                            <textarea ref="modifyNoteInput" v-model="modifyNote" :disabled="!editable" rows="2" maxlength="512"
                                placeholder="อธิบายการดัดแปลงโดยสรุป"
                                class="bg-mist border border-line text-navy rounded-lg px-2 py-1 w-full text-[13px] lg:text-sm disabled:bg-gray-100 focus:outline-none focus:bg-white focus:border-navy"></textarea>
                        
                        </div>

                        <InspectionAttachments :key="`mp-${signersKey}`" :inspection-id="planInspectionId"
                            kind="modify_photo" @count-changed="onModifyPhotoCount" />

                        <InspectionAttachments :key="`md-${signersKey}`" :inspection-id="planInspectionId"
                            kind="modify_doc" />
                    </div>
                </section>

                <!-- ภาพถ่ายประกอบการตรวจ อยู่ในคอลัมน์ซ้ายเช่นกัน
                     กริดรูปจึงลดเหลือ 2 คอลัมน์ให้พอดีความกว้างที่แคบลง -->
                <InspectionPhotos :key="`photos-${signersKey}`" class="block mt-4"
                    :inspection-id="planInspectionId" :slot-defs="photoSlots" />

                <section class="bg-white rounded-lg shadow p-4 mt-4">
                    <InspectionAttachments :key="`dp-${signersKey}`" :inspection-id="planInspectionId"
                        kind="defect_photo" />
                </section>
                </div>

                <!-- ============ ฝั่งขวา: สรุปคะแนน ============ -->
                <div class="lg:col-span-1">
                    <!-- ยึดขอบบน ไม่ใช่ขอบล่าง
                         sticky ที่ยึด bottom ทำงานตอนเลื่อน "ขึ้น" ไม่ใช่เลื่อนลง
                         (มันกันไม่ให้ element ตกต่ำกว่าขอบล่างจอ ใช้กับแถบท้ายหน้า)
                         แผงข้างที่ต้องค้างตอนเลื่อนลงต้องยึด top เท่านั้น

                         ที่แผงเคยหายไปก่อนหน้านี้ ไม่ได้ผิดที่ทิศการยึด
                         แต่เพราะการดัดแปลงกับภาพถ่ายเคยอยู่นอกกริด ทำให้กริดจบเร็ว
                         sticky ยึดได้แค่ภายในขอบเขตของคอลัมน์ตัวเอง พอกริดจบก็ถูกปล่อย
                         ตอนนี้ของสองก้อนย้ายเข้าคอลัมน์ซ้ายแล้ว กริดจึงยาวจนสุดหน้า -->
                    <div class="bg-white border border-line rounded-xl shadow-sm p-4 lg:sticky lg:top-24">
                        <!-- หัวกล่องอยู่กลาง ปุ่ม "วิธีสรุปผล" ชิดมุมขวาบน -->
                        <div class="relative mb-3 min-h-[28px] lg:min-h-[32px] flex items-center justify-center">
                            <h2 class="font-bold text-sm lg:text-lg text-center">สรุปคะแนน</h2>
                            <button v-if="result" type="button" @click="guideTopic = 'summary'"
                                class="absolute right-0 top-1/2 -translate-y-1/2 whitespace-nowrap bg-navy border border-navy text-white hover:bg-navy-deep font-medium rounded-lg px-3 py-1 text-xs lg:text-sm transition-colors">
                                วิธีสรุปผล
                            </button>
                        </div>

                        <p v-if="!result" class="text-xs lg:text-sm text-slate-500 text-center">เลือกยานพาหนะเพื่อเริ่มให้คะแนน</p>

                        <div v-else>
                            <div class="text-center">
                                <div class="text-xs lg:text-sm text-slate-500">{{ result.complete ? "คะแนนรวม" :
                                    "คะแนนรวม(ยังไม่ครบ)" }}</div>
                                <div class="text-3xl lg:text-5xl font-bold">
                                    {{ fmt(result.total) }}<span class="text-sm lg:text-xl text-slate-500"> / {{ result.total_max
                                    }}</span>
                                </div>
                                <span :class="verdictClass"
                                    class="inline-block mt-2 px-3 py-1 rounded-full text-xs lg:text-sm font-semibold">{{
                                        verdictText }}</span>
                            </div>

                            <div class="mt-4">
                                <div class="flex justify-between text-xs text-slate-500 mb-1">
                                    <span>ตอบข้อตรวจหน้างานแล้ว</span>
                                    <span>{{ result.progress.answered }}/{{ result.progress.required }}</span>
                                </div>
                                <div class="w-full h-2 bg-gray-200 rounded">
                                    <div class="h-2 bg-blue-500 rounded" :style="{ width: progressPercent + '%' }">
                                    </div>
                                </div>
                            </div>

                            <ul class="mt-4 text-[13px] lg:text-sm divide-y">
                                <!-- 4 หมวดตรวจหน้างานถูกยุบเป็นบรรทัดเดียวใน summaryRows
                                     ให้ตรงกับหัวข้อข้อ 3 ในฝั่งซ้าย -->
                                <li v-for="row in summaryRows" :key="row.key" class="py-2">
                                    <div class="flex justify-between gap-2">
                                        <span>{{ row.name }}</span>
                                        <b class="shrink-0">{{ fmt(row.score) }} / {{ row.max }}</b>
                                    </div>
                                    <p v-if="row.pending" class="text-xs text-orange-600">{{ row.pending }}</p>
                                </li>
                            </ul>

                            <ul v-if="result.issues.length" class="mt-3 text-xs text-red-600 list-disc pl-4 space-y-1">
                                <li v-for="(i, k) in result.issues" :key="k">{{ i.message }}</li>
                            </ul>

                            
                            <p v-if="loading" class="mt-2 text-xs text-slate-400 text-center">กำลังคำนวณ...</p>

                            <!-- ปุ่มบันทึก: มีเฉพาะโหมดบันทึกผลจริง -->
                            <div v-if="editable" class="mt-4 pt-4 border-t space-y-2">
                                <!-- คำรับรอง วางติดปุ่มส่งผล เพราะเป็นการรับรองข้อมูลชุดที่กำลังจะส่ง
                                     ข้อความมาจากเซิร์ฟเวอร์ จึงเป็นข้อความเดียวกับที่ถูกบันทึกเป็นหลักฐาน -->
                                <label class="flex gap-2 items-start bg-white border-2 border-navy rounded-lg p-3 cursor-pointer">
                                    <input type="checkbox" v-model="certified" class="mt-0.5 shrink-0" />
                                    <span class="text-[13px] lg:text-sm">{{ certificationText }}</span>
                                </label>

                                <p v-if="certifiedAt" class="text-xs text-slate-500">
                                    รับรองครั้งล่าสุดโดย {{ certifiedName || "-" }}
                                    เมื่อ {{ thaiDateTime(certifiedAt) }}
                                    · ส่งผลใหม่ต้องติ๊กรับรองอีกครั้ง
                                </p>

                                <button type="button" :disabled="saving" :aria-busy="savingMode === 'draft'"
                                    @click="saveInspection(false)"
                                    class="w-full inline-flex items-center justify-center gap-2 bg-white border border-line text-navy hover:bg-mist disabled:opacity-50 rounded-lg min-h-[36px] lg:min-h-0 px-4 py-2 text-[13px] lg:text-sm font-medium transition-colors">
                                    <BusySpinner v-if="savingMode === 'draft'" />
                                    {{ savingMode === "draft" ? "กำลังดำเนินการ..." : "บันทึกฉบับร่าง" }}
                                </button>

                                <button type="button" :disabled="saving" :aria-busy="savingMode === 'submit'"
                                    @click="saveInspection(true)"
                                    class="w-full inline-flex items-center justify-center gap-2 bg-navy hover:bg-navy-deep disabled:opacity-50 text-white rounded-lg min-h-[36px] lg:min-h-0 px-4 py-2 text-[13px] lg:text-sm font-medium transition-colors">
                                    <BusySpinner v-if="savingMode === 'submit'" />
                                    {{ savingMode === "submit" ? "กำลังดำเนินการ..." : "ส่งผลการตรวจ" }}
                                </button>

                               

                                <p v-if="saveMessage" class="text-xs lg:text-sm text-green-700 font-medium">{{ saveMessage }}</p>

                                <ul v-if="submitIssues.length" class="text-xs text-red-600 list-disc pl-4 space-y-1">
                                    <li v-for="(i, k) in submitIssues" :key="k">{{ i.message }}</li>
                                </ul>
                            </div>
                        </div>

                        <!-- แผงผู้ลงนาม (เฉพาะโหมดบันทึกผลจริง) -->
                        <InspectionSigners :key="signersKey" :inspection-id="planInspectionId"
                            :current-user="currentUser" @changed="onSignersChanged" />
                    </div>
                </div>
            </div>


        </div>

        <InspectionGuide mode="drawer" :topic="guideTopic" :template="template" :result="result"
            @close="guideTopic = null" />
    </div>
</template>

<style scoped>
/* ช่องกรอกบนจอเล็ก (ต่ำกว่า 1024px): ขนาดเท่าตัวอักษรทั้งหน้า (13px) และเตี้ยลง
   ไม่ต้องบังคับ 16px แล้ว เพราะ public/index.html ปิดการซูมอัตโนมัติของ iOS ไว้
   ใช้ :deep ให้ครอบช่องกรอกในคอมโพเนนต์ลูกด้วย (รูป ไฟล์แนบ ผู้ลงนาม) */
@media (max-width: 1023px) {
  .scoring-page :deep(input:not([type="radio"]):not([type="checkbox"]):not([type="file"])),
  .scoring-page :deep(textarea),
  .scoring-page :deep(select) {
    font-size: 13px;
    padding-top: 0.4rem;
    padding-bottom: 0.4rem;
  }
}

/* ช่องวันที่บน iPhone: Safari วาดช่องวันที่ด้วยความกว้างขั้นต่ำของตัวเอง
   w-full จึงไม่มีผล ช่องยื่นทะลุขอบการ์ด และข้อความถูกจัดกึ่งกลาง
   ปิดหน้าตาแบบระบบ (appearance) แล้วให้หดตามกล่องได้ (min-width: 0)
   ความสูงขั้นต่ำกันช่องยุบตอนยังไม่เลือกวันที่ (Safari ไม่มีข้อความในช่องว่าง) */
.scoring-page :deep(input[type="date"]) {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  min-width: 0;
  max-width: 100%;
  min-height: 2.25rem;
}

.scoring-page :deep(input[type="date"]::-webkit-date-and-time-value) {
  text-align: left;
}
</style>
