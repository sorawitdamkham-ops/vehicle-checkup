// ป้ายบทบาทและแถวที่แสดงในตารางผู้ลงนาม/ผู้อนุมัติ
// ใช้ร่วมกันทั้งหน้าบันทึกผล (InspectionSigners) และหน้าลงนาม (VehicleSign)
// จะได้เรียกบทบาทด้วยคำเดียวกันทุกหน้า
//
// แบบใหม่: ผู้ลงนาม 1 คน (role sign) + ผู้อนุมัติจาก กพน.-ห. 2 คน (role approve)
// แบบเดิม: ลงนาม 3 คนตามลำดับ (role legacy) เฉพาะงานที่ปิดไปก่อนเปลี่ยนขั้นตอน

const LEGACY_LABELS = {
  1: "ผู้ตรวจยานพาหนะ",
  2: "ผู้แทนหน่วยงานเจ้าของยานพาหนะ",
  3: "ผู้แทนหน่วยงาน กพน.-ห.",
};

export const SIGNER_LABEL = "ผู้ตรวจ/ผู้แทนหน่วยงานเจ้าของยานพาหนะ";
export const APPROVER_LABEL = "ผู้อนุมัติจาก กพน.-ห.";

export function roleLabel(row) {
  if (row.role === "legacy") return LEGACY_LABELS[row.order_approve] || "-";
  if (row.role === "approve") return APPROVER_LABEL;
  return SIGNER_LABEL;
}

// คำบอกสถานะของแถว
export function rowStatus(row) {
  if (row.placeholder) return "รออนุมัติ";
  if (!row.signed) return "รอลงนาม";
  return row.role === "approve" ? "อนุมัติแล้ว" : "ลงนามแล้ว";
}

// แถวสำหรับแสดงผล: ผู้ลงนาม + ผู้อนุมัติที่อนุมัติแล้ว + ช่องว่างที่ยังรออนุมัติ
// ผู้อนุมัติยังไม่มีชื่อจนกว่าจะกด จึงต้องเติมช่องว่างให้เห็นว่ายังขาดอีกกี่คน
export function displayRows(info) {
  if (!info) return [];
  if (info.legacy) return info.signers;

  const rows = [...info.signers];
  const missing = Math.max(0, (info.approvals_required || 0) - (info.approvals_done || 0));
  // ยังไม่ได้ระบุผู้ลงนาม ไม่ต้องแสดงช่องผู้อนุมัติ
  if (rows.length === 0) return rows;

  for (let i = 0; i < missing; i += 1) {
    rows.push({
      placeholder: true,
      role: "approve",
      order_approve: 2 + (info.approvals_done || 0) + i,
      signed: false,
    });
  }
  return rows;
}
