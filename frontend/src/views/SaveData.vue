<!--หน้า "บันทึกข้อมูล" -->
<!--มีหน้าที่แสดงรายการตรวจตามเมนูต่างๆ(รอตรวจ กำลังตรวจ บันทึกผล เสร็จสิ้น ทั้งหมด) แบ่งแยกตามสถานะเท่านั้น-->
<!--กรองตามสถานะ(status)ของรายการตรวจ-->

<template>
  <!-- มือถือ/แท็บเล็ต (ต่ำกว่า 1024px) ตัวอักษรทั้งหน้า 13px หัวข้อ 16px ข้อความรอง 12px จอ PC คงขนาดเดิม
       ช่องกรอกเล็กกว่า 16px ได้ เพราะ public/index.html ปิดการซูมอัตโนมัติของ iPhone ไว้แล้ว -->
  <div class="min-h-screen bg-mist text-[13px] lg:text-base">
    <div class="container mx-auto p-4">
      <div class="bg-white border border-line rounded-xl shadow-sm my-6 relative overflow-hidden">
        <div class="h-1"></div>
        <div class="p-4">
          <div class="flex justify-end items-center mb-4 gap-2">
            <h2 class="text-[13px] lg:text-xl font-semibold text-navy">เลือกปี</h2>
            <select v-model="selectedYear"
              class="text-[13px] lg:text-base bg-mist border border-line text-navy rounded-lg px-3 py-1.5 lg:py-2 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15">
              <option v-for="year in years" :key="year" :value="year">
                {{ year }}
              </option>
            </select>
          </div>

          <h1 class="text-navy text-base lg:text-3xl font-bold mb-4">
            บันทึกผลการตรวจสภาพยานพาหนะ
            <!-- มือถือขึ้นบรรทัดใหม่ ไม่ให้ปีตกไปอยู่กลางบรรทัด -->
            <span v-if="selectedYear" class="block md:inline">ปี {{ selectedYear }}</span>
          </h1>

          <input v-model="searchKeyword" list="carNumOption" id="SearchCar"
            placeholder="ค้นหายานพาหนะ (ทะเบียน, ยี่ห้อ)"
            class="text-[13px] lg:text-base bg-mist border border-line text-navy text-center rounded-lg py-1.5 lg:py-2 px-4 mb-4 w-full md:w-64 focus:outline-none focus:border-navy focus:ring-2 focus:ring-navy/15" />

          <!-- มือถือ: แท็บแถวเดียวเลื่อนซ้ายขวาได้ ไม่ตกหลายบรรทัดดันรายการลงไป / แท็บเล็ตขึ้นไปตัดบรรทัดตามปกติ -->
          <div ref="listTop" class="scroll-mt-20 flex flex-nowrap md:flex-wrap gap-2 mb-4 overflow-x-auto md:overflow-visible pb-1 md:pb-0">
            <button :class="tabClass('รอตรวจ')" @click="activeTab = 'รอตรวจ'">
              รอตรวจ
            </button>

            <button :class="tabClass('กำลังตรวจ')" @click="activeTab = 'กำลังตรวจ'">
              กำลังตรวจ
            </button>

            <button :class="tabClass('บันทึกผล')" @click="activeTab = 'บันทึกผล'">
              บันทึกผล
            </button>

            <button :class="tabClass('เสร็จสิ้น')" @click="activeTab = 'เสร็จสิ้น'">
              เสร็จสิ้น
            </button>

            <!-- งานที่ถูกตีกลับ (สถานะ 7) เดิมหาได้แค่ในแท็บทั้งหมด ซึ่งรายการเยอะจนหายาก
               แท็บทั้งหมดยังแสดงงานนี้เหมือนเดิม เพราะแท็บนั้นไม่กรองสถานะ -->
            <button :class="tabClass('ส่งกลับแก้ไข')" @click="activeTab = 'ส่งกลับแก้ไข'">
              ส่งกลับแก้ไข
            </button>

            <button :class="tabClass('ทั้งหมด')" @click="activeTab = 'ทั้งหมด'">
              ทั้งหมด
            </button>
          </div>


          <!-- ── มือถือ (ต่ำกว่า 768px): การ์ดทีละคันแทนตาราง ──
               ตาราง 6-8 คอลัมน์เบียดบนจอ 320-425px การ์ดเรียงข้อมูลตามความสำคัญ
               ทะเบียน+สถานะบรรทัดแรก ข้อมูลรองบรรทัดเล็ก ปุ่มเต็มความกว้างกดง่าย
               ข้อมูลและปุ่มชุดเดียวกับตาราง (รวมปุ่มเทาของคนนอกฝ่าย) แค่แสดงต่างกัน -->
          <div class="md:hidden">
            <p v-if="loading" class="text-center py-6 text-slate-500">กำลังโหลดข้อมูล...</p>
            <p v-else-if="filteredItems.length === 0" class="text-center py-6 text-slate-500">ไม่พบข้อมูล</p>

            <ul v-else class="space-y-3">
              <!-- การ์ด 3 ชั้น: หัว (ทะเบียน + สถานะเม็ดยา) / เนื้อหา (ป้ายเทาซ้ายเท่ากัน + ค่า) / ปุ่ม
                   ความเด่น: ทะเบียน > สถานะ > ค่า > ป้าย -->
              <li v-for="item in pagedRows" :key="'card-' + item.id"
                class="border border-line rounded-xl bg-white text-left overflow-hidden">
                <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                  <p class="text-sm font-semibold text-navy leading-snug">
                    {{ item.detail?.plate_no || "-" }}
                    <span class="text-xs font-normal text-slate-500">{{ item.detail?.plate_province }}</span>
                  </p>
                  <span class="inline-flex items-center gap-1.5 shrink-0 rounded-full border px-2 py-0.5 text-xs text-navy whitespace-nowrap"
                    :style="pillStyle(item.statusid)">
                    <span :style="{ backgroundColor: statusColor(item.statusid) }" class="w-2 h-2 rounded-full"></span>
                    {{ item.status?.status || "-" }}
                  </span>
                </div>

                <div class="border-t border-line px-3 py-2.5 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1 items-center">
                  <span class="text-xs text-slate-500">ยี่ห้อ/รุ่น :</span>
                  <span class="text-navy">{{ [item.detail?.brand, item.detail?.model].filter(Boolean).join(" ") || "-" }}</span>
                  <span class="text-xs text-slate-500">หน่วยงานเจ้าของ :</span>
                  <OrgUnitCell class="text-navy" :owner="item.owner" inline />
                  <template v-if="item.inspections?.[0]?.inspection_date">
                    <span class="text-xs text-slate-500">วันที่ตรวจ :</span>
                    <span class="text-navy">{{ shortDate(item.inspections[0].inspection_date) }}</span>
                  </template>
                  <!-- แท็บรอตรวจ: เปลี่ยนแบบฟอร์มได้ คนนอกฝ่ายดูได้อย่างเดียว -->
                  <template v-if="activeTab === 'รอตรวจ' && item.detail && item.detail.form">
                    <span class="text-xs text-slate-500">แบบฟอร์ม :</span>
                    <select v-model="item.detail.form.id" @change="updateForm(item)" :disabled="!canAct(item)"
                      class="min-w-0 text-[13px] bg-white border border-line text-navy rounded-lg px-2 py-1 focus:outline-none focus:border-navy disabled:bg-gray-100 disabled:text-slate-400">
                      <option v-for="form in forms" :key="form.id" :value="form.id">{{ form.form_title }}</option>
                    </select>
                  </template>
                </div>

                <div class="border-t border-line px-3 py-2.5 flex gap-2">
                  <!-- ปุ่มหลักตามแท็บ (เหมือนตาราง) -->
                  <button v-if="activeTab === 'รอตรวจ'" type="button" :disabled="!canAct(item)"
                    @click="createInspection(2, item.id, item.detail?.form?.id, item)"
                    class="flex-1 min-h-[36px] px-3 rounded-lg font-semibold transition-colors" :class="canAct(item)
                      ? 'bg-gold hover:bg-gold-deep text-navy' : 'bg-gray-200 text-slate-500 cursor-not-allowed'">
                    {{ canAct(item) ? "เริ่มตรวจ" : lockedText(item) }}
                  </button>

                  <button v-else-if="activeTab === 'กำลังตรวจ' && item.inspections?.[0]?.inspection_id" type="button"
                    :disabled="!canAct(item)" @click="editScoring(item)"
                    class="flex-1 min-h-[36px] px-3 rounded-lg font-semibold transition-colors" :class="canAct(item)
                      ? 'bg-gold hover:bg-gold-deep text-navy' : 'bg-gray-200 text-slate-500 cursor-not-allowed'">
                    {{ canAct(item) ? "บันทึกผลการตรวจสภาพ" : lockedText(item) }}
                  </button>

                  <button v-else-if="isEditTab && item.inspections?.[0]?.inspection_id" type="button"
                    :disabled="!canAct(item)" @click="editScoring(item)"
                    class="flex-1 min-h-[36px] px-3 rounded-lg font-semibold transition-colors" :class="canAct(item)
                      ? 'bg-gold hover:bg-gold-deep text-navy' : 'bg-gray-200 text-slate-500 cursor-not-allowed'">
                    {{ canAct(item) ? "แก้ไขการให้คะแนน" : lockedText(item) }}
                  </button>

                  <!-- แท็บเสร็จสิ้น/ทั้งหมด: ดูรายละเอียด (ทุกคนเปิดได้ คนนอกฝ่ายได้หน้าอ่านอย่างเดียว) -->
                  <button v-else-if="item.inspections?.[0]?.inspection_id" type="button"
                    @click="viewInspection(item.inspections[0].inspection_id)"
                    class="flex-1 min-h-[36px] px-3 rounded-lg border border-navy text-navy font-medium hover:bg-mist transition-colors">
                    ดูรายละเอียด
                  </button>

                  <!-- PDF: แท็บที่มีผลตรวจแล้ว -->
                  <button v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ' && item.inspections?.[0]?.inspection_id"
                    type="button" :disabled="pdfBusyId !== null" :aria-busy="pdfBusyId === item.inspections[0].inspection_id"
                    @click="handleGeneratePdf(item.inspections[0].inspection_id)"
                    class="shrink-0 min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-line text-navy hover:bg-mist disabled:cursor-wait transition-colors">
                    <BusySpinner v-if="pdfBusyId === item.inspections[0].inspection_id" size="size-5" />
                    <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5"
                      stroke="currentColor" class="size-5" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round"
                        d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                    </svg>
                    PDF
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
                  <th class="w-1/12 text-center py-2">ลำดับ</th>
                  <th class="w-2/12 text-center py-2">ทะเบียน</th>

                  <!--แสดงคอลัมน์ยี่ห้อ/รุ่นเฉพาะแท็บ ทั้งหมด และ รอตรวจ-->
                  <th v-if="activeTab === 'ทั้งหมด' || activeTab === 'รอตรวจ'" class="w-2/12 text-center py-2">
                    ยี่ห้อ / รุ่น
                  </th>

                  <th class="w-1/12 text-center py-2 whitespace-nowrap">หน่วยงานเจ้าของ</th>

                  <th v-if="activeTab === 'รอตรวจ'" class="w-1/12 text-center py-2">
                    แบบฟอร์ม
                  </th>

                  <th class="w-2/12 text-center py-2">สถานะ</th>

                  <th v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ'" class="w-2/12 text-center py-2">
                    วันที่ตรวจ
                  </th>

                  <th v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ'" class="w-2/12 text-center py-2">
                    ผลการตรวจสภาพ
                  </th>

                  <th v-if="activeTab === 'รอตรวจ' || activeTab === 'กำลังตรวจ'" class="w-3/12 text-center py-2">
                    การดำเนินการ
                  </th>
                </tr>
              </thead>

              <tbody>
                <tr v-if="loading">
                  <td colspan="8" class="text-center py-4 text-slate-500">
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>

                <tr v-else-if="filteredItems.length === 0">
                  <td colspan="8" class="text-center py-4 text-slate-500">
                    ไม่พบข้อมูล
                  </td>
                </tr>

                <tr v-else v-for="(item, index) in pagedRows" :key="item.id"
                  class="even:bg-mist/40 hover:bg-mist transition-colors">
                  <td class="text-center py-2">{{ pageStart + index + 1 }}</td>

                  <td class="text-center py-2">{{ item.detail?.plate_no || "-" }}</td>

                  <!--ยี่ห้อ / รุ่น-->
                  <td v-if="activeTab === 'ทั้งหมด' || activeTab === 'รอตรวจ'" class="text-center py-2">
                    {{ [item.detail?.brand, item.detail?.model].filter(Boolean).join(" ") || "-" }}
                  </td>

                  <td class="text-center py-2">
                    <OrgUnitCell :owner="item.owner" />
                  </td>

                  <td v-if="activeTab === 'รอตรวจ'" class="text-center py-2">
                    <!-- คนนอกฝ่ายเปลี่ยนแบบฟอร์มไม่ได้ ดูได้อย่างเดียว -->
                    <select v-if="item.detail && item.detail.form" v-model="item.detail.form.id"
                      @change="updateForm(item)" :disabled="!canAct(item)" :title="canAct(item) ? '' : lockedText(item)"
                      class="bg-white border border-line text-navy rounded-lg px-2 py-1 w-full min-w-[180px] text-sm focus:outline-none focus:border-navy disabled:bg-gray-100 disabled:text-slate-400 disabled:cursor-not-allowed">
                      <option v-for="form in forms" :key="form.id" :value="form.id">
                        {{ form.form_title }}
                      </option>
                    </select>

                    <span v-else>-</span>
                  </td>

                  <!--มีสีพร้อมชื่อสเตตัสติดไปพร้อมกัน-->
                  <td class="text-center py-2">
                    <span :style="{ backgroundColor: statusColor(item.statusid) }"
                      class="inline-block w-3 h-3 rounded-full mr-2"></span>
                    {{ item.status?.status || "-" }}
                  </td>

                  <td v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ'" class="text-center py-2">
                    {{
                      item.inspections?.[0]?.inspection_date
                        ? new Date(
                          item.inspections[0].inspection_date,
                        ).toLocaleDateString("th-TH", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "2-digit",
                        })
                        : "-"
                    }}
                  </td>

                  <td v-if="activeTab !== 'รอตรวจ' && activeTab !== 'กำลังตรวจ'" class="text-center py-2">
                    <div class="flex justify-center items-center">
                      <!-- แท็บบันทึกผลและส่งกลับแก้ไข: ปุ่มไปแก้คะแนน เฉพาะคนในฝ่ายของรถ คนนอกฝ่ายเห็นเป็นปุ่มเทา -->
                      <button v-if="isEditTab && item.inspections?.[0]?.inspection_id" type="button"
                        :disabled="!canAct(item)" @click="editScoring(item)"
                        class="mr-2.5 px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors" :class="canAct(item)
                          ? 'bg-gold hover:bg-gold-deep text-navy font-semibold'
                          : 'bg-gray-200 text-slate-500 cursor-not-allowed'">
                        {{ canAct(item) ? "แก้ไขการให้คะแนน" : lockedText(item) }}
                      </button>

                      <!-- แท็บอื่น: ไอคอนดูรายละเอียด ทุกคนเปิดได้ (คนนอกฝ่ายได้หน้าอ่านอย่างเดียว) -->
                      <button style="margin-right: 10px" class="text-navy hover:text-gold transition-colors"
                        v-if="!isEditTab && item.inspections?.[0]?.inspection_id" @click="
                          viewInspection(item.inspections[0].inspection_id)
                          " type="button">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5"
                          stroke="currentColor" class="size-6">
                          <path stroke-linecap="round" stroke-linejoin="round"
                            d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
                        </svg>
                      </button>

                      <button v-if="item.inspections?.[0]?.inspection_id" type="button"
                        :title="pdfBusyId === item.inspections[0].inspection_id ? 'กำลังดำเนินการ...' : 'ออกใบรายงานผล (PDF)'"
                        :disabled="pdfBusyId !== null" :aria-busy="pdfBusyId === item.inspections[0].inspection_id"
                        class="text-navy hover:text-gold disabled:cursor-wait transition-colors"
                        @click="handleGeneratePdf(item.inspections[0].inspection_id)">
                        <BusySpinner v-if="pdfBusyId === item.inspections[0].inspection_id" size="size-6" />
                        <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"
                          stroke-width="1.5" stroke="currentColor" class="size-6">
                          <path stroke-linecap="round" stroke-linejoin="round"
                            d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                        </svg>
                      </button>

                      <span v-if="!item.inspections?.[0]?.inspection_id">-</span>
                    </div>
                  </td>

                  <!--เมื่อกดปุ่มเริ่มตรวจ จะเรียกใช้ createInspection พร้อมอัพเดทสถานะ-->
                  <td v-if="activeTab === 'รอตรวจ'" class="text-center py-2">
                    <button type="button" :disabled="!canAct(item)" @click="
                      createInspection(
                        2,
                        item.id,
                        item.detail?.form?.id,
                        item,
                      )
                      " class="inline-block px-4 py-2 rounded-lg text-center whitespace-nowrap transition-colors" :class="canAct(item)
                      ? 'bg-gold hover:bg-gold-deep text-navy font-semibold'
                      : 'bg-gray-200 text-slate-500 font-medium cursor-not-allowed'">
                      {{ canAct(item) ? "เริ่มตรวจ" : lockedText(item) }}
                    </button>

                    <!-- ปุ่มรอง เป็นการเปิดดูเฉย ๆ ไม่ใช่สิ่งที่อยากให้กดก่อน
                       จึงทำเป็นปุ่มโปร่งให้ถอยไปอยู่หลังปุ่มเริ่มตรวจ -->
                    <!-- ปิดไว้ก่อนจนกว่าจะทำฟีเจอร์ประวัติการตรวจ เพราะหน้าเดิมเป็นของระบบเครื่องจักรกล
                       เปิดแล้วจะได้ลิงก์ที่ใช้งานไม่ได้ -->
                    <button disabled title="ยังไม่เปิดใช้งาน"
                      class="inline-block bg-white border border-line text-navy font-medium px-4 py-2 ml-2 rounded-lg text-center opacity-50 cursor-not-allowed">
                      ประวัติการตรวจ
                    </button>
                  </td>

                  <td v-if="activeTab === 'กำลังตรวจ'" class="text-center py-2">
                    <button v-if="item.inspections?.[0]?.inspection_id" type="button" :disabled="!canAct(item)"
                      @click="editScoring(item)"
                      class="inline-block px-4 py-2 rounded-lg text-center whitespace-nowrap transition-colors" :class="canAct(item)
                        ? 'bg-gold hover:bg-gold-deep text-navy font-semibold'
                        : 'bg-gray-200 text-slate-500 font-medium cursor-not-allowed'">
                      {{ canAct(item) ? "บันทึกผลการตรวจสภาพ" : lockedText(item) }}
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

