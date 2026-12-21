import { useRef, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Printer, Download, X, Loader2 } from "@/lib/icons";
import Icon from "@/components/ui/icon";
import { buildReportCardWhatsAppText, openWhatsAppShare } from "@/lib/whatsappShare";
import {
  downloadReportCardPdf,
  DEFAULT_GRADING_KEY,
  CHARACTER_TRAITS,
  SKILL_TRAITS,
} from "@/lib/reportCardPdf";

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[ch]
  );

const REPORT_STYLES = `
  .rc-sheet { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #191B23; background: #fff; width: 794px; max-width: 794px; margin: 0 auto; padding: 20px 24px; box-sizing: border-box; }
  .rc-letterhead { display: flex; align-items: center; gap: 16px; margin-bottom: 10px; }
  .rc-logo-box { width: 76px; height: 76px; border: 1px solid #949FB7; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: #fff; }
  .rc-logo-box img { width: 70px; height: 70px; object-fit: contain; }
  .rc-logo-placeholder { font-size: 10px; color: #6B7280; letter-spacing: 0.5px; }
  .rc-school-info { flex: 1; text-align: center; padding-right: 40px; }
  .rc-school-name { font-size: 22px; font-weight: 800; color: #1E52E8; text-transform: uppercase; letter-spacing: 0.4px; line-height: 1.2; }
  .rc-school-addr { font-size: 12px; color: #1F2937; margin-top: 3px; }
  .rc-school-contact { font-size: 11px; color: #4B5563; margin-top: 2px; }
  .rc-banner-main { background: #1E52E8; color: #fff; text-align: center; font-weight: 700; font-size: 13px; letter-spacing: 0.5px; text-transform: uppercase; padding: 6px 10px; }
  .rc-term-strip { background: #E1E8FD; border: 1px solid #949FB7; border-top: none; display: flex; align-items: center; justify-content: space-between; padding: 5px 10px; font-size: 11px; margin-bottom: 10px; }
  .rc-checkbox { display: inline-flex; align-items: center; justify-content: center; width: 13px; height: 13px; border: 1px solid #191B23; background: #fff; font-size: 10px; font-weight: 700; color: #1E52E8; margin-right: 4px; vertical-align: middle; }
  .rc-sec-bar { background: #1E52E8; color: #fff; font-weight: 700; font-size: 11px; text-transform: uppercase; letter-spacing: 0.4px; padding: 5px 8px; }
  .rc-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  .rc-table th, .rc-table td { border: 1px solid #949FB7; padding: 4px 7px; font-size: 11px; vertical-align: middle; word-wrap: break-word; }
  .rc-shaded { background: #E1E8FD; font-weight: 700; color: #191B23; }
  .rc-col-head { background: #E1E8FD; font-weight: 700; color: #1E52E8; text-transform: uppercase; text-align: center; font-size: 10px; line-height: 1.25; }
  .rc-alt { background: #F4F7FE; }
  .rc-split { display: grid; grid-template-columns: 1.72fr 1fr; gap: 12px; margin: 10px 0; align-items: start; }
  .rc-rating-note { font-size: 10px; color: #4B5563; margin-top: 4px; }
`;

const SHEET_WIDTH = 794;

