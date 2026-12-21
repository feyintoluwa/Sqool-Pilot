import { jsPDF } from "jspdf";
import { format } from "date-fns";
import { resolveR2Urls } from "@/lib/r2Client";

const METHOD_LABELS = {
  cash: "Cash",
  bank_transfer: "Bank Transfer",
  online: "Online Payment",
};

function fmtNaira(n) {
  return `NGN ${Number(n || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getReceiptNumber(payment) {
  const tail = String(payment?.id || "000000").slice(-6).toUpperCase();
  return `RCT-${tail}`;
}

async function urlToDataUrl(url) {
  if (!url) return null;
  if (url.startsWith("data:")) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Generates and downloads a branded A4 Payment Receipt PDF (RCT-XXXXXX)
 * with school logo, student details, fee breakdown, balance, and optional signature.
 */
export async function downloadPaymentReceiptPdf({
  payment,
  record,
  student,
  className = "—",
  sessionName = "",
  termLabel = "",
  school = {},
}) {
  if (!payment || !record) {
    throw new Error("Payment and fee record details are required.");
  }

  // Resolve private R2 logo & signature to data URLs so jsPDF can embed them cleanly
  const assetKeys = [school?.logo_url, school?.principal_signature_url].filter(Boolean);
  let resolvedAssets = {};
  if (assetKeys.length > 0) {
    try {
      resolvedAssets = await resolveR2Urls(assetKeys, { includeData: true });
    } catch {
      resolvedAssets = {};
    }
  }

  const [logoData, sigData] = await Promise.all([
    urlToDataUrl(resolvedAssets[school?.logo_url] || school?.logo_url),
    urlToDataUrl(resolvedAssets[school?.principal_signature_url] || school?.principal_signature_url),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 16;
  const usableW = pageW - margin * 2;
  const receiptNo = getReceiptNumber(payment);

  // ── Top Royal Blue Brand Header Band ─────────────────────────────────────
  doc.setFillColor(10, 82, 212); // #0A52D4
  doc.rect(0, 0, pageW, 38, "F");

  let headerTextX = margin;
  if (logoData) {
    try {
      const fmt = logoData.includes("image/png") ? "PNG" : "JPEG";
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, 8, 22, 22, "F");
      doc.addImage(logoData, fmt, margin + 1.5, 9.5, 19, 19);
      headerTextX = margin + 27;
    } catch {
      headerTextX = margin;
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(String(school?.name || "SQOOL PILOT SCHOOL").toUpperCase(), headerTextX, 16);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const subParts = [school?.address, school?.phone, school?.email].filter(Boolean);
  if (subParts.length > 0) {
    doc.text(subParts.join("  ·  ").slice(0, 82), headerTextX, 22.5);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("OFFICIAL FEE PAYMENT RECEIPT", headerTextX, 30);

  // Right-aligned Receipt Number
  doc.setFont("courier", "bold");
  doc.setFontSize(11);
  doc.text(receiptNo, pageW - margin, 16, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    `Date: ${payment.payment_date || format(new Date(), "yyyy-MM-dd")}`,
    pageW - margin,
    22.5,
    { align: "right" }
  );

  // ── Status Banner ────────────────────────────────────────────────────────
  let y = 48;
  const due = Number(record.amount_due || 0);
  const paid = Number(record.amount_paid || 0);
  const balance = Math.max(0, due - paid);
  const isPaidFull = balance <= 0;

  doc.setDrawColor(195, 198, 215);
  doc.setFillColor(244, 247, 252);
  doc.rect(margin, y, usableW, 28, "FD");

  doc.setTextColor(67, 70, 84);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("RECEIVED FROM / STUDENT", margin + 4, y + 6);
  doc.text("CLASS & SESSION", margin + usableW * 0.55, y + 6);

  doc.setTextColor(25, 27, 35);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(String(student?.full_name || "Student"), margin + 4, y + 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(67, 70, 84);
  doc.text(
    student?.admission_number ? `Admission No: ${student.admission_number}` : "Active Student",
    margin + 4,
    y + 19
  );
  if (record.parent_name || payment.submitted_by_email) {
    doc.text(
      `Parent/Payer: ${record.parent_name || payment.submitted_by_email}`,
      margin + 4,
      y + 24.5
    );
  }

  doc.setTextColor(25, 27, 35);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(String(className || "—"), margin + usableW * 0.55, y + 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(67, 70, 84);
  doc.text(
    [sessionName, termLabel].filter(Boolean).join(" · ") || "Current Term",
    margin + usableW * 0.55,
    y + 19
  );

  // Paid/Partial Stamp
  if (isPaidFull) {
    doc.setFillColor(220, 252, 231);
    doc.setTextColor(20, 83, 45);
  } else {
    doc.setFillColor(254, 243, 199);
    doc.setTextColor(120, 53, 15);
  }
  doc.rect(margin + usableW * 0.55, y + 21, 38, 5.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text(
    isPaidFull ? "PAID IN FULL" : "PARTIAL PAYMENT",
    margin + usableW * 0.55 + 19,
    y + 24.8,
    { align: "center" }
  );

  // ── Payment Summary Table ────────────────────────────────────────────────
  y += 38;
  doc.setFillColor(10, 82, 212);
  doc.rect(margin, y, usableW, 8, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("DESCRIPTION", margin + 4, y + 5.5);
  doc.text("AMOUNT", pageW - margin - 4, y + 5.5, { align: "right" });
  y += 8;

  const rows = [];
  if (Number(record.discount_amount || 0) > 0 && Number(record.original_amount_due || 0) > 0) {
    rows.push([`${record.fee_name} (Base Fee)`, fmtNaira(record.original_amount_due), false]);
    rows.push([
      `Discount / Waiver${record.discount_reason ? ` (${record.discount_reason})` : ""}`,
      `- ${fmtNaira(record.discount_amount)}`,
      false,
    ]);
    rows.push(["Net Fee Payable", fmtNaira(due), false]);
  } else {
    rows.push([`${record.fee_name} — Total Fee Due`, fmtNaira(due), false]);
  }

  rows.push([`Amount Paid on ${payment.payment_date || "—"} (This Receipt)`, fmtNaira(payment.amount), true]);
  rows.push(["Total Paid to Date", fmtNaira(paid), false]);
  rows.push(["Outstanding Balance", fmtNaira(balance), true]);

  rows.forEach(([label, val, bold], idx) => {
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 253);
    doc.setDrawColor(215, 218, 228);
    doc.rect(margin, y, usableW, 9, "FD");
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(9);
    doc.setTextColor(25, 27, 35);
    doc.text(String(label), margin + 4, y + 6);
    doc.setFont("courier", bold ? "bold" : "normal");
    doc.text(String(val), pageW - margin - 4, y + 6, { align: "right" });
    y += 9;
  });

  // ── Payment Details Box ──────────────────────────────────────────────────
  y += 8;
  doc.setDrawColor(195, 198, 215);
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, y, usableW, 24, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(67, 70, 84);
  doc.text("PAYMENT METHOD", margin + 4, y + 6);
  doc.text("REFERENCE NO.", margin + usableW * 0.36, y + 6);
  doc.text("VERIFIED / RECORDED BY", margin + usableW * 0.68, y + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(25, 27, 35);
  doc.text(
    METHOD_LABELS[payment.payment_method] || payment.payment_method || "Cash",
    margin + 4,
    y + 12.5
  );
  doc.text(String(payment.reference_number || "—"), margin + usableW * 0.36, y + 12.5);
  doc.text(
    String(payment.verified_by || payment.recorded_by || "School Administration").slice(0, 28),
    margin + usableW * 0.68,
    y + 12.5
  );

  if (payment.notes) {
    doc.setFontSize(8);
    doc.setTextColor(91, 95, 112);
    doc.text(`Notes: ${String(payment.notes).slice(0, 95)}`, margin + 4, y + 20);
  }

  // ── Signature & Footer ───────────────────────────────────────────────────
  y += 38;
  if (sigData) {
    try {
      const fmt = sigData.includes("image/png") ? "PNG" : "JPEG";
      doc.addImage(sigData, fmt, margin + 2, y - 10, 34, 14);
    } catch {
      // ignore signature image errors
    }
  }
  doc.setDrawColor(130, 134, 150);
  doc.line(margin, y + 6, margin + 56, y + 6);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(67, 70, 84);
  doc.text("Authorized School Signature", margin, y + 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(115, 118, 134);
  doc.text(
    `Generated via Sqool Pilot · ${format(new Date(), "dd MMM yyyy, HH:mm")} · ${receiptNo}`,
    pageW / 2,
    284,
    { align: "center" }
  );

  const safeStudent = String(student?.full_name || "Student")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  doc.save(`${receiptNo}_${safeStudent}.pdf`);
}
