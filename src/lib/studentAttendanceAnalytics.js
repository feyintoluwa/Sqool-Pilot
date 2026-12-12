import { format, parseISO, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";
import { jsPDF } from "jspdf";
import { classifyDate, getExpectedSchoolDays, countNonSchoolDays } from "@/lib/schoolCalendar";

/**
 * Normalize raw student attendance status into the 3 clean student statuses:
 * "present" | "absent" | "excused" | "unmarked"
 * Legacy "late" records count as present for student attendance registers.
 */
export function normalizeStudentStatus(status) {
  if (!status) return "unmarked";
  const s = String(status).toLowerCase();
  if (s === "present" || s === "late") return "present";
  if (s === "excused") return "excused";
  if (s === "absent") return "absent";
  return "unmarked";
}

/**
 * Parse a class name such as "JSS1A", "SS2 B", "Primary 4 Gold", "Grade 10B",
 * or "JSS1" into a clean { baseClass, arm } pair without requiring new schema.
 */
export function parseClassAndArm(className) {
  const raw = String(className || "").trim();
  if (!raw) return { baseClass: "Unassigned", arm: "—" };

  // Pattern 1: "JSS1A", "SS2B", "PRY3C", "G10B" (ends with digit + single letter)
  const compactMatch = raw.match(/^(.*?\d)\s*([A-Za-z])$/);
  if (compactMatch) {
    return {
      baseClass: compactMatch[1].trim(),
      arm: compactMatch[2].toUpperCase(),
    };
  }

  // Pattern 2: "JSS 1 - Gold", "Primary 4 Blue", "SS 2 Science"
  const spacedArmMatch = raw.match(/^(.*?\d)\s*[-–/ ]\s*([A-Za-z][A-Za-z0-9]*)$/);
  if (spacedArmMatch) {
    return {
      baseClass: spacedArmMatch[1].trim(),
      arm: spacedArmMatch[2].trim(),
    };
  }

  return { baseClass: raw, arm: "—" };
}

/**
 * Return the student's effective admission date string ("yyyy-MM-dd") if set.
 */
export function getStudentAdmissionDate(student) {
  if (!student?.admission_date) return null;
  const s = String(student.admission_date).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

/**
 * True if the student was admitted on or before dateStr (or has no admission_date set).
 */
export function isStudentAdmittedOnDate(student, dateStr) {
  const adm = getStudentAdmissionDate(student);
  if (!adm || !dateStr) return true;
  return dateStr >= adm;
}

/**
 * Build a deduplicated map of attendance records keyed by `${student_id}::${date}`.
 * If duplicates exist in historical data, keeps the latest updated/created record.
 */
export function buildAttendanceLookup(records) {
  const map = new Map();
  for (const r of records || []) {
    if (!r?.student_id || !r?.date) continue;
    const key = `${r.student_id}::${r.date}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, r);
    } else {
      const existingTs = existing.updated_date || existing.created_date || "";
      const nextTs = r.updated_date || r.created_date || "";
      if (nextTs >= existingTs) map.set(key, r);
    }
  }
  return map;
}

/**
 * Compute comprehensive attendance metrics for a single student over a list of
 * scheduled school days (already filtered to exclude weekends, holidays & closures).
 */
export function computeStudentAttendanceMetrics(student, expectedDays, attendanceLookup) {
  const admissionDate = getStudentAdmissionDate(student);
  const eligibleDays = admissionDate
    ? expectedDays.filter((d) => d >= admissionDate)
    : expectedDays;

  let present = 0;
  let absent = 0;
  let excused = 0;
  let unmarked = 0;
  let maxConsecutiveAbsent = 0;
  let currentConsecutiveAbsent = 0;

  const monthlyMap = new Map();

  for (const dateStr of eligibleDays) {
    const rec = attendanceLookup.get(`${student.id}::${dateStr}`);
    const norm = normalizeStudentStatus(rec?.status);
    const monthKey = dateStr.slice(0, 7);
    if (!monthlyMap.has(monthKey)) {
      monthlyMap.set(monthKey, {
        monthKey,
        scheduled: 0,
        present: 0,
        absent: 0,
        excused: 0,
      });
    }
    const m = monthlyMap.get(monthKey);
    m.scheduled += 1;

    if (norm === "present") {
      present += 1;
      m.present += 1;
      currentConsecutiveAbsent = 0;
    } else if (norm === "excused") {
      excused += 1;
      m.excused += 1;
      currentConsecutiveAbsent = 0;
    } else if (norm === "absent") {
      absent += 1;
      m.absent += 1;
      currentConsecutiveAbsent += 1;
      if (currentConsecutiveAbsent > maxConsecutiveAbsent) {
        maxConsecutiveAbsent = currentConsecutiveAbsent;
      }
    } else {
      unmarked += 1;
    }
  }

  const scheduledDays = eligibleDays.length;
  const recordedDays = present + absent + excused;
  // Use scheduledDays when available; percentage = present / scheduledDays
  // (excused absences are tracked separately from unexplained absences)
  const denominator = scheduledDays > 0 ? scheduledDays : recordedDays;
  const attendancePct =
    denominator > 0 ? Math.round((present / denominator) * 1000) / 10 : null;

  const monthlyBreakdown = Array.from(monthlyMap.values())
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
    .map((m) => ({
      ...m,
      label: formatMonthKey(m.monthKey),
      pct: m.scheduled > 0 ? Math.round((m.present / m.scheduled) * 1000) / 10 : 0,
    }));

  return {
    scheduledDays,
    recordedDays,
    present,
    absent,
    excused,
    unmarked,
    attendancePct,
    currentConsecutiveAbsent,
    maxConsecutiveAbsent,
    monthlyBreakdown,
  };
}

function formatMonthKey(yyyyMm) {
  try {
    return format(parseISO(`${yyyyMm}-01`), "MMMM yyyy");
  } catch {
    return yyyyMm;
  }
}

/**
 * Resolve date range { start, end, label } for analytics period selector:
 * daily | weekly | monthly | termly
 */
export function resolveAnalyticsRange({ period, referenceDate, activeTerm, todayStr }) {
  const ref = referenceDate ? parseISO(referenceDate) : new Date();
  if (period === "daily") {
    const d = format(ref, "yyyy-MM-dd");
    return { start: d, end: d, label: format(ref, "MMMM d, yyyy") };
  }
  if (period === "weekly") {
    const start = format(startOfWeek(ref, { weekStartsOn: 1 }), "yyyy-MM-dd");
    const rawEnd = format(endOfWeek(ref, { weekStartsOn: 1 }), "yyyy-MM-dd");
    const end = rawEnd > todayStr ? todayStr : rawEnd;
    return {
      start,
      end: end < start ? start : end,
      label: `${format(parseISO(start), "MMM d")} – ${format(parseISO(rawEnd), "MMM d, yyyy")}`,
    };
  }
  if (period === "monthly") {
    const start = format(startOfMonth(ref), "yyyy-MM-dd");
    const rawEnd = format(endOfMonth(ref), "yyyy-MM-dd");
    const end = rawEnd > todayStr ? todayStr : rawEnd;
    return {
      start,
      end: end < start ? start : end,
      label: format(ref, "MMMM yyyy"),
    };
  }
  // termly
  if (activeTerm?.start_date && activeTerm?.end_date) {
    const end = activeTerm.end_date > todayStr ? todayStr : activeTerm.end_date;
    return {
      start: activeTerm.start_date,
      end: end < activeTerm.start_date ? activeTerm.start_date : end,
      label: activeTerm.label || "Current Term",
    };
  }
  // Fallback: last 90 days
  const fallbackStart = format(startOfMonth(ref), "yyyy-MM-dd");
  return {
    start: fallbackStart,
    end: todayStr,
    label: "Current Term",
  };
}

/**
 * Build period trend points & class comparison rows for Analytics.
 */
export function computePeriodAnalytics({
  start,
  end,
  students,
  classes,
  attendanceLookup,
  calendarData,
}) {
  const expectedDays = getExpectedSchoolDays(start, end, calendarData);
  const nonSchoolCounts = countNonSchoolDays(start, end, calendarData);
  const activeStudents = students.filter((s) => s.status !== "inactive");

  const dailyTrend = expectedDays.map((dateStr) => {
    let eligible = 0;
    let present = 0;
    let absent = 0;
    let excused = 0;

    for (const s of activeStudents) {
      if (!isStudentAdmittedOnDate(s, dateStr)) continue;
      eligible += 1;
      const rec = attendanceLookup.get(`${s.id}::${dateStr}`);
      const norm = normalizeStudentStatus(rec?.status);
      if (norm === "present") present += 1;
      else if (norm === "excused") excused += 1;
      else if (norm === "absent") absent += 1;
    }

    const rate = eligible > 0 ? Math.round((present / eligible) * 1000) / 10 : 0;
    return {
      date: dateStr,
      label: dateStr.slice(5),
      eligible,
      present,
      absent,
      excused,
      rate,
    };
  });

  const classComparison = classes
    .map((cls) => {
      const clsStudents = activeStudents.filter((s) => s.class_id === cls.id);
      let totalExpected = 0;
      let present = 0;
      let absent = 0;
      let excused = 0;

      for (const s of clsStudents) {
        const m = computeStudentAttendanceMetrics(s, expectedDays, attendanceLookup);
        totalExpected += m.scheduledDays;
        present += m.present;
        absent += m.absent;
        excused += m.excused;
      }

      const rate =
        totalExpected > 0 ? Math.round((present / totalExpected) * 1000) / 10 : 0;
      return {
        classId: cls.id,
        className: cls.name,
        studentCount: clsStudents.length,
        totalExpected,
        present,
        absent,
        excused,
        rate,
      };
    })
    .filter((c) => c.studentCount > 0)
    .sort((a, b) => a.rate - b.rate);

  const totalPossible = dailyTrend.reduce((s, d) => s + d.eligible, 0);
  const totalPresent = dailyTrend.reduce((s, d) => s + d.present, 0);
  const totalAbsent = dailyTrend.reduce((s, d) => s + d.absent, 0);
  const totalExcused = dailyTrend.reduce((s, d) => s + d.excused, 0);
  const overallRate =
    totalPossible > 0 ? Math.round((totalPresent / totalPossible) * 1000) / 10 : 0;

  return {
    expectedDays,
    nonSchoolCounts,
    dailyTrend,
    classComparison,
    overallRate,
    totalPresent,
    totalAbsent,
    totalExcused,
    totalPossible,
  };
}

// ── Export Helpers (Excel .xls + PDF via jsPDF) ──────────────────────────

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Export tabular rows to an Excel-compatible .xls file.
 */
export function exportToExcel({ filename, sheetName = "Attendance", title, subtitle, headers, rows }) {
  const headerCells = headers
    .map(
      (h) =>
        `<th style="background:#0A52D4;color:#FFFFFF;font-weight:700;padding:8px;border:1px solid #C3C6D7;text-align:left;">${escapeHtml(h)}</th>`
    )
    .join("");
  const bodyRows = rows
    .map(
      (row) =>
        `<tr>${row
          .map(
            (cell) =>
              `<td style="padding:6px 8px;border:1px solid #D9D9E4;text-align:left;">${escapeHtml(cell)}</td>`
          )
          .join("")}</tr>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="UTF-8" />
<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
<x:Name>${escapeHtml(sheetName.slice(0, 31))}</x:Name>
<x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
</head>
<body>
  <h2 style="font-family:Arial,sans-serif;margin:0 0 4px 0;">${escapeHtml(title)}</h2>
  ${subtitle ? `<p style="font-family:Arial,sans-serif;color:#434654;margin:0 0 12px 0;">${escapeHtml(subtitle)}</p>` : ""}
  <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:12px;">
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".xls") ? filename : `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export tabular rows to a clean multi-page PDF using jsPDF.
 */
export function exportToPdf({ filename, schoolName, title, subtitle, summaryItems = [], headers, rows }) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const usableWidth = pageWidth - margin * 2;
  let y = 16;

  // Royal Blue top bar
  doc.setFillColor(10, 82, 212);
  doc.rect(0, 0, pageWidth, 4, "F");

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(67, 70, 84);
  doc.text((schoolName || "SQOOL PILOT").toUpperCase(), margin, y);
  y += 6;

  doc.setFontSize(16);
  doc.setTextColor(25, 27, 35);
  doc.text(title || "Student Attendance Report", margin, y);
  y += 5;

  if (subtitle) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(67, 70, 84);
    doc.text(subtitle, margin, y);
    y += 6;
  }

  // Summary strip
  if (summaryItems.length > 0) {
    const colW = usableWidth / summaryItems.length;
    doc.setDrawColor(195, 198, 215);
    doc.setFillColor(243, 243, 254);
    doc.rect(margin, y, usableWidth, 14, "FD");
    summaryItems.forEach((item, idx) => {
      const x = margin + idx * colW + 3;
      if (idx > 0) {
        doc.line(margin + idx * colW, y, margin + idx * colW, y + 14);
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(67, 70, 84);
      doc.text(String(item.label).toUpperCase(), x, y + 5);
      doc.setFontSize(11);
      doc.setTextColor(25, 27, 35);
      doc.text(String(item.value), x, y + 11);
    });
    y += 19;
  }

  // Table header helper
  const colCount = headers.length;
  const colWidths = headers.map((_, idx) => {
    if (idx === 0) return usableWidth * 0.28;
    const rem = usableWidth * 0.72;
    return rem / Math.max(1, colCount - 1);
  });

  const drawTableHeader = () => {
    doc.setFillColor(10, 82, 212);
    doc.rect(margin, y, usableWidth, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    let x = margin;
    headers.forEach((h, i) => {
      doc.text(String(h), x + 2, y + 5.5, { maxWidth: colWidths[i] - 4 });
      x += colWidths[i];
    });
    y += 8;
  };

  drawTableHeader();

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  rows.forEach((row, rIdx) => {
    if (y > pageHeight - 16) {
      doc.addPage();
      y = 14;
      drawTableHeader();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
    }

    if (rIdx % 2 === 1) {
      doc.setFillColor(244, 247, 252);
      doc.rect(margin, y, usableWidth, 7, "F");
    }
    doc.setDrawColor(217, 217, 228);
    doc.line(margin, y + 7, margin + usableWidth, y + 7);

    doc.setTextColor(25, 27, 35);
    let x = margin;
    row.forEach((cell, i) => {
      const txt = String(cell ?? "—").slice(0, 32);
      doc.text(txt, x + 2, y + 4.8, { maxWidth: colWidths[i] - 3 });
      x += colWidths[i];
    });
    y += 7;
  });

  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}
