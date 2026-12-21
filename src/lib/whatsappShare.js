/**
 * Shared WhatsApp share helpers for Sqool Pilot (Report Cards & Fee Reminders).
 * Automatically normalizes Nigerian phone numbers (e.g. 0803... -> 234803...)
 * and falls back to the WhatsApp contact picker when no phone is on file.
 */

export function normalizeWhatsAppPhone(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D+/g, "");
  if (!digits) return "";
  // Nigerian local format: 080..., 081..., 070..., 090..., 091... (11 digits starting with 0)
  if (digits.length === 11 && digits.startsWith("0")) {
    return `234${digits.slice(1)}`;
  }
  // 10-digit Nigerian number without leading 0
  if (digits.length === 10 && /^[789]/.test(digits)) {
    return `234${digits}`;
  }
  // Already has country code (e.g. 234803..., 447..., 1...)
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return "";
}

export function buildWhatsAppUrl({ phone, text }) {
  const cleanPhone = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(text || "");
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function openWhatsAppShare({ phone, text }) {
  const url = buildWhatsAppUrl({ phone, text });
  window.open(url, "_blank", "noopener,noreferrer");
}

function fmtNaira(n) {
  return `₦${Number(n || 0).toLocaleString("en-NG")}`;
}

/**
 * Formats a concise, professional WhatsApp message for a student's term report card.
 */
export function buildReportCardWhatsAppText(reportCard, appOrigin = "https://sqoolpilot.com") {
  if (!reportCard) return "";
  const schoolName = reportCard.school?.name || "School";
  const studentName = reportCard.student?.full_name || "Student";
  const className = reportCard.student?.class_name || "";
  const admNo = reportCard.student?.admission_number;
  const term = reportCard.term || "";
  const session = reportCard.session || "";
  const summary = reportCard.summary || {};
  const att = reportCard.attendance || {};
  const comment = reportCard.comments?.class_teacher_comment || "";

  const lines = [
    `*${schoolName.toUpperCase()}*`,
    `📄 *Term Report Card Summary*${term || session ? ` (${[term, session].filter(Boolean).join(" · ")})` : ""}`,
    "",
    `*Student:* ${studentName}`,
    className ? `*Class:* ${className}${admNo && admNo !== "—" ? ` (${admNo})` : ""}` : "",
    summary.average !== undefined
      ? `*Average:* ${summary.average}% (${summary.overall_grade || "—"}${summary.overall_remark ? ` · ${summary.overall_remark}` : ""})`
      : "",
    summary.class_position_ordinal && summary.class_position_ordinal !== "—"
      ? `*Position:* ${summary.class_position_ordinal}${summary.total_students ? ` of ${summary.total_students}` : ""}`
      : "",
    att.times_present !== undefined && att.times_opened !== undefined
      ? `*Attendance:* ${att.times_present} / ${att.times_opened} days present`
      : "",
    comment ? `\n*Teacher's Remark:* "${comment}"` : "",
    "",
    `View & download the full official report card on the Parent Portal:\n${appOrigin}/parent/grades`,
  ].filter((line, idx, arr) => {
    if (line !== "") return true;
    return idx > 0 && arr[idx - 1] !== "";
  });

  return lines.join("\n");
}

/**
 * Formats a polite, school-branded WhatsApp fee reminder with outstanding balance & bank details.
 */
export function buildFeeReminderWhatsAppText({
  record,
  student,
  className = "",
  school = {},
  termLabel = "",
  appOrigin = "https://sqoolpilot.com",
}) {
  if (!record) return "";
  const schoolName = school?.name || "School";
  const studentName = student?.full_name || "your child";
  const parentGreeting = record.parent_name || student?.parent_name || "Parent/Guardian";
  const due = Number(record.amount_due || 0);
  const paid = Number(record.amount_paid || 0);
  const balance = Math.max(0, due - paid);

  const lines = [
    `Hello ${parentGreeting},`,
    "",
    `This is a gentle reminder from *${schoolName}* regarding *${studentName}*${className ? ` (${className})` : ""}'s school fees${termLabel ? ` for ${termLabel}` : ""}.`,
    "",
    `*Fee Item:* ${record.fee_name || "School Fees"}`,
    `*Amount Due:* ${fmtNaira(due)}`,
    paid > 0 ? `*Amount Paid:* ${fmtNaira(paid)}` : "",
    `*Outstanding Balance:* ${fmtNaira(balance)}`,
    record.due_date ? `*Due Date:* ${String(record.due_date).slice(0, 10)}` : "",
  ].filter(Boolean);

  if (school?.bank_name && school?.bank_account_number) {
    lines.push(
      "",
      `*Bank Details for Transfer:*`,
      `Bank: ${school.bank_name}`,
      `Account No: ${school.bank_account_number}`,
      school.bank_account_name ? `Account Name: ${school.bank_account_name}` : "",
      school.bank_payment_note ? `Note: ${school.bank_payment_note}` : ""
    );
  }

  lines.push(
    "",
    `After payment, please upload your receipt in the Parent Portal:\n${appOrigin}/parent/fees`,
    "",
    `Thank you,\n*${schoolName}*`
  );

  return lines.filter((l) => l !== undefined && l !== null).join("\n");
}
