import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Printer, X } from "@/lib/icons";

// Student and school names are entered by school staff, so anything written into the
// print document as markup must be escaped — otherwise a crafted name runs script here.
const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));

export default function ReportCardView({ reportCard, onClose }) {
  const printRef = useRef();

  const handlePrint = () => {
    const content = printRef.current.innerHTML;
    const win = window.open("", "_blank");
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Report Card – ${escapeHtml(reportCard.student.full_name)}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Times New Roman', serif; font-size: 12px; color: #000; background: #fff; }
          .page { width: 210mm; min-height: 297mm; margin: 0 auto; padding: 15mm 15mm 10mm; }
          .header { text-align: center; border-bottom: 3px double #000; padding-bottom: 10px; margin-bottom: 12px; }
          .school-logo { height: 70px; width: 70px; object-fit: contain; }
          .school-name { font-size: 20px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; margin: 6px 0 2px; }
          .report-title { font-size: 14px; font-weight: bold; text-transform: uppercase; margin: 4px 0; color: #222; }
          .term-session { font-size: 11px; color: #444; }
          .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 20px; border: 1px solid #000; padding: 8px 12px; margin-bottom: 12px; font-size: 11px; }
          .info-item { display: flex; gap: 4px; }
          .info-label { font-weight: bold; white-space: nowrap; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11px; }
          th { background: #1a1a2e; color: #fff; padding: 6px 8px; text-align: center; font-weight: bold; text-transform: uppercase; font-size: 10px; letter-spacing: 0.5px; }
          th:first-child { text-align: left; }
          td { padding: 5px 8px; text-align: center; border: 1px solid #ccc; }
          td:first-child { text-align: left; font-weight: 500; }
          tr:nth-child(even) { background: #f5f5f5; }
          .grade-A { color: #155724; font-weight: bold; }
          .grade-B { color: #004085; font-weight: bold; }
          .grade-C { color: #856404; font-weight: bold; }
          .grade-D { color: #856404; }
          .grade-F { color: #721c24; font-weight: bold; }
          .summary-box { border: 2px solid #000; padding: 10px 14px; margin-bottom: 14px; }
          .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; text-align: center; }
          .summary-item .val { font-size: 18px; font-weight: bold; }
          .summary-item .lbl { font-size: 9px; color: #555; text-transform: uppercase; }
          .remarks-section { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
          .remark-box { border: 1px solid #000; padding: 8px 10px; font-size: 11px; }
          .remark-box .rtitle { font-weight: bold; font-size: 10px; text-transform: uppercase; margin-bottom: 4px; border-bottom: 1px solid #ccc; padding-bottom: 3px; }
          .signature-section { display: flex; justify-content: flex-end; margin-top: 16px; }
          .sig-block { text-align: center; }
          .sig-img { height: 50px; max-width: 130px; object-fit: contain; display: block; margin: 0 auto 4px; }
          .sig-line { border-top: 1px solid #000; width: 140px; margin: 4px auto 2px; }
          .sig-label { font-size: 10px; font-weight: bold; text-transform: uppercase; }
          .footer { text-align: center; font-size: 9px; color: #777; margin-top: 14px; border-top: 1px solid #ccc; padding-top: 6px; }
          @media print {
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .page { padding: 10mm; }
          }
        </style>
      </head>
      <body>
        <div class="page">${content}</div>
      </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); win.close(); }, 500);
  };

  const { student, school, session, term, subjects, summary } = reportCard;

  const gradeClass = (g) => `grade-${g}`;

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-start justify-center overflow-auto py-6 px-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 print:hidden">
          <h2 className="font-semibold text-lg">Report Card Preview</h2>
          <div className="flex gap-2">
            <Button onClick={handlePrint} className="rounded-xl gap-2">
              <Printer className="h-4 w-4" /> Print / Save PDF
            </Button>
            <Button variant="outline" onClick={onClose} className="rounded-xl">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Report Content */}
        <div className="p-6 overflow-auto">
          <div ref={printRef} style={{ fontFamily: "'Times New Roman', serif", fontSize: "12px", color: "#000", background: "#fff" }}>

            {/* Header */}
            <div style={{ textAlign: "center", borderBottom: "3px double #000", paddingBottom: "10px", marginBottom: "12px" }}>
              {school.logo_url && (
                <img src={school.logo_url} alt="School Logo" style={{ height: "70px", width: "70px", objectFit: "contain", margin: "0 auto 6px" }} />
              )}
              <div style={{ fontSize: "20px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1px" }}>{school.name}</div>
              <div style={{ fontSize: "14px", fontWeight: "bold", textTransform: "uppercase", margin: "4px 0", color: "#222" }}>Student Report Card</div>
              <div style={{ fontSize: "11px", color: "#444" }}>{session && `Session: ${session} | `}{term}</div>
            </div>

            {/* Student Info */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px 20px", border: "1px solid #000", padding: "8px 12px", marginBottom: "12px", fontSize: "11px" }}>
              {[
                ["Student Name", student.full_name],
                ["Admission No.", student.admission_number],
                ["Class", student.class_name],
                ["Gender", student.gender],
              ].map(([label, val]) => (
                <div key={label} style={{ display: "flex", gap: "4px" }}>
                  <span style={{ fontWeight: "bold", whiteSpace: "nowrap" }}>{label}:</span>
                  <span>{val}</span>
                </div>
              ))}
            </div>

            {/* Subjects Table */}
            <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "12px", fontSize: "11px" }}>
              <thead>
                <tr style={{ background: "#1a1a2e", color: "#fff" }}>
                  {["Subject", "1st Test /20", "2nd Test /20", "Exam /60", "Total /100", "Grade", "Remark", "Teacher"].map((h) => (
                    <th key={h} style={{ padding: "6px 8px", textAlign: h === "Subject" ? "left" : "center", fontWeight: "bold", textTransform: "uppercase", fontSize: "10px", letterSpacing: "0.5px" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {subjects.map((s, i) => (
                  <tr key={s.subject} style={{ background: i % 2 === 0 ? "#fff" : "#f5f5f5" }}>
                    <td style={{ padding: "5px 8px", fontWeight: "500", border: "1px solid #ccc" }}>{s.subject}</td>
                    <td style={{ padding: "5px 8px", textAlign: "center", border: "1px solid #ccc" }}>{s.ca1}</td>
                    <td style={{ padding: "5px 8px", textAlign: "center", border: "1px solid #ccc" }}>{s.ca2}</td>
                    <td style={{ padding: "5px 8px", textAlign: "center", border: "1px solid #ccc" }}>{s.exam}</td>
                    <td style={{ padding: "5px 8px", textAlign: "center", border: "1px solid #ccc", fontWeight: "bold" }}>{s.total}</td>
                    <td style={{ padding: "5px 8px", textAlign: "center", border: "1px solid #ccc", fontWeight: "bold", color: s.grade === "A" ? "#155724" : s.grade === "B" ? "#004085" : s.grade === "F" ? "#721c24" : "#856404" }}>{s.grade}</td>
                    <td style={{ padding: "5px 8px", textAlign: "center", border: "1px solid #ccc" }}>{s.remark}</td>
                    <td style={{ padding: "5px 8px", textAlign: "center", border: "1px solid #ccc", fontSize: "10px" }}>{s.teacher_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Summary */}
            <div style={{ border: "2px solid #000", padding: "10px 14px", marginBottom: "14px" }}>
              <div style={{ fontWeight: "bold", textTransform: "uppercase", fontSize: "10px", marginBottom: "8px", borderBottom: "1px solid #ccc", paddingBottom: "4px" }}>Performance Summary</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", textAlign: "center" }}>
                {[
                  ["Total Score", `${summary.total_marks} / ${summary.max_possible}`],
                  ["Average", `${summary.average}%`],
                  ["Overall Grade", summary.overall_grade],
                  ["Class Position", `${summary.class_position} / ${summary.total_students}`],
                ].map(([lbl, val]) => (
                  <div key={lbl}>
                    <div style={{ fontSize: "16px", fontWeight: "bold" }}>{val}</div>
                    <div style={{ fontSize: "9px", color: "#555", textTransform: "uppercase" }}>{lbl}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Remarks */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
              <div style={{ border: "1px solid #000", padding: "8px 10px", fontSize: "11px" }}>
                <div style={{ fontWeight: "bold", fontSize: "10px", textTransform: "uppercase", marginBottom: "4px", borderBottom: "1px solid #ccc", paddingBottom: "3px" }}>Class Teacher's Remark</div>
                <div style={{ marginTop: "6px" }}>{summary.overall_remark}</div>
              </div>
              <div style={{ border: "1px solid #000", padding: "8px 10px", fontSize: "11px" }}>
                <div style={{ fontWeight: "bold", fontSize: "10px", textTransform: "uppercase", marginBottom: "4px", borderBottom: "1px solid #ccc", paddingBottom: "3px" }}>Principal's Remark</div>
                <div style={{ marginTop: "6px" }}>{summary.principal_remark}</div>
              </div>
            </div>

            {/* Signature */}
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16px" }}>
              <div style={{ textAlign: "center" }}>
                {school.principal_signature_url && (
                  <img src={school.principal_signature_url} alt="Principal Signature" style={{ height: "50px", maxWidth: "130px", objectFit: "contain", display: "block", margin: "0 auto 4px" }} />
                )}
                <div style={{ borderTop: "1px solid #000", width: "140px", margin: "4px auto 2px" }} />
                <div style={{ fontSize: "10px", fontWeight: "bold", textTransform: "uppercase" }}>Principal's Signature</div>
              </div>
            </div>

            {/* Footer */}
            <div style={{ textAlign: "center", fontSize: "9px", color: "#777", marginTop: "14px", borderTop: "1px solid #ccc", paddingTop: "6px" }}>
              This report card was generated by {school.name}. For queries, contact the school administration.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}