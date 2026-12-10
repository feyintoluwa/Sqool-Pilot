import { jsPDF } from "jspdf";

/**
 * Generates and downloads a formatted A4 PDF report card from the payload
 * returned by the `generateReportCard` backend function.
 */
export function downloadReportCardPdf(reportCard) {
  const { student = {}, school = {}, session = "", term = "", subjects = [], summary = {} } =
    reportCard || {};

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const usableW = pageW - margin * 2;
  let y = 16;

  const ensureSpace = (needed = 12) => {
    if (y + needed > pageH - 16) {
      doc.addPage();
      y = 16;
    }
  };

  // ── School Header ──────────────────────────────────────────────────────────
  doc.setFillColor(10, 82, 212); // #0A52D4
  doc.rect(margin, y, usableW, 22, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(String(school.name || "School").toUpperCase(), pageW / 2, y + 8, { align: "center" });

  doc.setFontSize(10);
  doc.text("STUDENT REPORT CARD", pageW / 2, y + 14, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const subHeader = [session ? `Session: ${session}` : null, term || null].filter(Boolean).join("  |  ");
  doc.text(subHeader, pageW / 2, y + 19, { align: "center" });
  y += 27;

  // ── Student Information Box ────────────────────────────────────────────────
  doc.setDrawColor(195, 198, 215);
  doc.setFillColor(244, 247, 252);
  doc.rect(margin, y, usableW, 18, "FD");

  const colMid = margin + usableW / 2;
  doc.setFontSize(9);
  doc.setTextColor(25, 27, 35);

  doc.setFont("helvetica", "bold");
  doc.text("Student Name:", margin + 4, y + 6.5);
  doc.setFont("helvetica", "normal");
  doc.text(String(student.full_name || "—"), margin + 30, y + 6.5);

  doc.setFont("helvetica", "bold");
  doc.text("Admission No.:", colMid + 2, y + 6.5);
  doc.setFont("helvetica", "normal");
  doc.text(String(student.admission_number || "—"), colMid + 28, y + 6.5);

  doc.setFont("helvetica", "bold");
  doc.text("Class:", margin + 4, y + 13);
  doc.setFont("helvetica", "normal");
  doc.text(String(student.class_name || "—"), margin + 30, y + 13);

  doc.setFont("helvetica", "bold");
  doc.text("Gender:", colMid + 2, y + 13);
  doc.setFont("helvetica", "normal");
  const genderStr = student.gender
    ? String(student.gender).charAt(0).toUpperCase() + String(student.gender).slice(1)
    : "—";
  doc.text(genderStr, colMid + 28, y + 13);
  y += 24;

  // ── Subjects Table ─────────────────────────────────────────────────────────
  const headers = ["Subject", "CA 1 /20", "CA 2 /20", "Exam /60", "Total /100", "Grade", "Remark", "Teacher"];
  const colWidths = [46, 16, 16, 17, 19, 14, 24, 30]; // sum = 182 = usableW (210 - 28)
  const rowH = 7.5;

  const drawRow = (cells, isHeader, isAlt) => {
    ensureSpace(rowH + 2);
    let x = margin;

    if (isHeader) {
      doc.setFillColor(25, 27, 35);
      doc.rect(margin, y, usableW, rowH, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
    } else {
      doc.setFillColor(isAlt ? 243 : 255, isAlt ? 243 : 255, isAlt ? 254 : 255);
      doc.setDrawColor(195, 198, 215);
      doc.rect(margin, y, usableW, rowH, "FD");
      doc.setTextColor(25, 27, 35);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
    }

    cells.forEach((rawText, idx) => {
      const w = colWidths[idx];
      const text = String(rawText ?? "—");
      if (!isHeader && idx > 0) {
        doc.setDrawColor(195, 198, 215);
        doc.line(x, y, x, y + rowH);
      }
      if (!isHeader && (idx === 4 || idx === 5)) {
        doc.setFont("helvetica", "bold");
      } else if (!isHeader) {
        doc.setFont("helvetica", "normal");
      }

      const maxChars = Math.max(4, Math.floor(w / 1.8));
      const clipped = text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;

      if (idx === 0) {
        doc.text(clipped, x + 2.5, y + 5);
      } else {
        doc.text(clipped, x + w / 2, y + 5, { align: "center" });
      }
      x += w;
    });

    y += rowH;
  };

  drawRow(headers, true, false);
  subjects.forEach((s, idx) => {
    drawRow(
      [
        s.subject || "—",
        s.ca1 ?? 0,
        s.ca2 ?? 0,
        s.exam ?? 0,
        s.total ?? 0,
        s.grade || "—",
        s.remark || "—",
        s.teacher_name || "—",
      ],
      false,
      idx % 2 === 1
    );
  });
  y += 6;

  // ── Performance Summary Strip ──────────────────────────────────────────────
  ensureSpace(24);
  doc.setDrawColor(10, 82, 212);
  doc.setFillColor(244, 247, 252);
  doc.rect(margin, y, usableW, 20, "FD");

  const summaryItems = [
    ["TOTAL SCORE", `${summary.total_marks ?? 0} / ${summary.max_possible ?? 0}`],
    ["AVERAGE", `${summary.average ?? 0}%`],
    ["OVERALL GRADE", String(summary.overall_grade || "—")],
    ["CLASS POSITION", `${summary.class_position ?? "—"} / ${summary.total_students ?? "—"}`],
  ];
  const cellW = usableW / 4;
  summaryItems.forEach(([lbl, val], idx) => {
    const cx = margin + cellW * idx + cellW / 2;
    if (idx > 0) {
      doc.setDrawColor(195, 198, 215);
      doc.line(margin + cellW * idx, y, margin + cellW * idx, y + 20);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(10, 82, 212);
    doc.text(val, cx, y + 9, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(67, 70, 84);
    doc.text(lbl, cx, y + 15.5, { align: "center" });
  });
  y += 26;

  // ── Remarks Section ────────────────────────────────────────────────────────
  ensureSpace(26);
  const halfW = (usableW - 4) / 2;
  doc.setDrawColor(195, 198, 215);
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, y, halfW, 22, "FD");
  doc.rect(margin + halfW + 4, y, halfW, 22, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(67, 70, 84);
  doc.text("CLASS TEACHER'S REMARK", margin + 3, y + 5.5);
  doc.text("PRINCIPAL'S REMARK", margin + halfW + 7, y + 5.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(25, 27, 35);
  const teacherRemarkLines = doc.splitTextToSize(String(summary.overall_remark || "—"), halfW - 6);
  const principalRemarkLines = doc.splitTextToSize(String(summary.principal_remark || "—"), halfW - 6);
  doc.text(teacherRemarkLines.slice(0, 2), margin + 3, y + 12);
  doc.text(principalRemarkLines.slice(0, 2), margin + halfW + 7, y + 12);
  y += 32;

  // ── Signature & Footer ─────────────────────────────────────────────────────
  ensureSpace(22);
  const sigX = pageW - margin - 45;
  doc.setDrawColor(25, 27, 35);
  doc.line(sigX, y + 8, pageW - margin, y + 8);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(67, 70, 84);
  doc.text("PRINCIPAL'S SIGNATURE", sigX + 22.5, y + 13, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(115, 118, 134);
  doc.text(
    `Generated by ${school.name || "Sqool Pilot"} · Official Student Report Card`,
    pageW / 2,
    pageH - 10,
    { align: "center" }
  );

  const safeStudent = String(student.full_name || "Student")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_");
  const safeTerm = String(term || "Term")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_");

  doc.save(`Report_Card_${safeStudent}_${safeTerm}.pdf`);
}
