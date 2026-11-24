<!-- กรอบแสดงคู่มือการตรวจ เลือกรูปแบบได้ตามงานของแต่ละหน้า
     drawer ใช้ในหน้าบันทึกผล เพราะต้องอ่านเกณฑ์สลับกับกรอกข้อมูล จึงไม่บังการใช้งานหน้าเดิม
     modal  ใช้ในหน้าลงนาม เพราะผู้ลงนามเปิดอ่านอย่างเดียว -->
<script>
import InspectionGuideContent from "@/components/InspectionGuideContent.vue";

const TITLES = {
    age: "คู่มือ ข้อ 1 อายุหรือระยะทาง",
    tor: "คู่มือ ข้อ 2 ตรอ./กรมขนส่งทางบก",
    checklist: "คู่มือ ข้อ 3 ประเมินสภาพโดยหน่วยงานเจ้าของยานพาหนะ",
    summary: "วิธีสรุปผลการตรวจ",
};

export default {
    name: "InspectionGuide",
    components: { InspectionGuideContent },
    props: {
        // null = ปิดอยู่
        topic: { type: String, default: null },
        mode: { type: String, default: "drawer" },
        template: { type: Object, default: null },
        result: { type: Object, default: null },
    },
    emits: ["close"],
    data() {
        return {
            // ตอนปิด topic เป็น null ทันที แต่เนื้อหายังต้องอยู่จนจบการเลื่อนออก
            shownTopic: null,
        };
    },
    computed: {
        isModal() {
            return this.mode === "modal";
        },
        title() {
            return TITLES[this.shownTopic] || "";
        },
        outerClass() {
            return this.isModal
                ? "fixed inset-0 z-[60] flex items-center justify-center bg-black/50 md:p-4"
                : "fixed inset-0 z-[60] flex justify-end pointer-events-none";
        },
        panelClass() {
            return this.isModal
                ? "bg-white shadow-xl flex flex-col w-full h-full md:h-auto md:max-h-full md:max-w-2xl md:rounded-xl"
                : "bg-white shadow-2xl border-l border-line flex flex-col w-full md:w-[30rem] h-full pointer-events-auto";
        },
        transitionClasses() {
            return this.isModal
                ? {
                      enterActiveClass: "transition-opacity duration-150 motion-reduce:transition-none",
                      leaveActiveClass: "transition-opacity duration-150 motion-reduce:transition-none",
                      enterFromClass: "opacity-0",
                      leaveToClass: "opacity-0",
                  }
                : {
                      enterActiveClass: "transition-transform duration-200 motion-reduce:transition-none",
                      leaveActiveClass: "transition-transform duration-200 motion-reduce:transition-none",
                      enterFromClass: "translate-x-full",
                      leaveToClass: "translate-x-full",
                  };
        },
    },
    watch: {
        topic(value, previous) {
            if (!value) return;
            this.shownTopic = value;

            this.$nextTick(() => {
                // เปลี่ยนหมวดขณะแผงเปิดอยู่ ต้องเริ่มอ่านจากบนสุดของหมวดใหม่
                if (this.$refs.body) this.$refs.body.scrollTop = 0;
                if (!previous && this.$refs.closeButton) this.$refs.closeButton.focus();
            });
        },
    },
    mounted() {
        window.addEventListener("keydown", this.onKeydown);
    },
    beforeUnmount() {
        window.removeEventListener("keydown", this.onKeydown);
    },
    methods: {
        onKeydown(event) {
            if (event.key === "Escape" && this.topic) this.$emit("close");
        },
        onBackdropClick() {
            if (this.isModal) this.$emit("close");
        },
    },
};
</script>

<template>
    <transition v-bind="transitionClasses">
        <div v-if="topic && template" :class="outerClass" @click.self="onBackdropClick">
            <div role="dialog" :aria-modal="isModal" :aria-label="title" :class="panelClass" class="text-left">
                <div class="flex items-start justify-between gap-3 bg-navy text-white px-4 py-2.5 lg:py-3 border-b-4 border-gold md:rounded-t-xl">
                    <h2 class="font-bold text-sm lg:text-base">{{ title }}</h2>
                    <button ref="closeButton" type="button" aria-label="ปิดคู่มือ" @click="$emit('close')"
                        class="shrink-0 text-white hover:text-gold text-xs lg:text-sm font-medium transition-colors">
                        ปิด ✕
                    </button>
                </div>

                <div ref="body" class="p-3 lg:p-4 overflow-y-auto flex-1">
                    <InspectionGuideContent v-if="shownTopic" :topic="shownTopic" :template="template"
                        :result="result" />
                </div>
            </div>
        </div>
    </transition>
</template>