<script>
import Swal from "@/utils/swal";
import api from "@/services/api";
import { generatePdf } from "@/utils/pdfGenerator";
import { getPlanYears } from "@/utils/yearOptions";
import { statusColor } from "@/utils/statusPalette";
import BusySpinner from "@/components/BusySpinner.vue";
import OrgUnitCell from "@/components/OrgUnitCell.vue";
import TablePager from "@/components/TablePager.vue";
import { tablePaging } from "@/utils/tablePaging";

export default {
  name: "SaveData",
  components: { BusySpinner, OrgUnitCell, TablePager },
  mixins: [tablePaging({ rows: "filteredItems", resetOn: ["activeTab", "searchKeyword", "selectedYear"] })],

  // กำหนดตัวแปรของข้อมูลให้ computed จำไว้
  data() {
    // ตัวแปรพวกนี้จะนำไปผูกกับ v-model หรือ @click 
    // ของ input หรือถูกประกาศเป็นอาร์เรย์เอาไว้รับข้อมูลดิบจาก backend
    return {
      activeTab: "รอตรวจ",
      vehicles: [],
      inspection_id: "",
      searchKeyword: "",
      years: [],
      forms: [],
      loading: true,
      // รอบตรวจที่กำลังสร้าง PDF อยู่ (null = ไม่มี) ระหว่างนี้ปุ่ม PDF ทุกแถวกดไม่ได้
      // ไม่งั้นคนที่รอไม่ไหวกดซ้ำ จะได้แท็บ PDF หลายแท็บ
      pdfBusyId: null,
    };
  },

  // ทำงานครั้งเดียวหน้าเว็บเปิด
  async created() {
    await this.fetchYears();
    await this.fetchForms();

    if (this.selectedYear) {
      await this.fetchVehicles();
    } else {
      this.loading = false;
    }
  },

  // ทำงานใหม่ทุกครั้งเมื่อข้อมูลใน state(ที่กำหนดไว้ data() หรือ store)มีการเปลี่ยนแปลง
  computed: {
    selectedYear: {
      get() {
        return String(this.$store.getters.selectedYear || "");
      },
      set(value) {
        const year = String(value || "");

        this.$store.commit("setSelectedYear", year);

        this.$router.replace({
          query: {
            ...this.$route.query,
            year,
          },
        });

        this.fetchVehicles();
      },
    },

    // แท็บที่ปุ่มท้ายแถวเป็น "แก้ไขการให้คะแนน" แทนไอคอนดูรายละเอียด
    // งานในสองแท็บนี้ยังแก้ได้ (ยังไม่ปิดงาน) ส่วนแท็บเสร็จสิ้น/ทั้งหมดเป็นไอคอนดูเหมือนเดิม
    isEditTab() {
      return this.activeTab === "บันทึกผล" || this.activeTab === "ส่งกลับแก้ไข";
    },

    filteredItems() {
      let filtered = [];

      // ถ้ากดปุ่มทั้งหมด ให้แสดงรายการทั้งหมดเลยไม่ว่าจะสถานะใดก็ตาม(plan ทั้งหมด)
      if (this.activeTab === "ทั้งหมด") {
        filtered = this.vehicles;
        // ถ้ากดปุ่มบันทึกผล ให้แสดงรายการที่ส่งผลแล้วแต่ยังไม่ปิดงาน
        // 3 บันทึกผล / 4 ลงนามแล้ว รออนุมัติ / 5 อนุมัติแล้ว 1 คน
        // เทียบด้วยเลขสถานะ ไม่ใช่ชื่อ เพราะชื่อสถานะเปลี่ยนได้ (migration 021 เปลี่ยนชื่อ 4 และ 5)
      } else if (this.activeTab === "ส่งกลับแก้ไข") {
        // 7 ส่งกลับแก้ไข (ถูกตีกลับ รอผู้ตรวจแก้แล้วส่งผลใหม่)
        filtered = this.vehicles.filter((item) => Number(item.statusid) === 7);
      } else if (this.activeTab === "บันทึกผล") {
        filtered = this.vehicles.filter((item) => [3, 4, 5].includes(Number(item.statusid)));
      } else {
        filtered = this.vehicles.filter(
          (item) => item.status?.status === this.activeTab,
        );
      }

      if (this.searchKeyword.trim() !== "") {
        const searchQuery = this.searchKeyword.toLowerCase().trim();

        filtered = filtered.filter((item) => {
          const plateNo = item.detail?.plate_no?.toLowerCase() || "";
          const brand = item.detail?.brand?.toLowerCase() || "";
          const model = item.detail?.model?.toLowerCase() || "";
          // ค้นได้ทั้งหน่วยงานจริงและฝ่าย ทั้งตัวย่อและชื่อเต็ม
          const owner = Object.values(item.owner || {}).join(" ").toLowerCase();

          return (
            plateNo.includes(searchQuery) ||
            brand.includes(searchQuery) ||
            model.includes(searchQuery) ||
            owner.includes(searchQuery)
          );
        });
      }

      return filtered.sort((a, b) => {
        const plateA = a.detail?.plate_no || "";
        const plateB = b.detail?.plate_no || "";

        return plateA.localeCompare(plateB, "th");
      });
    },
  },

  methods: {
    // สีของปุ่มหมวด รวมไว้ที่เดียวเพราะมี 5 ปุ่มที่ต้องใช้กฎเดียวกัน
    // ถ้าเขียนคลาสยาว ๆ ซ้ำในเทมเพลตทั้ง 5 จุด วันหลังแก้สีจะหลุดไปบางปุ่ม
    //
    // หมวดที่เลือกอยู่: พื้นกรมเข้ม ตัวอักษรทอง (ค่าความต่าง 7.79 ผ่านเกณฑ์)
    // หมวดอื่น: พื้นฟ้าอ่อน ตัวอักษรกรม
    tabClass(name) {
      // ตัวอักษรเล็กจนถึงแท็บเล็ต ขยายเป็นขนาดปกติที่จอ PC (lg) ให้ตรงกับทั้งหน้า
      // shrink-0 + nowrap: บนมือถือแท็บอยู่แถวเดียวเลื่อนได้ ชื่อแท็บไม่ถูกบีบตัดบรรทัด
      const base = "shrink-0 whitespace-nowrap px-3 py-1.5 lg:py-2 rounded-lg text-xs lg:text-base font-medium transition-colors ";
      return this.activeTab === name
        ? base + "bg-navy text-gold shadow-sm"
        : base + "bg-blue-200 text-navy hover:bg-blue-300";
    },

    async fetchYears() {
      this.years = await getPlanYears();

      const currentThaiYear = String(new Date().getFullYear() + 543);
      const yearFromQuery = this.$route.query.year
        ? String(this.$route.query.year)
        : "";

      if (yearFromQuery && this.years.includes(yearFromQuery)) {
        this.selectedYear = yearFromQuery;
        return;
      }

      if (!this.selectedYear) {
        this.selectedYear = this.years.includes(currentThaiYear)
          ? currentThaiYear
          : this.years[this.years.length - 1];
      }
    },

    // ดึงข้อมูลยานพาหนะมาเก็บไว้ในตัวแปร this.vehicles (มี status ติดมาด้วย)
    async fetchVehicles() {
      try {
        if (!this.selectedYear) return;

        this.loading = true;

        const response = await api.get("/plan/vehicles", {
          params: {
            year: this.selectedYear,
          },
        });

        this.vehicles = response.data || [];
      } catch (error) {
        console.error("Error fetching vehicle data:", error);
        this.vehicles = [];
      } finally {
        this.loading = false;
      }
    },

    // ดึงข้อมูลแบบฟอร์มมาแล้วเก็บไว้ในตัวแปร this.forms
    async fetchForms() {
      try {
        const response = await api.get("/form");
        this.forms = response.data || [];
      } catch (error) {
        console.error("Error fetching forms:", error);
        this.forms = [];
      }
    },

    // อัปเดตแบบฟอร์มของยานพาหนะ
    async updateForm(item) {
      if (!this.canAct(item)) return;
      try {
        if (!item?.detail?.form?.id) {
          Swal.fire({ icon: "warning", title: "ไม่พบข้อมูลแบบฟอร์ม" });
          return;
        }

        await api.put(`/vehicles/updateform/${item.vehicle_id}`, {
          form_id: item.detail.form.id,
        });

        const selectedForm = this.forms.find(
          (form) => form.id === item.detail.form.id,
        );

        if (selectedForm) {
          item.detail.form = {
            ...item.detail.form,
            ...selectedForm,
          };
        }

        Swal.fire({ icon: "success", title: "อัปเดตแบบฟอร์มเรียบร้อย" });
      } catch (error) {
        console.error("Error updating form:", error);
        Swal.fire({
          icon: "error",
          title: "อัปเดตแบบฟอร์มไม่สำเร็จ",
          text: error.response?.data?.message || "กรุณาลองใหม่อีกครั้ง",
        });
      }
    },

    // vehicleId ใช้ส่งต่อไปหน้าให้คะแนน (VehicleScoring) หลังสร้างรอบตรวจสำเร็จ
    async createInspection(statusid, plan_id, form_id, item) {
      if (item && !this.canAct(item)) return;
      if (!form_id) {
        Swal.fire({ icon: "warning", title: "ไม่พบข้อมูลแบบฟอร์ม" });
        return;
      }

      Swal.fire({
        title: "ต้องการสร้างแบบฟอร์ม <br> การตรวจสภาพ หรือไม่?",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "ตกลง",
        cancelButtonText: "ยกเลิก",
      }).then(async (result) => {
        if (result.isConfirmed) {
          // ยิงหลังบ้านต่อกันหลายครั้ง ใช้เวลาสักพัก จึงเปิดหน้าต่างรอทับทั้งหน้า
          // กดปิดไม่ได้ ผู้ใช้จึงกด "เริ่มตรวจ" ซ้ำระหว่างรอไม่ได้ (กดซ้ำ = สร้างรอบตรวจซ้ำ)
          // หน้าต่างสำเร็จหรือผิดพลาดด้านล่างจะขึ้นแทนที่หน้าต่างนี้เอง
          Swal.fire({
            title: "กำลังดำเนินการ...",
            allowOutsideClick: false,
            allowEscapeKey: false,
            showConfirmButton: false,
            didOpen: () => Swal.showLoading(),
          });

          try {
            const inspection_id = await this.inspectionCreate(plan_id);

            await this.createForm(form_id, inspection_id);
            await this.updateStatus(plan_id, statusid);

            Swal.fire(
              "ดำเนินการสร้างแบบฟอร์ม <br> การตรวจสภาพแล้ว",
              "",
              "success",
            ).then(() => {
              // ไปหน้าให้คะแนนต่อเลย (เดิมอยู่หน้าเดิมแล้วแค่โหลดรายการใหม่)
              this.goToScoring(inspection_id);
            });
          } catch (error) {
            console.error("Error creating inspection:", error);
            Swal.fire("เกิดข้อผิดพลาด", "ไม่สามารถสร้างแบบฟอร์มได้", "error");
          }
        }
      });
    },

    // หน้ากรอก/ให้คะแนนผลตรวจของสคีมายานพาหนะใหม่คือ VehicleScoring
    goToScoring(inspection_id) {
      this.$router.push({
        name: "VehicleScoring",
        query: {
          inspectionid: inspection_id,
          year: this.selectedYear,
        },
      });
    },

    // ป้ายสถานะแบบเม็ดยาในการ์ดมือถือ: พื้นอ่อน (สีสถานะโปร่ง 12%) ขอบจาง ตัวอักษรกรมท่า
    pillStyle(statusid) {
      const c = statusColor(statusid);
      return { backgroundColor: c + "1f", borderColor: c + "66" };
    },

    // วันที่ตรวจแบบสั้น ใช้ในการ์ดบนมือถือ (รูปแบบเดียวกับตาราง)
    shortDate(value) {
      return new Date(value).toLocaleDateString("th-TH", { day: "2-digit", month: "2-digit", year: "2-digit" });
    },

    viewInspection(inspection_id) {
      this.goToScoring(inspection_id);
    },

    // ทุกคนดูแผนได้ทุกฝ่าย แต่ลงมือทำได้เฉพาะรถในฝ่ายตัวเอง (superadmin ได้ทุกฝ่าย)
    // เทียบ orgid ปัจจุบันของรถ กฎเดียวกับหลังบ้าน (backend/services/orgAccess.js)
    // ตรงนี้แค่บอกผู้ใช้ล่วงหน้า หลังบ้านปฏิเสธซ้ำอีกชั้นเสมอ
    canAct(item) {
      const user = this.$store.state.user;
      if (!user) return false;
      if (user.role === "superadmin") return true;
      return String(user.orgid || "") === String(item.detail?.orgid || "");
    },

    // ข้อความบนปุ่มที่กดไม่ได้ บอกว่ารถคันนี้เป็นของฝ่ายไหน
    lockedText(item) {
      const org = item.detail?.organization;
      return `เฉพาะฝ่าย ${org?.abbr || org?.name || item.detail?.orgid || "อื่น"}`;
    },

    editScoring(item) {
      if (!this.canAct(item)) return;
      this.goToScoring(item.inspections[0].inspection_id);
    },

    viewHistory(vehicleId) {
      this.$router.push({
        name: "SaveDataHistory",
        query: {
          vehicleId,
          year: this.selectedYear,
        },
      });
    },

    // สีจุดหน้าชื่อสถานะ ใช้ชุดเดียวกับแดชบอร์ด (utils/statusPalette.js)
    // เดิมเลือกสีจากชื่อสถานะ และ "ส่งกลับแก้ไข" ตกไปเป็นเขียวเหมือน "เสร็จสิ้น"
    statusColor,

    async updateStatus(planid, statusid) {
      try {
        await api.put(`/plan/updatestatus/${planid}`, {
          statusid,
        });
      } catch (error) {
        console.error("Error updating status:", error);
        throw new Error("Failed to update the status in the database");
      }
    },

    async inspectionCreate(plan_id) {
      try {
        const response = await api.post("/vehicle-inspection/create", {
          plan_id,
        });

        return response.data.inspection_id;
      } catch (error) {
        console.error("Error creating inspection:", error);
        throw new Error("Failed to inspectionCreate");
      }
    },

    async createForm(form_id, inspection_id) {
      try {
        const itemdata = await api.get(`/vehicle-inspection/form-items/${form_id}`);

        for (const item of itemdata.data) {
          await api.post("/vehicle-inspection/details/create", {
            inspection_id,
            item_id: item.item_id,
          });
        }

        // เพิ่มบรรทัดนี้: สร้างแถว chk_inspecsubdetails ให้ครบทุก detail ที่เพิ่งสร้างไป
        await api.post("/vehicle-inspection/subdetails/create", {
          inspection_id,
        });

      } catch (error) {
        console.error("Error creating form details:", error);
        throw new Error("Failed to Create Form");
      }
    },

    async handleGeneratePdf(inspection_id) {
      if (!inspection_id) {
        Swal.fire("ไม่พบข้อมูล", "รอบการตรวจนี้ยังไม่มีข้อมูลสำหรับออกรายงาน", "warning");
        return;
      }
      if (this.pdfBusyId !== null) return;

      this.pdfBusyId = inspection_id;
      try {
        const { previewed } = await generatePdf(inspection_id);
        // ปกติจะเปิดพรีวิวในแท็บใหม่ ถ้าเบราว์เซอร์บล็อกป๊อปอัปจะกลายเป็นโหลดลงเครื่อง
        // ต้องบอกผู้ใช้ ไม่งั้นเขาจะงงว่ากดแล้วไม่มีอะไรขึ้น
        if (!previewed) {
          Swal.fire(
            "ดาวน์โหลดไฟล์แล้ว",
            "เบราว์เซอร์บล็อกการเปิดแท็บใหม่ จึงบันทึกไฟล์ลงเครื่องให้แทน " +
            "ถ้าต้องการดูพรีวิว ให้อนุญาตป๊อปอัปของเว็บนี้",
            "info",
          );
        }
      } catch (error) {
        console.error("Error generating PDF:", error);
        // ใช้แบบ object + text: แบบเรียงตำแหน่ง ช่องที่ 2 จะถูกแสดงเป็น HTML
        Swal.fire({
          icon: "error",
          title: "ออกรายงานไม่สำเร็จ",
          text: error.message || "เกิดข้อผิดพลาดในการสร้าง PDF",
        });
      } finally {
        this.pdfBusyId = null;
      }
    },
  },
};
</script>
