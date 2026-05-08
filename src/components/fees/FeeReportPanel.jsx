import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { FileText, Download, TrendingUp, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { format } from "date-fns";
import { jsPDF } from "jspdf";

// Simple table drawing helper (no external library needed)
function drawTable(doc, { startY, head, body, colWidths, pageW = 210, margin = 14 }) {
  const rowH = 8;
  const headerH = 9;
  let y = startY;
  const totalW = colWidths.reduce((a, b) => a + b, 0);

  // Header row
  doc.setFillColor(59, 130, 246);
  doc.rect(margin, y, totalW, headerH, "F");
  doc.setTextColor(255); doc.setFontSize(8); doc.setFont(undefined, "bold");
  let cx = margin;
  head[0].forEach((h, i) => { doc.text(String(h), cx + 2, y + 6); cx += colWidths[i]; });
  y += headerH;

  // Body rows
  doc.setFont(undefined, "normal");
  body.forEach((row, ri) => {
    if (y > 270) { doc.addPage(); y = 15; }
    doc.setFillColor(ri % 2 === 0 ? 255 : 248, ri % 2 === 0 ? 255 : 250, ri % 2 === 0 ? 255 : 252);
    doc.rect(margin, y, totalW, rowH, "F");
    doc.setTextColor(30);
    cx = margin;
    row.forEach((cell, i) => {
      const text = String(cell ?? "—");
      doc.text(text, cx + 2, y + 5.5, { maxWidth: colWidths[i] - 4 });
      cx += colWidths[i];
    });
    y += rowH;
  });

  // Border
  doc.setDrawColor(220); doc.setLineWidth(0.2);
  doc.rect(margin, startY, totalW, y - startY);
  doc.setTextColor(0);
  return y;
}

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
    let y = 15;

    // Header
    if (school?.logo_url) {
      try { doc.addImage(school.logo_url, "PNG", 14, y, 20, 20); } catch (_) {}
    }
    doc.setFontSize(18);
    doc.setFont(undefined, "bold");
    doc.text(school?.name || "School", school?.logo_url ? 38 : 14, y + 8);
    doc.setFontSize(11);
    doc.setFont(undefined, "normal");
    doc.text("Fee Collection Report", school?.logo_url ? 38 : 14, y + 15);
    y += 28;

    // Meta info box
    doc.setFillColor(245, 247, 250);
    doc.roundedRect(14, y, pageW - 28, 28, 2, 2, "F");
    doc.setFontSize(9);
    const leftCol = [
      ["Session:", sessionLabel],
      ["Term:", termLabel],
      ["Class:", classFilter !== "all" ? (classMap[classFilter]?.name || "—") : "All Classes"],
    ];
    const rightCol = [
      ["Date Generated:", format(new Date(), "dd MMM yyyy, HH:mm")],
      ["Generated By:", adminEmail || "Admin"],
      ["Fee Type:", feeTypeFilter !== "all" ? feeTypeFilter : "All Types"],
    ];
    leftCol.forEach(([k, v], i) => {
      doc.setFont(undefined, "bold"); doc.text(k, 18, y + 7 + i * 7);
      doc.setFont(undefined, "normal"); doc.text(v, 45, y + 7 + i * 7);
    });
    rightCol.forEach(([k, v], i) => {
      doc.setFont(undefined, "bold"); doc.text(k, pageW / 2 + 5, y + 7 + i * 7);
      doc.setFont(undefined, "normal"); doc.text(v, pageW / 2 + 32, y + 7 + i * 7);
    });
    y += 34;

    // Summary metrics
    doc.setFontSize(11);
    doc.setFont(undefined, "bold");
    doc.text("Financial Summary", 14, y);
    y += 6;

    const metrics = [
      ["Total Expected Revenue", fmt(totalExpected), [230, 240, 255]],
      ["Total Collected", fmt(totalCollected), [220, 250, 230]],
      ["Outstanding Balance", fmt(outstanding), outstanding > 0 ? [255, 235, 220] : [220, 250, 230]],
      ["Collection Rate", `${collectionRate}%`, collectionRate >= 80 ? [220, 250, 230] : collectionRate >= 50 ? [255, 250, 210] : [255, 230, 230]],
    ];
    const mW = (pageW - 28 - 9) / 4;
    metrics.forEach(([label, val, bg], i) => {
      const x = 14 + i * (mW + 3);
      doc.setFillColor(...bg);
      doc.roundedRect(x, y, mW, 18, 2, 2, "F");
      doc.setFontSize(8); doc.setFont(undefined, "normal"); doc.setTextColor(100);
      doc.text(label, x + 3, y + 6);
      doc.setFontSize(11); doc.setFont(undefined, "bold"); doc.setTextColor(30);
      doc.text(val, x + 3, y + 14);
    });
    doc.setTextColor(0);
    y += 25;

    // Debtor list
    if (debtors.length > 0) {
      doc.setFontSize(11);
      doc.setFont(undefined, "bold");
      doc.text(`Debtor List (${debtors.length} student${debtors.length !== 1 ? "s" : ""} with outstanding balance)`, 14, y);
      y += 5;

      y = drawTable(doc, {
        startY: y,
        head: [["#", "Student Name", "Adm. No.", "Class", "Total Assigned", "Amt Paid", "Balance"]],
        body: debtors.map((s, idx) => [
          idx + 1,
          s.student?.full_name || "—",
          s.student?.admission_number || "—",
          s.className,
          fmt(s.totalDue),
          fmt(s.totalPaid),
          fmt(s.balance),
        ]),
        colWidths: [10, 45, 25, 22, 30, 28, 22],
        pageW,
      }) + 8;
    }

    // Full records table
    if (filtered.length > 0) {
      if (y > 220) { doc.addPage(); y = 15; }
      doc.setFontSize(11);
      doc.setFont(undefined, "bold");
      doc.text(`All Fee Records (${filtered.length})`, 14, y);
      y += 5;

      drawTable(doc, {
        startY: y,
        head: [["Student", "Class", "Fee", "Amount Due", "Paid", "Balance", "Status"]],
        body: filtered.map(r => {
          const s = studentMap[r.student_id];
          return [
            s?.full_name || "—",
            classMap[r.class_id]?.name || "—",
            r.fee_name || "—",
            fmt(r.amount_due),
            fmt(r.amount_paid),
            fmt((r.amount_due || 0) - (r.amount_paid || 0)),
            r.status?.toUpperCase() || "—",
          ];
        }),
        colWidths: [42, 20, 25, 25, 22, 22, 18],
        pageW,
      });
    }

    // Footer
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Page ${i} of ${pageCount} — ${school?.name || ""} — Generated by Skool Pilot`, 14, doc.internal.pageSize.getHeight() - 8);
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
        <Card className="border-0 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h3 className="font-semibold flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-orange-500" />
              Debtor List <Badge className="bg-orange-100 text-orange-700 ml-1">{debtors.length}</Badge>
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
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
        </Card>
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