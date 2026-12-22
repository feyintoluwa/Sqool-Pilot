import { jsPDF } from "jspdf";

export const DEFAULT_GRADING_KEY = [
  { grade: "A1", min: 75, max: 100, remark: "Excellent" },
  { grade: "B2", min: 70, max: 74, remark: "Very Good" },
  { grade: "B3", min: 65, max: 69, remark: "Good" },
  { grade: "C4", min: 60, max: 64, remark: "Credit" },
  { grade: "C5", min: 55, max: 59, remark: "Credit" },
  { grade: "C6", min: 50, max: 54, remark: "Credit" },
  { grade: "D7", min: 45, max: 49, remark: "Pass" },
  { grade: "E8", min: 40, max: 44, remark: "Fair" },
  { grade: "F9", min: 0, max: 39, remark: "Poor" },
];

export const CHARACTER_TRAITS = [
  "Punctuality",
  "Honesty",
  "Reliability",
  "Politeness",
  "Attentiveness",
  "Initiative",
  "Self-Control",
  "Co-operation",
  "Respect",
  "Perseverance",
];

export const SKILL_TRAITS = [
  "Speech",
  "Fluency",
  "Drawing",
  "Industries",
  "Leadership",
  "Attendance",
];

async function loadImageAsDataUrl(url) {
  if (!url) return null;
  try {
    const resp = await fetch(url, { mode: "cors" });
    if (!resp.ok) return null;
    const blob = await resp.blob();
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

function detectImageFormat(dataUrl) {
  if (!dataUrl) return "PNG";
  if (dataUrl.startsWith("data:image/jpeg") || dataUrl.startsWith("data:image/jpg")) return "JPEG";
  return "PNG";
}

function clipText(doc, text, maxWidthMm) {
  const str = String(text ?? "");
  if (!str) return "";
  if (doc.getTextWidth(str) <= maxWidthMm) return str;
  let trimmed = str;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}…`) > maxWidthMm) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

/**
 * Draws a single student's official A4 portrait report card onto an existing jsPDF instance.
 */
function renderReportCardPage(doc, reportCard, { logoDataUrl = null, sigDataUrl = null } = {}) {
  const {
    student = {},
    school = {},
    session = "",
    term = "",
    term_key = "",
    weights = { ca1: 20, ca2: 20, exam: 60 },
    grading_key = DEFAULT_GRADING_KEY,
    subjects = [],
    attendance = {},
    ratings = {},
    comments = {},
    summary = {},
  } = reportCard || {};

  const pageW = 210;
  const margin = 10;
  const usableW = pageW - margin * 2; // 190mm

  const ROYAL_BLUE = [30, 82, 232]; // #1E52E8
  const TINT_BLUE = [225, 232, 253]; // #E1E8FD
  const ROW_ALT = [244, 247, 254]; // #F4F7FE
  const BORDER_GRAY = [148, 159, 183]; // #949FB7
  const TEXT_DARK = [25, 27, 35];
  const TEXT_MUTED = [75, 85, 99];

  const setBorder = () => {
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.25);
  };

  const drawSectionBar = (yPos, xPos, width, title) => {
    doc.setFillColor(...ROYAL_BLUE);
    doc.rect(xPos, yPos, width, 5.6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(title, xPos + 2.5, yPos + 3.9);
    return yPos + 5.6;
  };

  let y = 10;

  // ── 1. Top Letterhead (Logo Box + Centered School Identity) ────────────────
  const logoSize = 19;
  setBorder();
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, y, logoSize, logoSize, "FD");
  if (logoDataUrl) {
    try {
      doc.addImage(
        logoDataUrl,
        detectImageFormat(logoDataUrl),
        margin + 1,
        y + 1,
        logoSize - 2,
        logoSize - 2
      );
    } catch {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...TEXT_MUTED);
      doc.text("LOGO", margin + logoSize / 2, y + logoSize / 2 + 1, { align: "center" });
    }
  } else {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...TEXT_MUTED);
    doc.text("LOGO", margin + logoSize / 2, y + logoSize / 2 + 1, { align: "center" });
  }

  const headerCenterX = pageW / 2 + 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...ROYAL_BLUE);
  doc.text(
    clipText(doc, String(school.name || "SCHOOL NAME").toUpperCase(), usableW - logoSize - 8),
    headerCenterX,
    y + 6.5,
    { align: "center" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXT_DARK);
  if (school.address) {
    doc.text(clipText(doc, school.address, usableW - logoSize - 8), headerCenterX, y + 11.8, {
      align: "center",
    });
  }

  const contactParts = [
    school.phone ? `Tel: ${school.phone}` : null,
    school.email ? `Email: ${school.email}` : null,
  ].filter(Boolean);
  if (contactParts.length > 0) {
    doc.setFontSize(8);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      clipText(doc, contactParts.join("  |  "), usableW - logoSize - 8),
      headerCenterX,
      y + 16.5,
      { align: "center" }
    );
  }

  y += logoSize + 2.5;

  // ── 2. Report Card Title Banner + Term / Session Strip ─────────────────────
  doc.setFillColor(...ROYAL_BLUE);
  doc.rect(margin, y, usableW, 6.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text("STUDENT TERMLY REPORT CARD", pageW / 2, y + 4.5, { align: "center" });
  y += 6.5;

  setBorder();
  doc.setFillColor(...TINT_BLUE);
  doc.rect(margin, y, usableW, 5.8, "FD");

  const resolvedTermKey =
    term_key ||
    (/second|2/i.test(term) ? "term_2" : /third|3/i.test(term) ? "term_3" : "term_1");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_DARK);
  doc.text("Term:", margin + 2.5, y + 3.9);

  const termChecks = [
    { key: "term_1", label: "First", x: margin + 14 },
    { key: "term_2", label: "Second", x: margin + 31 },
    { key: "term_3", label: "Third", x: margin + 51 },
  ];
  termChecks.forEach((tc) => {
    const checked = resolvedTermKey === tc.key;
    doc.setDrawColor(...TEXT_DARK);
    doc.setFillColor(255, 255, 255);
    doc.rect(tc.x, y + 1.4, 3, 3, "FD");
    if (checked) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(...ROYAL_BLUE);
      doc.text("X", tc.x + 1.5, y + 3.75, { align: "center" });
    }
    doc.setFont("helvetica", checked ? "bold" : "normal");
    doc.setFontSize(8);
    doc.setTextColor(...TEXT_DARK);
    doc.text(tc.label, tc.x + 4.3, y + 3.9);
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Session:", margin + 124, y + 3.9);
  doc.setFont("helvetica", "normal");
  doc.text(String(session || "20____ / 20____"), margin + 138, y + 3.9);

  y += 7.8;

  // ── 3. STUDENT DETAILS ─────────────────────────────────────────────────────
  y = drawSectionBar(y, margin, usableW, "STUDENT DETAILS");

  const classDisplay = student.department
    ? `${student.class_name || "—"} (${student.department})`
    : student.class_name || "—";

  const detailRows = [
    [
      "Student's Name",
      student.full_name || "—",
      "Class",
      classDisplay,
    ],
    [
      "Sex",
      student.sex || student.gender || "—",
      "Age",
      student.age !== undefined && student.age !== null ? String(student.age) : "—",
    ],
    [
      "Number in Class",
      String(summary.number_in_class ?? summary.total_students ?? "—"),
      "Position in Class",
      String(summary.class_position_ordinal || summary.class_position || "—"),
    ],
    [
      "Class Average",
      summary.class_average !== undefined ? `${summary.class_average}%` : "—",
      "Cumulative Score",
      String(summary.cumulative_score ?? summary.total_marks ?? "—"),
    ],
  ];

  const dWidths = [35, 60, 35, 60]; // sum = 190mm
  const dRowH = 5.4;
  detailRows.forEach((r) => {
    let x = margin;
    r.forEach((cellVal, idx) => {
      const isLabel = idx % 2 === 0;
      setBorder();
      doc.setFillColor(...(isLabel ? TINT_BLUE : [255, 255, 255]));
      doc.rect(x, y, dWidths[idx], dRowH, "FD");
      doc.setFont("helvetica", isLabel ? "bold" : "normal");
      doc.setFontSize(8);
      doc.setTextColor(...TEXT_DARK);
      doc.text(clipText(doc, cellVal, dWidths[idx] - 4), x + 2.2, y + 3.7);
      x += dWidths[idx];
    });
    y += dRowH;
  });

  y += 2.2;

  // ── 4. ACADEMIC PERFORMANCE ────────────────────────────────────────────────
  y = drawSectionBar(y, margin, usableW, "ACADEMIC PERFORMANCE");

  const colW = [64, 18, 18, 18, 20, 18, 34]; // sum = 190mm
  const headH = 7.4;
  let hx = margin;
  const colHeaders = [
    ["SUBJECT", ""],
    ["TEST 1", `(${weights.ca1 ?? 20})`],
    ["TEST 2", `(${weights.ca2 ?? 20})`],
    ["EXAM", `(${weights.exam ?? 60})`],
    ["TOTAL", "(100)"],
    ["GRADE", ""],
    ["REMARK", ""],
  ];

  colHeaders.forEach(([line1, line2], idx) => {
    setBorder();
    doc.setFillColor(...TINT_BLUE);
    doc.rect(hx, y, colW[idx], headH, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...ROYAL_BLUE);
    if (line2) {
      doc.text(line1, hx + colW[idx] / 2, y + 3.2, { align: "center" });
      doc.text(line2, hx + colW[idx] / 2, y + 6.1, { align: "center" });
    } else {
      doc.text(line1, hx + colW[idx] / 2, y + 4.7, { align: "center" });
    }
    hx += colW[idx];
  });
  y += headH;

  const enrolledSubjects = Array.isArray(subjects) ? subjects.filter(Boolean) : [];
  const targetRowCount = enrolledSubjects.length;
  const sRowH = targetRowCount > 14 ? 4.3 : targetRowCount > 12 ? 4.7 : 5.2;

  for (let i = 0; i < targetRowCount; i++) {
    const s = enrolledSubjects[i];
    const isAlt = i % 2 === 1;
    let sx = margin;
    const cells = [s.subject, s.ca1, s.ca2, s.exam, s.total, s.grade, s.remark];

    cells.forEach((val, cIdx) => {
      setBorder();
      doc.setFillColor(...(isAlt ? ROW_ALT : [255, 255, 255]));
      doc.rect(sx, y, colW[cIdx], sRowH, "FD");
      doc.setFont("helvetica", cIdx === 4 || cIdx === 5 ? "bold" : "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(...TEXT_DARK);
      const txt = clipText(doc, val, colW[cIdx] - 3);
      if (cIdx === 0) {
        doc.text(txt, sx + 2.2, y + sRowH - 1.5);
      } else {
        doc.text(txt, sx + colW[cIdx] / 2, y + sRowH - 1.5, { align: "center" });
      }
      sx += colW[cIdx];
    });
    y += sRowH;
  }

  // Grand Total / Percentage / Overall Grade strip
  const sumRowH = 5.6;
  const sum1Cells = [
    { w: 28, label: true, text: "Grand Total" },
    { w: 35, label: false, text: `${summary.total_marks ?? 0} / ${summary.max_possible ?? 0}` },
    { w: 31, label: true, text: "Percentage (%)" },
    { w: 33, label: false, text: `${summary.average ?? 0}%` },
    { w: 29, label: true, text: "Overall Grade" },
    { w: 34, label: false, text: String(summary.overall_grade || "—") },
  ];
  let sumX = margin;
  sum1Cells.forEach((c) => {
    setBorder();
    doc.setFillColor(...(c.label ? TINT_BLUE : [255, 255, 255]));
    doc.rect(sumX, y, c.w, sumRowH, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...TEXT_DARK);
    if (c.label) {
      doc.text(c.text, sumX + 2, y + 3.8);
    } else {
      doc.text(c.text, sumX + c.w / 2, y + 3.8, { align: "center" });
    }
    sumX += c.w;
  });
  y += sumRowH + 1.6;

  // Times School Opened / Times Present / Times Absent strip
  const sum2Cells = [
    { w: 39, label: true, text: "Times School Opened" },
    {
      w: 24,
      label: false,
      text: attendance.times_opened !== undefined ? String(attendance.times_opened) : "—",
    },
    { w: 31, label: true, text: "Times Present" },
    {
      w: 33,
      label: false,
      text: attendance.times_present !== undefined ? String(attendance.times_present) : "—",
    },
    { w: 29, label: true, text: "Times Absent" },
    {
      w: 34,
      label: false,
      text: attendance.times_absent !== undefined ? String(attendance.times_absent) : "—",
    },
  ];
  let attX = margin;
  sum2Cells.forEach((c) => {
    setBorder();
    doc.setFillColor(...(c.label ? TINT_BLUE : [255, 255, 255]));
    doc.rect(attX, y, c.w, sumRowH, "FD");
    doc.setFont("helvetica", c.label ? "bold" : "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(...TEXT_DARK);
    if (c.label) {
      doc.text(c.text, attX + 2, y + 3.8);
    } else {
      doc.text(c.text, attX + c.w / 2, y + 3.8, { align: "center" });
    }
    attX += c.w;
  });
  y += sumRowH + 2.5;

  // ── 5. Split Section: BEHAVIOUR AND SKILLS RATING (Left) + GRADING KEY (Right)
  const splitTopY = y;
  const leftW = 118;
  const gapW = 4;
  const rightX = margin + leftW + gapW;
  const rightW = usableW - leftW - gapW; // 68mm

  // Left: Behaviour and Skills Rating
  let leftY = drawSectionBar(splitTopY, margin, leftW, "BEHAVIOUR AND SKILLS RATING");
  const bCols = [41, 18, 41, 18]; // sum = 118mm
  const bHeadH = 5.0;
  let bx = margin;
  ["CHARACTER", "RATING", "SKILLS", "RATING"].forEach((h, idx) => {
    setBorder();
    doc.setFillColor(...TINT_BLUE);
    doc.rect(bx, leftY, bCols[idx], bHeadH, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...ROYAL_BLUE);
    doc.text(h, bx + bCols[idx] / 2, leftY + 3.5, { align: "center" });
    bx += bCols[idx];
  });
  leftY += bHeadH;

  const bRowH = 4.3;
  const charMap = ratings?.character || {};
  const skillMap = ratings?.skills || {};
  for (let i = 0; i < CHARACTER_TRAITS.length; i++) {
    const cTrait = CHARACTER_TRAITS[i] || "";
    const sTrait = SKILL_TRAITS[i] || "";
    const cVal = cTrait ? charMap[cTrait] || "" : "";
    const sVal = sTrait ? skillMap[sTrait] || "" : "";
    const rowCells = [cTrait, cVal, sTrait, sVal];

    let rx = margin;
    rowCells.forEach((val, idx) => {
      setBorder();
      doc.setFillColor(255, 255, 255);
      doc.rect(rx, leftY, bCols[idx], bRowH, "FD");
      if (val) {
        doc.setFont("helvetica", idx % 2 === 1 ? "bold" : "normal");
        doc.setFontSize(7.3);
        doc.setTextColor(...TEXT_DARK);
        if (idx % 2 === 0) {
          doc.text(val, rx + 2, leftY + 3.1);
        } else {
          doc.text(String(val), rx + bCols[idx] / 2, leftY + 3.1, { align: "center" });
        }
      }
      rx += bCols[idx];
    });
    leftY += bRowH;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(
    "Rating key: A = Excellent   B = Very Good   C = Good   D = Fair   E = Poor",
    margin + 0.5,
    leftY + 3.3
  );
  const leftBottomY = leftY + 4.5;

  // Right: Grading Key
  let rightY = drawSectionBar(splitTopY, rightX, rightW, "GRADING KEY");
  const gCols = [21, 16, 31]; // sum = 68mm
  let gx = rightX;
  ["SCORE", "GRADE", "REMARK"].forEach((h, idx) => {
    setBorder();
    doc.setFillColor(...TINT_BLUE);
    doc.rect(gx, rightY, gCols[idx], bHeadH, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...ROYAL_BLUE);
    doc.text(h, gx + gCols[idx] / 2, rightY + 3.5, { align: "center" });
    gx += gCols[idx];
  });
  rightY += bHeadH;

  const keyList =
    Array.isArray(grading_key) && grading_key.length > 0 ? grading_key : DEFAULT_GRADING_KEY;
  const gRowH = Math.min(5.2, 43 / Math.max(keyList.length, 1));
  keyList.forEach((band) => {
    let kx = rightX;
    const bandCells = [`${band.min}–${band.max}`, band.grade || "", band.remark || ""];
    bandCells.forEach((val, idx) => {
      setBorder();
      doc.setFillColor(255, 255, 255);
      doc.rect(kx, rightY, gCols[idx], gRowH, "FD");
      doc.setFont("helvetica", idx === 1 ? "bold" : "normal");
      doc.setFontSize(7.3);
      doc.setTextColor(...TEXT_DARK);
      if (idx === 1) {
        doc.text(String(val), kx + gCols[idx] / 2, rightY + gRowH - 1.3, { align: "center" });
      } else {
        doc.text(clipText(doc, val, gCols[idx] - 3), kx + 2, rightY + gRowH - 1.3);
      }
      kx += gCols[idx];
    });
    rightY += gRowH;
  });

  y = Math.max(leftBottomY, rightY) + 2;

  // ── 6. COMMENTS ────────────────────────────────────────────────────────────
  y = drawSectionBar(y, margin, usableW, "COMMENTS");
  const cLabelW = 58;
  const cValW = usableW - cLabelW;

  const commentRows = [
    {
      label: "Class Teacher's Comment",
      value: comments.class_teacher_comment || summary.overall_remark || "",
      h: 7.5,
    },
    {
      label: "Class Teacher's Signature / Date",
      value: comments.class_teacher_signature_date || "",
      h: 5.5,
    },
    {
      label: "Next Term Resumption Date",
      value: comments.next_term_resumption_date || school.next_term_resumption_date || "",
      h: 5.5,
    },
  ];

  commentRows.forEach((cr) => {
    setBorder();
    doc.setFillColor(...TINT_BLUE);
    doc.rect(margin, y, cLabelW, cr.h, "FD");
    doc.setFillColor(255, 255, 255);
    doc.rect(margin + cLabelW, y, cValW, cr.h, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...TEXT_DARK);
    doc.text(cr.label, margin + 2.2, y + cr.h / 2 + 1);

    if (cr.value) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text(clipText(doc, cr.value, cValW - 5), margin + cLabelW + 2.5, y + cr.h / 2 + 1);
    }
    y += cr.h;
  });

  y += 2.2;

  // ── 7. PRINCIPAL'S SIGNATURE & DATE ────────────────────────────────────────
  const sigW = 124;
  const dateW = usableW - sigW;
  const sigHeadH = 5.0;
  const sigBodyH = Math.max(10, Math.min(13.5, 290 - y - sigHeadH));

  setBorder();
  doc.setFillColor(...TINT_BLUE);
  doc.rect(margin, y, sigW, sigHeadH, "FD");
  doc.rect(margin + sigW, y, dateW, sigHeadH, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  doc.setTextColor(...TEXT_DARK);
  const sigHeading = String(school.signatory_label || "PRINCIPAL'S SIGNATURE").toUpperCase();
  doc.text(sigHeading, margin + 2.2, y + 3.5);
  doc.text("DATE", margin + sigW + 2.2, y + 3.5);
  y += sigHeadH;

  setBorder();
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, y, sigW, sigBodyH, "FD");
  doc.rect(margin + sigW, y, dateW, sigBodyH, "FD");

  if (sigDataUrl) {
    try {
      doc.addImage(
        sigDataUrl,
        detectImageFormat(sigDataUrl),
        margin + 4,
        y + 1,
        36,
        sigBodyH - 2
      );
    } catch (_) {}
  }

  const dateText = comments.issue_date || school.issue_date || "";
  if (dateText) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXT_DARK);
    doc.text(String(dateText), margin + sigW + 3, y + sigBodyH / 2 + 1);
  }
}

/**
 * Generates and downloads a single A4 portrait PDF matching the official
 * "STUDENT TERMLY REPORT CARD" Nigerian school template.
 */
export async function downloadReportCardPdf(reportCard) {
  const school = reportCard?.school || {};
  const [logoDataUrl, sigDataUrl] = await Promise.all([
    loadImageAsDataUrl(school.logo_url),
    loadImageAsDataUrl(school.principal_signature_url),
  ]);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  renderReportCardPage(doc, reportCard, { logoDataUrl, sigDataUrl });

  const safeStudent = String(reportCard?.student?.full_name || "Student")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_");
  const safeTerm = String(reportCard?.term || "Term")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_");

  doc.save(`Report_Card_${safeStudent}_${safeTerm}.pdf`);
}

/**
 * Generates and downloads a combined multi-page A4 PDF containing
 * one report card page per student in `reportCards`.
 * Reuses loaded school logo & signature images across all pages.
 */
export async function downloadBulkReportCardsPdf(reportCards, filename = "Class_Report_Cards.pdf") {
  const list = Array.isArray(reportCards) ? reportCards.filter(Boolean) : [];
  if (list.length === 0) return;

  const imageCache = new Map();
  const getCachedImage = async (url) => {
    if (!url) return null;
    if (imageCache.has(url)) return imageCache.get(url);
    const dataUrl = await loadImageAsDataUrl(url);
    imageCache.set(url, dataUrl);
    return dataUrl;
  };

  // Preload unique school logo / signature URLs once
  const uniqueUrls = new Set();
  list.forEach((rc) => {
    if (rc?.school?.logo_url) uniqueUrls.add(rc.school.logo_url);
    if (rc?.school?.principal_signature_url) uniqueUrls.add(rc.school.principal_signature_url);
  });
  await Promise.all([...uniqueUrls].map((u) => getCachedImage(u)));

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  list.forEach((rc, idx) => {
    if (idx > 0) doc.addPage();
    renderReportCardPage(doc, rc, {
      logoDataUrl: rc?.school?.logo_url ? imageCache.get(rc.school.logo_url) : null,
      sigDataUrl: rc?.school?.principal_signature_url
        ? imageCache.get(rc.school.principal_signature_url)
        : null,
    });
  });

  const safeName = String(filename || "Class_Report_Cards.pdf")
    .replace(/[^a-zA-Z0-9._-]+/g, "_");
  doc.save(safeName.endsWith(".pdf") ? safeName : `${safeName}.pdf`);
}