export default function ReportCardView({ reportCard, onClose }) {
  const printRef = useRef(null);
  const viewportRef = useRef(null);
  const [downloading, setDownloading] = useState(false);
  const [zoomMode, setZoomMode] = useState("fit"); // "fit" | "full"
  const [fitScale, setFitScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(1123);

  useEffect(() => {
    const updateScale = () => {
      const vw = viewportRef.current?.clientWidth || window.innerWidth;
      const available = Math.max(vw - 24, 280);
      setFitScale(Math.min(1, available / SHEET_WIDTH));
      if (printRef.current) {
        const h = printRef.current.scrollHeight;
        if (h > 200) setSheetHeight(h);
      }
    };
    updateScale();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateScale) : null;
    if (ro && viewportRef.current) ro.observe(viewportRef.current);
    if (ro && printRef.current) ro.observe(printRef.current);
    window.addEventListener("resize", updateScale);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, [reportCard]);

  const activeScale = zoomMode === "fit" ? fitScale : 1;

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

  const resolvedTermKey =
    term_key ||
    (/second|2/i.test(term) ? "term_2" : /third|3/i.test(term) ? "term_3" : "term_1");

  const enrolledSubjects = Array.isArray(subjects) ? subjects.filter(Boolean) : [];
  const classDisplay = student.department
    ? `${student.class_name || "—"} (${student.department})`
    : student.class_name || "—";
  const keyList =
    Array.isArray(grading_key) && grading_key.length > 0 ? grading_key : DEFAULT_GRADING_KEY;
  const charMap = ratings?.character || {};
  const skillMap = ratings?.skills || {};

  const contactLine = [
    school.phone ? `Tel: ${school.phone}` : null,
    school.email ? `Email: ${school.email}` : null,
  ]
    .filter(Boolean)
    .join("  |  ");

  const handlePrint = () => {
    const content = printRef.current?.innerHTML || "";
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Report Card – ${escapeHtml(student.full_name)}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { background: #fff; padding: 10mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          ${REPORT_STYLES}
          @media print {
            .rc-split { grid-template-columns: 1.72fr 1fr !important; }
          }
        </style>
      </head>
      <body>${content}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 450);
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadReportCardPdf(reportCard);
    } finally {
      setDownloading(false);
    }
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Student Termly Report Card Preview"
      className="fixed inset-0 z-[105] flex flex-col bg-[#191B23]/90"
    >
      {/* Fixed Safe-Area-Aware Royal Blue Toolbar */}
      <div
        className="shrink-0 bg-[#0A52D4] text-white border-b border-[#003CA4] px-3 sm:px-6 pb-3 flex items-center justify-between gap-2 print:hidden"
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 0.75rem)",
          paddingLeft: "max(0.75rem, env(safe-area-inset-left, 0px))",
          paddingRight: "max(0.75rem, env(safe-area-inset-right, 0px))",
        }}
      >
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.6px] font-semibold text-white/80 leading-tight">
            REPORT CARD PREVIEW
          </p>
          <h2 className="font-bold text-sm sm:text-base text-white truncate">
            {student.full_name || "Student Termly Report Card"}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {fitScale < 0.98 && (
            <button
              type="button"
              onClick={() => setZoomMode((m) => (m === "fit" ? "full" : "fit"))}
              className="px-2.5 h-9 border border-white/40 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-xs font-semibold rounded-none transition-colors"
            >
              {zoomMode === "fit" ? "100%" : "Fit"}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              openWhatsAppShare({
                phone: student.parent_phone,
                text: buildReportCardWhatsAppText(
                  reportCard,
                  typeof window !== "undefined" ? window.location.origin : "https://sqoolpilot.com"
                ),
              })
            }
            aria-label="Share report card on WhatsApp"
            className="inline-flex items-center gap-1.5 px-3 h-9 bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-bold rounded-none transition-colors"
          >
            <Icon name="chat" className="h-3.5 w-3.5" />
            <span>WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 px-3 h-9 bg-white text-[#0A52D4] hover:bg-[#F3F3FE] text-xs font-bold rounded-none transition-colors disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            aria-label="Print report card"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 h-9 border border-white/40 bg-[#0A52D4] hover:bg-[#003CA4] text-white text-xs font-semibold rounded-none transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="inline-flex items-center justify-center w-9 h-9 border border-white/40 bg-[#0A52D4] hover:bg-[#003CA4] text-white rounded-none transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Auto-Fit A4 Sheet Viewport */}
      <div
        ref={viewportRef}
        className="flex-1 min-h-0 overflow-auto p-3 sm:p-6 bg-[#E7E7F2] dark:bg-[#11131B]"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1.5rem)",
          WebkitOverflowScrolling: "touch",
        }}
      >
        <style>{REPORT_STYLES}</style>
        <div
          className="mx-auto bg-white border border-[#C3C6D7] shadow-lg overflow-hidden"
          style={{
            width: `${Math.round(SHEET_WIDTH * activeScale)}px`,
            height: `${Math.round(sheetHeight * activeScale)}px`,
          }}
        >
          <div
            ref={printRef}
            style={{
              width: `${SHEET_WIDTH}px`,
              transform: `scale(${activeScale})`,
              transformOrigin: "top left",
            }}
          >
            <div className="rc-sheet">
              {/* 1. Top Letterhead */}
              <div className="rc-letterhead">
                <div className="rc-logo-box">
                  {school.logo_url ? (
                    <img src={school.logo_url} alt="School Logo" />
                  ) : (
                    <span className="rc-logo-placeholder">LOGO</span>
                  )}
                </div>
                <div className="rc-school-info">
                  <div className="rc-school-name">{school.name || "SCHOOL NAME"}</div>
                  {school.address && <div className="rc-school-addr">{school.address}</div>}
                  {contactLine && <div className="rc-school-contact">{contactLine}</div>}
                </div>
              </div>

              {/* 2. Report Title Banner & Term/Session Strip */}
              <div className="rc-banner-main">STUDENT TERMLY REPORT CARD</div>
              <div className="rc-term-strip">
                <div>
                  <strong>Term:</strong>&nbsp;&nbsp;
                  <span>
                    <span className="rc-checkbox">{resolvedTermKey === "term_1" ? "✓" : ""}</span>
                    First
                  </span>
                  &nbsp;&nbsp;&nbsp;
                  <span>
                    <span className="rc-checkbox">{resolvedTermKey === "term_2" ? "✓" : ""}</span>
                    Second
                  </span>
                  &nbsp;&nbsp;&nbsp;
                  <span>
                    <span className="rc-checkbox">{resolvedTermKey === "term_3" ? "✓" : ""}</span>
                    Third
                  </span>
                </div>
                <div>
                  <strong>Session:</strong>&nbsp; {session || "20____ / 20____"}
                </div>
              </div>

              {/* 3. STUDENT DETAILS */}
              <div style={{ marginBottom: "10px" }}>
                <div className="rc-sec-bar">STUDENT DETAILS</div>
                <table className="rc-table">
                  <colgroup>
                    <col style={{ width: "18%" }} />
                    <col style={{ width: "32%" }} />
                    <col style={{ width: "18%" }} />
                    <col style={{ width: "32%" }} />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="rc-shaded">Student&#39;s Name</td>
                      <td>{student.full_name || "—"}</td>
                      <td className="rc-shaded">Class</td>
                      <td>{classDisplay}</td>
                    </tr>
                    <tr>
                      <td className="rc-shaded">Sex</td>
                      <td>{student.sex || student.gender || "—"}</td>
                      <td className="rc-shaded">Age</td>
                      <td>{student.age ?? "—"}</td>
                    </tr>
                    <tr>
                      <td className="rc-shaded">Number in Class</td>
                      <td>{summary.number_in_class ?? summary.total_students ?? "—"}</td>
                      <td className="rc-shaded">Position in Class</td>
                      <td>{summary.class_position_ordinal || summary.class_position || "—"}</td>
                    </tr>
                    <tr>
                      <td className="rc-shaded">Class Average</td>
                      <td>
                        {summary.class_average !== undefined ? `${summary.class_average}%` : "—"}
                      </td>
                      <td className="rc-shaded">Cumulative Score</td>
                      <td>{summary.cumulative_score ?? summary.total_marks ?? "—"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 4. ACADEMIC PERFORMANCE */}
              <div style={{ marginBottom: "10px" }}>
                <div className="rc-sec-bar">ACADEMIC PERFORMANCE</div>
                <table className="rc-table">
                  <colgroup>
                    <col style={{ width: "34%" }} />
                    <col style={{ width: "9.5%" }} />
                    <col style={{ width: "9.5%" }} />
                    <col style={{ width: "9.5%" }} />
                    <col style={{ width: "10.5%" }} />
                    <col style={{ width: "9.5%" }} />
                    <col style={{ width: "17.5%" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="rc-col-head">SUBJECT</th>
                      <th className="rc-col-head">
                        TEST 1<br />({weights.ca1 ?? 20})
                      </th>
                      <th className="rc-col-head">
                        TEST 2<br />({weights.ca2 ?? 20})
                      </th>
                      <th className="rc-col-head">
                        EXAM<br />({weights.exam ?? 60})
                      </th>
                      <th className="rc-col-head">
                        TOTAL<br />(100)
                      </th>
                      <th className="rc-col-head">GRADE</th>
                      <th className="rc-col-head">REMARK</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enrolledSubjects.map((s, idx) => (
                      <tr key={`${s.subject}-${idx}`} className={idx % 2 === 1 ? "rc-alt" : ""}>
                        <td style={{ height: "21px" }}>{s.subject}</td>
                        <td style={{ textAlign: "center" }}>{s.ca1}</td>
                        <td style={{ textAlign: "center" }}>{s.ca2}</td>
                        <td style={{ textAlign: "center" }}>{s.exam}</td>
                        <td style={{ textAlign: "center", fontWeight: 700 }}>{s.total}</td>
                        <td style={{ textAlign: "center", fontWeight: 700 }}>{s.grade}</td>
                        <td style={{ textAlign: "center" }}>{s.remark}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Grand Total / Percentage / Overall Grade */}
                <table className="rc-table" style={{ marginTop: "-1px" }}>
                  <colgroup>
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "18%" }} />
                    <col style={{ width: "16%" }} />
                    <col style={{ width: "18%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "18%" }} />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="rc-shaded">Grand Total</td>
                      <td style={{ textAlign: "center", fontWeight: 700 }}>
                        {summary.total_marks ?? 0} / {summary.max_possible ?? 0}
                      </td>
                      <td className="rc-shaded">Percentage (%)</td>
                      <td style={{ textAlign: "center", fontWeight: 700 }}>
                        {summary.average ?? 0}%
                      </td>
                      <td className="rc-shaded">Overall Grade</td>
                      <td style={{ textAlign: "center", fontWeight: 700 }}>
                        {summary.overall_grade || "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Times School Opened / Present / Absent */}
                <table className="rc-table" style={{ marginTop: "6px" }}>
                  <colgroup>
                    <col style={{ width: "20%" }} />
                    <col style={{ width: "13%" }} />
                    <col style={{ width: "16%" }} />
                    <col style={{ width: "18%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "18%" }} />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="rc-shaded">Times School Opened</td>
                      <td style={{ textAlign: "center" }}>{attendance.times_opened ?? "—"}</td>
                      <td className="rc-shaded">Times Present</td>
                      <td style={{ textAlign: "center" }}>{attendance.times_present ?? "—"}</td>
                      <td className="rc-shaded">Times Absent</td>
                      <td style={{ textAlign: "center" }}>{attendance.times_absent ?? "—"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 5. BEHAVIOUR AND SKILLS RATING + GRADING KEY */}
              <div className="rc-split">
                <div>
                  <div className="rc-sec-bar">BEHAVIOUR AND SKILLS RATING</div>
                  <table className="rc-table">
                    <colgroup>
                      <col style={{ width: "35%" }} />
                      <col style={{ width: "15%" }} />
                      <col style={{ width: "35%" }} />
                      <col style={{ width: "15%" }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th className="rc-col-head">CHARACTER</th>
                        <th className="rc-col-head">RATING</th>
                        <th className="rc-col-head">SKILLS</th>
                        <th className="rc-col-head">RATING</th>
                      </tr>
                    </thead>
                    <tbody>
                      {CHARACTER_TRAITS.map((cTrait, idx) => {
                        const sTrait = SKILL_TRAITS[idx] || "";
                        return (
                          <tr key={cTrait}>
                            <td>{cTrait}</td>
                            <td style={{ textAlign: "center", fontWeight: 700 }}>
                              {charMap[cTrait] || ""}
                            </td>
                            <td>{sTrait}</td>
                            <td style={{ textAlign: "center", fontWeight: 700 }}>
                              {sTrait ? skillMap[sTrait] || "" : ""}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="rc-rating-note">
                    Rating key: A = Excellent &nbsp; B = Very Good &nbsp; C = Good &nbsp; D = Fair
                    &nbsp; E = Poor
                  </div>
                </div>

                <div>
                  <div className="rc-sec-bar">GRADING KEY</div>
                  <table className="rc-table">
                    <colgroup>
                      <col style={{ width: "31%" }} />
                      <col style={{ width: "24%" }} />
                      <col style={{ width: "45%" }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th className="rc-col-head">SCORE</th>
                        <th className="rc-col-head">GRADE</th>
                        <th className="rc-col-head">REMARK</th>
                      </tr>
                    </thead>
                    <tbody>
                      {keyList.map((band) => (
                        <tr key={`${band.grade}-${band.min}`}>
                          <td>
                            {band.min}–{band.max}
                          </td>
                          <td style={{ textAlign: "center", fontWeight: 700 }}>{band.grade}</td>
                          <td>{band.remark}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 6. COMMENTS */}
              <div style={{ marginBottom: "10px" }}>
                <div className="rc-sec-bar">COMMENTS</div>
                <table className="rc-table">
                  <colgroup>
                    <col style={{ width: "31%" }} />
                    <col style={{ width: "69%" }} />
                  </colgroup>
                  <tbody>
                    <tr>
                      <td className="rc-shaded" style={{ height: "34px" }}>
                        Class Teacher&#39;s Comment
                      </td>
                      <td>{comments.class_teacher_comment || summary.overall_remark || ""}</td>
                    </tr>
                    <tr>
                      <td className="rc-shaded">Class Teacher&#39;s Signature / Date</td>
                      <td>{comments.class_teacher_signature_date || ""}</td>
                    </tr>
                    <tr>
                      <td className="rc-shaded">Next Term Resumption Date</td>
                      <td>
                        {comments.next_term_resumption_date ||
                          school.next_term_resumption_date ||
                          ""}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 7. PRINCIPAL'S SIGNATURE & DATE */}
              <table className="rc-table">
                <colgroup>
                  <col style={{ width: "65%" }} />
                  <col style={{ width: "35%" }} />
                </colgroup>
                <thead>
                  <tr>
                    <th className="rc-shaded" style={{ textAlign: "left" }}>
                      PRINCIPAL&#39;S SIGNATURE
                    </th>
                    <th className="rc-shaded" style={{ textAlign: "left" }}>
                      DATE
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ height: "54px" }}>
                      {school.principal_signature_url && (
                        <img
                          src={school.principal_signature_url}
                          alt="Principal Signature"
                          style={{ height: "44px", maxWidth: "160px", objectFit: "contain" }}
                        />
                      )}
                    </td>
                    <td style={{ height: "54px" }}>
                      {comments.issue_date || school.issue_date || ""}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
}
