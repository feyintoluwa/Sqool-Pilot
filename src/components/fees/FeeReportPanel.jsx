import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { FileText, Download, TrendingUp, AlertCircle, CheckCircle2, Clock } from "@/lib/icons";
import { format } from "date-fns";
import { jsPDF } from "jspdf";

const TERMS = [
  { value: "term_1", label: "1st Term" },
  { value: "term_2", label: "2nd Term" },
  { value: "term_3", label: "3rd Term" },
];

const fmt = (n) => `₦${(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2 })}`;
const pct = (a, b) => b > 0 ? Math.round((a / b) * 100) : 0;

export default function FeeReportPanel({ records, students, classes, fees, academicYears, school, adminEmail }) {
  const [term, setTerm] = useState("term_1");
  const [session, setSession] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [feeTypeFilter, setFeeTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const studentMap = Object.fromEntries(students.map(s => [s.id, s]));
  const classMap = Object.fromEntries(classes.map(c => [c.id, c]));
  const yearMap = Object.fromEntries(academicYears.map(y => [y.id, y]));

  // Filter records by school (already scoped) + filters
  let filtered = records.filter(r => r.term === term);
  if (session !== "all") filtered = filtered.filter(r => r.academic_year_id === session);
  if (classFilter !== "all") filtered = filtered.filter(r => r.class_id === classFilter);
  if (feeTypeFilter !== "all") filtered = filtered.filter(r => r.fee_name === feeTypeFilter);
  if (statusFilter !== "all") filtered = filtered.filter(r => r.status === statusFilter);

  // Aggregate per student (deduplicate by fee_record_id)
  const studentSummaries = {};
  for (const r of filtered) {
    if (!studentSummaries[r.student_id]) {
      const s = studentMap[r.student_id];
      studentSummaries[r.student_id] = {
        student: s,
        className: classMap[r.class_id]?.name || "—",
        totalDue: 0,
        totalPaid: 0,
        feeCount: 0,
      };
    }
    studentSummaries[r.student_id].totalDue += r.amount_due || 0;
    studentSummaries[r.student_id].totalPaid += r.amount_paid || 0;
    studentSummaries[r.student_id].feeCount += 1;
  }

  const summaries = Object.values(studentSummaries).map(s => ({
    ...s,
    balance: s.totalDue - s.totalPaid,
  }));

  const debtors = summaries.filter(s => s.balance > 0).sort((a, b) => b.balance - a.balance);
  const fullyPaid = summaries.filter(s => s.balance <= 0);

  const totalExpected = filtered.reduce((a, r) => a + (r.amount_due || 0), 0);
  const totalCollected = filtered.reduce((a, r) => a + (r.amount_paid || 0), 0);
  const outstanding = totalExpected - totalCollected;
  const collectionRate = pct(totalCollected, totalExpected);

  const termLabel = TERMS.find(t => t.value === term)?.label || term;
  const sessionLabel = session !== "all" ? (yearMap[session]?.name || session) : "All Sessions";

  const feeTypes = [...new Set(records.map(r => r.fee_name).filter(Boolean))];

  const generatePDF = () => {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 14;
    const usableW = pageW - margin * 2;
    let y = 15;

    const checkNewPage = (needed = 10) => {
      if (y + needed > pageH - 15) { doc.addPage(); y = 15; }
    };

    const drawTableRow = (cols, colWidths, rowHeight, isHeader, isAlt) => {
      checkNewPage(rowHeight + 2);
      let x = margin;
      if (isHeader) { doc.setFillColor(59, 130, 246); doc.setTextColor(255); doc.setFont(undefined, "bold"); }
      else if (isAlt) { doc.setFillColor(248, 250, 252); doc.setTextColor(30); doc.setFont(undefined, "normal"); }
      else { doc.setFillColor(255, 255, 255); doc.setTextColor(30); doc.setFont(undefined, "normal"); }
      doc.setFontSize(7.5);
      cols.forEach((cell, i) => {
        doc.setFillColor(...(isHeader ? [59, 130, 246] : isAlt ? [248, 250, 252] : [255, 255, 255]));
        doc.rect(x, y, colWidths[i], rowHeight, "F");
        doc.setDrawColor(220, 220, 225);
        doc.rect(x, y, colWidths[i], rowHeight, "S");
        const text = String(cell ?? "—");
        const align = cell?.align || "left";
        const textX = align === "right" ? x + colWidths[i] - 2 : x + 2;
        doc.text(text.replace ? text : String(text), textX, y + rowHeight / 2 + 1.5, { align: align === "right" ? "right" : "left", maxWidth: colWidths[i] - 4 });
        x += colWidths[i];
      });
      doc.setDrawColor(0);
      y += rowHeight;
    };

    // ── Header ──
    if (school?.logo_url) {
      try { doc.addImage(school.logo_url, "PNG", margin, y, 20, 20); } catch (_) {}
    }
    const textX = school?.logo_url ? margin + 24 : margin;
    doc.setFontSize(18); doc.setFont(undefined, "bold"); doc.setTextColor(20);
    doc.text(school?.name || "School", textX, y + 9);
    doc.setFontSize(10); doc.setFont(undefined, "normal"); doc.setTextColor(100);
    doc.text("Fee Collection Report", textX, y + 17);
    y += 28;

    // ── Meta box ──
    doc.setFillColor(245, 247, 250);
    doc.roundedRect(margin, y, usableW, 26, 2, 2, "F");
    doc.setFontSize(8.5);
    const metaLeft = [["Session:", sessionLabel], ["Term:", termLabel], ["Class:", classFilter !== "all" ? (classMap[classFilter]?.name || "—") : "All Classes"]];
    const metaRight = [["Date Generated:", format(new Date(), "dd MMM yyyy, HH:mm")], ["Generated By:", adminEmail || "Admin"], ["Fee Type:", feeTypeFilter !== "all" ? feeTypeFilter : "All Types"]];
    metaLeft.forEach(([k, v], i) => {
      doc.setFont(undefined, "bold"); doc.setTextColor(60); doc.text(k, margin + 3, y + 6 + i * 7);
      doc.setFont(undefined, "normal"); doc.setTextColor(30); doc.text(v, margin + 32, y + 6 + i * 7);
    });
    metaRight.forEach(([k, v], i) => {
      doc.setFont(undefined, "bold"); doc.setTextColor(60); doc.text(k, pageW / 2 + 5, y + 6 + i * 7);
      doc.setFont(undefined, "normal"); doc.setTextColor(30); doc.text(v, pageW / 2 + 33, y + 6 + i * 7);
    });
    y += 32;

    // ── Summary metrics ──
    doc.setFontSize(10); doc.setFont(undefined, "bold"); doc.setTextColor(20);
    doc.text("Financial Summary", margin, y); y += 5;
    const metrics = [
      ["Total Expected Revenue", fmt(totalExpected), [230, 240, 255]],
      ["Total Collected", fmt(totalCollected), [220, 250, 230]],
      ["Outstanding Balance", fmt(outstanding), outstanding > 0 ? [255, 235, 220] : [220, 250, 230]],
      ["Collection Rate", `${collectionRate}%`, collectionRate >= 80 ? [220, 250, 230] : collectionRate >= 50 ? [255, 250, 210] : [255, 230, 230]],
    ];
    const mW = (usableW - 9) / 4;
    metrics.forEach(([label, val, bg], i) => {
      const x = margin + i * (mW + 3);
      doc.setFillColor(...bg); doc.roundedRect(x, y, mW, 18, 2, 2, "F");
      doc.setFontSize(7); doc.setFont(undefined, "normal"); doc.setTextColor(100); doc.text(label, x + 3, y + 6);
      doc.setFontSize(10); doc.setFont(undefined, "bold"); doc.setTextColor(30); doc.text(val, x + 3, y + 14);
    });
    doc.setTextColor(0); y += 25;

    // ── Collection rate bar ──
    checkNewPage(14);
    doc.setFontSize(8); doc.setFont(undefined, "normal"); doc.setTextColor(80);
    doc.text(`Collection Rate: ${collectionRate}%`, margin, y); y += 4;
    doc.setFillColor(220, 220, 225); doc.roundedRect(margin, y, usableW, 5, 1, 1, "F");
    const barColor = collectionRate >= 80 ? [34, 197, 94] : collectionRate >= 50 ? [234, 179, 8] : [239, 68, 68];
    doc.setFillColor(...barColor); doc.roundedRect(margin, y, usableW * Math.min(collectionRate, 100) / 100, 5, 1, 1, "F");
    y += 10;

    // ── Debtor List ──
    if (debtors.length > 0) {
      checkNewPage(20);
      doc.setFontSize(10); doc.setFont(undefined, "bold"); doc.setTextColor(20);
      doc.text(`Debtor List — ${debtors.length} student${debtors.length !== 1 ? "s" : ""} with outstanding balance`, margin, y); y += 5;
      const dCols = [8, 52, 28, 24, 30, 28, 30];
      const dHeaders = ["#", "Student Name", "Adm. No.", "Class", "Total Assigned", "Amt Paid", { text: "Balance", align: "right" }];
      drawTableRow(dHeaders, dCols, 7, true, false);
      debtors.forEach((s, idx) => {
        const row = [idx + 1, s.student?.full_name || "—", s.student?.admission_number || "—", s.className, fmt(s.totalDue), fmt(s.totalPaid), { text: fmt(s.balance), align: "right" }];
        // highlight balance cell
        checkNewPage(8);
        let rx = margin;
        row.forEach((cell, ci) => {
          const isLast = ci === row.length - 1;
          const bg = isLast ? [255, 237, 213] : (idx % 2 === 0 ? [255, 255, 255] : [248, 250, 252]);
          doc.setFillColor(...bg); doc.rect(rx, y, dCols[ci], 7, "F");
          doc.setDrawColor(220, 220, 225); doc.rect(rx, y, dCols[ci], 7, "S");
          doc.setFontSize(7.5); doc.setFont(undefined, isLast ? "bold" : "normal");
          doc.setTextColor(isLast ? 194 : 30, isLast ? 65 : 30, isLast ? 12 : 30);
          const txt = typeof cell === "object" ? cell.text : String(cell);
          const align = typeof cell === "object" ? cell.align : "left";
          doc.text(txt, align === "right" ? rx + dCols[ci] - 2 : rx + 2, y + 5, { align: align === "right" ? "right" : "left" });
          rx += dCols[ci];
        });
        y += 7;
      });
      y += 5;
    }

    // ── All Records Table ──
    if (filtered.length > 0) {
      checkNewPage(20);
      doc.setFontSize(10); doc.setFont(undefined, "bold"); doc.setTextColor(20);
      doc.text(`All Fee Records (${filtered.length})`, margin, y); y += 5;
      const rCols = [45, 22, 28, 27, 22, 22, 18];
      const rHeaders = ["Student", "Class", "Fee", "Amount Due", "Paid", "Balance", "Status"];
      drawTableRow(rHeaders, rCols, 7, true, false);
      filtered.forEach((r, idx) => {
        const s = studentMap[r.student_id];
        const bal = (r.amount_due || 0) - (r.amount_paid || 0);
        const statusColors = { paid: [22, 163, 74], partial: [202, 138, 4], unpaid: [220, 38, 38], overdue: [234, 88, 12] };
        checkNewPage(8);
        const row = [s?.full_name || "—", classMap[r.class_id]?.name || "—", r.fee_name || "—", fmt(r.amount_due), fmt(r.amount_paid || 0), fmt(bal), r.status?.toUpperCase() || "—"];
        let rx = margin;
        const isAlt = idx % 2 !== 0;
        row.forEach((cell, ci) => {
          const bg = isAlt ? [248, 250, 252] : [255, 255, 255];
          doc.setFillColor(...bg); doc.rect(rx, y, rCols[ci], 7, "F");
          doc.setDrawColor(220, 220, 225); doc.rect(rx, y, rCols[ci], 7, "S");
          doc.setFontSize(7);
          if (ci === 6) { const sc = statusColors[r.status] || [100, 100, 100]; doc.setTextColor(...sc); doc.setFont(undefined, "bold"); }
          else if (ci === 5 && bal > 0) { doc.setTextColor(234, 88, 12); doc.setFont(undefined, "normal"); }
          else if (ci === 4) { doc.setTextColor(22, 163, 74); doc.setFont(undefined, "normal"); }
          else { doc.setTextColor(30, 30, 30); doc.setFont(undefined, "normal"); }
          doc.text(cell, rx + 2, y + 5, { maxWidth: rCols[ci] - 4 });
          rx += rCols[ci];
        });
        y += 7;
      });
    }

    // ── Page footers ──
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7.5); doc.setTextColor(160);
      doc.text(`Page ${i} of ${pageCount}  |  ${school?.name || ""}  |  Generated by Skool Pilot`, margin, pageH - 7);
    }

    doc.save(`fee-report-${term}-${format(new Date(), "yyyyMMdd")}.pdf`);
  };

  return (
    <div className="space-y-5">
      {/* Filter bar */}
      <Card className="border-0 shadow-sm p-4">
        <h3 className="font-semibold mb-3 flex items-center gap-2"><FileText className="h-4 w-4 text-primary" />Report Filters</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <Label className="text-xs">Term</Label>
            <Select value={term} onValueChange={setTerm}>
              <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{TERMS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Session</Label>
            <Select value={session} onValueChange={setSession}>
              <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sessions</SelectItem>
                {academicYears.map(y => <SelectItem key={y.id} value={y.id}>{y.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Class</Label>
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classes</SelectItem>
                {classes.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Fee Type</Label>
            <Select value={feeTypeFilter} onValueChange={setFeeTypeFilter}>
              <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {feeTypes.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Status</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="partial">Partial</SelectItem>
                <SelectItem value="unpaid">Unpaid</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Total Expected", value: fmt(totalExpected), IconComp: FileText, color: "bg-blue-50 text-blue-600" },
          { label: "Total Collected", value: fmt(totalCollected), IconComp: CheckCircle2, color: "bg-emerald-50 text-emerald-600" },
          { label: "Outstanding", value: fmt(outstanding), IconComp: AlertCircle, color: outstanding > 0 ? "bg-orange-50 text-orange-600" : "bg-emerald-50 text-emerald-600" },
          { label: "Collection Rate", value: `${collectionRate}%`, IconComp: TrendingUp, color: collectionRate >= 80 ? "bg-emerald-50 text-emerald-600" : collectionRate >= 50 ? "bg-yellow-50 text-yellow-600" : "bg-red-50 text-red-600" },
        ].map(({ label, value, IconComp, color }) => (
          <Card key={label} className="border-0 shadow-sm p-4">
            <div className="flex items-center gap-3">
              <div className={`h-9 w-9 rounded-xl flex items-center justify-center ${color}`}>
                <IconComp className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="font-bold text-sm mt-0.5">{value}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Collection progress bar */}
      <Card className="border-0 shadow-sm p-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium">Collection Progress</span>
          <span className="text-sm font-bold">{collectionRate}%</span>
        </div>
        <div className="h-3 bg-muted rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${collectionRate >= 80 ? "bg-emerald-500" : collectionRate >= 50 ? "bg-yellow-500" : "bg-red-500"}`}
            style={{ width: `${Math.min(collectionRate, 100)}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-muted-foreground mt-1">
          <span>{filtered.length} records</span>
          <span>{debtors.length} debtors · {fullyPaid.length} fully paid</span>
        </div>
      </Card>

      {/* Debtor list */}
      {debtors.length > 0 && (
        <div className="border border-border overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h3 className="font-semibold flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-orange-500" />
              Debtor List <Badge className="bg-orange-100 text-orange-700 ml-1">{debtors.length}</Badge>
            </h3>
          </div>
          <div className="overflow-auto max-h-[65vh]">
            <table className="w-full text-sm">
              <thead className="bg-muted sticky top-0 z-10">
                <tr>
                  {["#", "Student Name", "Adm. No.", "Class", "Total Assigned", "Paid", "Outstanding"].map(h => (
                    <th key={h} className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-4 py-2.5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {debtors.map((s, i) => (
                  <tr key={s.student?.id || i} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 text-muted-foreground">{i + 1}</td>
                    <td className="px-4 py-3 font-medium">{s.student?.full_name || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{s.student?.admission_number || "—"}</td>
                    <td className="px-4 py-3"><Badge variant="secondary" className="text-xs">{s.className}</Badge></td>
                    <td className="px-4 py-3 font-medium">{fmt(s.totalDue)}</td>
                    <td className="px-4 py-3 text-emerald-600 font-medium">{fmt(s.totalPaid)}</td>
                    <td className="px-4 py-3 font-bold text-orange-600 bg-orange-50/50">{fmt(s.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            </div>
            )}

      {debtors.length === 0 && filtered.length > 0 && (
        <Card className="border-0 shadow-sm p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
          <p className="font-semibold text-emerald-700">All students are fully paid!</p>
          <p className="text-sm text-muted-foreground mt-1">No outstanding balances for the selected filters.</p>
        </Card>
      )}

      {filtered.length === 0 && (
        <Card className="border-0 shadow-sm p-8 text-center text-muted-foreground">
          <Clock className="h-8 w-8 mx-auto mb-2 opacity-40" />
          <p className="text-sm">No fee records match the selected filters.</p>
        </Card>
      )}

      {/* PDF Button */}
      <div className="flex justify-end">
        <Button onClick={generatePDF} disabled={filtered.length === 0} className="rounded-xl gap-2">
          <Download className="h-4 w-4" />Print PDF Report
        </Button>
      </div>
    </div>
  );
}