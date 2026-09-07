import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import DataTable from "@/components/shared/DataTable";
import FeeReportPanel from "@/components/fees/FeeReportPanel";
import PaymentApprovalsQueue from "@/components/fees/PaymentApprovalsQueue";
import { Zap, CreditCard, Flag, Bell, AlertTriangle, BarChart2, CheckCircle2, Receipt, Download } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const STATUS_COLORS = {
  paid: "bg-success/15 text-success",
  partial: "bg-warning/15 text-warning",
  unpaid: "bg-muted text-muted-foreground",
  overdue: "bg-warning/15 text-warning",
  flagged: "bg-destructive/15 text-destructive",
};

const TERMS = [
  { value: "term_1", label: "1st Term" },
  { value: "term_2", label: "2nd Term" },
  { value: "term_3", label: "3rd Term" },
];

export default function FeeRecords() {
  const { school } = useSchoolContext();
  const schoolId = school?.id;
  const qc = useQueryClient();
  const [academicYearFilter, setAcademicYearFilter] = useState("");
  const [termFilter, setTermFilter] = useState("term_1");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [payDialog, setPayDialog] = useState(null);
  const [payForm, setPayForm] = useState({ amount: "", payment_date: format(new Date(), "yyyy-MM-dd"), payment_method: "cash", reference_number: "", notes: "" });
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptView, setReceiptView] = useState(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const { data: fees = [] } = useQuery({
    queryKey: ["fees", schoolId],
    queryFn: () => base44.entities.Fee.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: records = [], isLoading } = useQuery({
    queryKey: ["fee_records", schoolId, termFilter, academicYearFilter],
    queryFn: () => base44.entities.FeeRecord.filter({ school_id: schoolId, term: termFilter, ...(academicYearFilter && academicYearFilter !== "all" ? { academic_year_id: academicYearFilter } : {}) }),
    enabled: !!schoolId,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["fee_payments", schoolId],
    queryFn: () => base44.entities.FeePayment.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  // All records across terms for the report panel
  const { data: allRecords = [] } = useQuery({
    queryKey: ["fee_records_all", schoolId],
    queryFn: () => base44.entities.FeeRecord.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", schoolId],
    queryFn: () => base44.entities.Student.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: mappings = [] } = useQuery({
    queryKey: ["fee_class_mappings", schoolId],
    queryFn: () => base44.entities.FeeClassMapping.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic_years", schoolId],
    queryFn: () => base44.entities.AcademicYear.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const currentYear = academicYears.find(y => y.is_current);
  const studentMap = Object.fromEntries(students.map(s => [s.id, s]));
  const classMap = Object.fromEntries(classes.map(c => [c.id, c]));
  const paymentsByRecord = (recordId) => payments.filter(p => p.fee_record_id === recordId);

  // Auto-select current academic year on first load
  useEffect(() => {
    if (academicYearFilter || academicYears.length === 0) return;
    const yr = currentYear || academicYears[0];
    if (yr) setAcademicYearFilter(yr.id);
  }, [academicYears]);

  const getFeeClassIds = (fee) => {
    if (fee.apply_to_all_classes) return classes.map(c => c.id);
    return mappings.filter(m => m.fee_id === fee.id).map(m => m.class_id);
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const publishedFees = fees.filter(f => f.is_published && f.term === termFilter);
      if (publishedFees.length === 0) throw new Error("No published fees for this term. Publish fees in Fee Structure first.");

      const activeStudents = students.filter(s => s.status === "active" && s.school_id === schoolId);
      const toCreate = [];

      for (const fee of publishedFees) {
        const applicableClassIds = getFeeClassIds(fee);
        const eligibleStudents = activeStudents.filter(s => applicableClassIds.includes(s.class_id));

        for (const student of eligibleStudents) {
          // Strict duplicate check: same student + fee + term
          const existing = records.find(r =>
            r.student_id === student.id &&
            r.fee_id === fee.id &&
            r.term === termFilter
          );
          if (existing) continue;

          toCreate.push({
            student_id: student.id,
            class_id: student.class_id || "",
            school_id: schoolId,
            fee_id: fee.id,
            fee_name: fee.name,
            term: termFilter,
            academic_year_id: (academicYearFilter && academicYearFilter !== "all") ? academicYearFilter : (currentYear?.id || ""),
            amount_due: fee.amount,
            amount_paid: 0,
            status: "unpaid",
            due_date: format(new Date(Date.now() + 14 * 86400000), "yyyy-MM-dd"),
            parent_email: student.parent_email || "",
            parent_name: student.parent_name || "",
          });
        }
      }

      if (toCreate.length === 0) return { count: 0 };
      for (const rec of toCreate) {
        await base44.entities.FeeRecord.create(rec);
      }
      return { count: toCreate.length };
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      toast.success(data.count > 0 ? `Generated ${data.count} fee record(s)` : "All records already exist for this term");
    },
    onError: (e) => toast.error(e.message),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: async ({ record, payData, receipt }) => {
      const user = await base44.auth.me();
      // Recalculate from record's amount_paid to avoid double-counting
      const newPaid = (record.amount_paid || 0) + parseFloat(payData.amount);
      const balance = record.amount_due - newPaid;
      const newStatus = balance <= 0 ? "paid" : newPaid > 0 ? "partial" : "unpaid";

      let receiptUrl = "";
      if (receipt) {
        setUploadingReceipt(true);
        const { file_url } = await base44.integrations.Core.UploadFile({ file: receipt });
        receiptUrl = file_url;
        setUploadingReceipt(false);
      }

      await base44.entities.FeePayment.create({
        fee_record_id: record.id,
        student_id: record.student_id,
        school_id: schoolId,
        amount: parseFloat(payData.amount),
        payment_date: payData.payment_date,
        payment_method: payData.payment_method,
        reference_number: payData.reference_number,
        recorded_by: user.email,
        notes: payData.notes,
        verification_status: "approved",
        verified_by: user.email,
        verified_at: new Date().toISOString(),
        receipt_url: receiptUrl,
      });

      await base44.entities.FeeRecord.update(record.id, { amount_paid: newPaid, status: newStatus });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      qc.invalidateQueries({ queryKey: ["fee_records_all"] });
      qc.invalidateQueries({ queryKey: ["fee_payments"] });
      setPayDialog(null);
      setReceiptFile(null);
      toast.success("Payment recorded");
    },
    onError: () => setUploadingReceipt(false),
  });

  const openPayDialog = (record) => {
    setPayDialog(record);
    setReceiptFile(null);
    setPayForm({
      amount: ((record.amount_due || 0) - (record.amount_paid || 0)).toString(),
      payment_date: format(new Date(), "yyyy-MM-dd"),
      payment_method: "cash",
      reference_number: "",
      notes: "",
    });
  };

  // Apply filters
  let filteredRecords = records;
  if (classFilter !== "all") filteredRecords = filteredRecords.filter(r => r.class_id === classFilter);
  if (statusFilter !== "all") filteredRecords = filteredRecords.filter(r => r.status === statusFilter);

  const totalDue = filteredRecords.reduce((s, r) => s + (r.amount_due || 0), 0);
  const totalPaid = filteredRecords.reduce((s, r) => s + (r.amount_paid || 0), 0);
  const flaggedCount = filteredRecords.filter(r => r.flagged).length;
  const publishedCount = fees.filter(f => f.is_published && f.term === termFilter).length;
  const collectionRate = totalDue > 0 ? Math.round((totalPaid / totalDue) * 100) : 0;

  const columns = [
    {
      key: "student", label: "Student", sortable: true, sortAccessor: (r) => studentMap[r.student_id]?.full_name || "Unknown",
      render: (r) => {
        const s = studentMap[r.student_id];
        return (
          <div>
            <p className="font-medium text-sm">{s?.full_name || "Unknown"}</p>
            <p className="text-xs text-muted-foreground">{s?.admission_number ? `#${s.admission_number}` : ""} {classMap[r.class_id]?.name || "—"}</p>
          </div>
        );
      }
    },
    { key: "fee_name", label: "Fee", render: (r) => <span className="text-sm">{r.fee_name}</span> },
    { key: "amount_due", label: "Amount Due", numeric: true, sortable: true, render: (r) => <span className="text-sm font-medium font-mono">₦{(r.amount_due || 0).toLocaleString()}</span> },
    { key: "amount_paid", label: "Paid", numeric: true, render: (r) => <span className="text-sm text-success font-medium font-mono">₦{(r.amount_paid || 0).toLocaleString()}</span> },
    {
      key: "balance", label: "Balance", numeric: true,
      render: (r) => {
        const bal = (r.amount_due || 0) - (r.amount_paid || 0);
        return <span className={`text-sm font-semibold font-mono ${bal > 0 ? "text-warning" : "text-success"}`}>₦{bal.toLocaleString()}</span>;
      }
    },
    {
      key: "status", label: "Status", sortable: true, align: "center",
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[r.status] || ""}`}>{r.status}</span>
          {r.flagged && <Flag className="h-3.5 w-3.5 text-destructive" />}
        </div>
      )
    },
    {
      key: "receipt", label: "Receipt", align: "center",
      render: (r) => {
        const recPayments = paymentsByRecord(r.id).filter(p => p.receipt_url);
        if (recPayments.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
        return (
          <div className="flex items-center justify-center gap-1">
            {recPayments.map((p, i) => (
              <button
                key={p.id || i}
                onClick={() => setReceiptView(p.receipt_url)}
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                title="View receipt"
              >
                <Receipt className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        );
      }
    },
    {
      key: "actions", label: "", align: "center",
      render: (r) => r.status !== "paid" && (
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openPayDialog(r)}>
          <CreditCard className="h-3 w-3 mr-1" />Pay
        </Button>
      )
    },
  ];

  return (
    <div>
      <PageHeader
        title="Fee Records"
        description="Generate, manage, and report on student fee records"
        actions={
          <Button onClick={() => generateMutation.mutate()} loading={generateMutation.isPending}>
            <Zap className="h-4 w-4" />
            {generateMutation.isPending ? "Generating..." : "Generate records"}
          </Button>
        }
      />

      <Tabs defaultValue="records">
        <TabsList className="mb-5">
          <TabsTrigger value="records">Fee Records</TabsTrigger>
          <TabsTrigger value="approvals"><CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />Payment Approvals</TabsTrigger>
          <TabsTrigger value="report"><BarChart2 className="h-3.5 w-3.5 mr-1.5" />Fee Reports & PDF</TabsTrigger>
        </TabsList>

        <TabsContent value="records">
          {publishedCount === 0 && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-warning/10 border border-warning/20 text-warning text-sm mb-4">
              <Bell className="h-4 w-4 shrink-0" />
              <span>No published fees for this term. Go to <strong>Fee Structure</strong> to create and publish fees first.</span>
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-wrap gap-3 mb-5 items-center">
            <div className="flex items-center gap-2">
              <Label className="shrink-0 text-sm">Year:</Label>
              <Select value={academicYearFilter} onValueChange={setAcademicYearFilter}>
                <SelectTrigger className="w-40 h-8 text-sm"><SelectValue placeholder="All years" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Years</SelectItem>
                  {academicYears.map(y => <SelectItem key={y.id} value={y.id}>{y.name}{y.is_current ? " (Current)" : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label className="shrink-0 text-sm">Term:</Label>
              <Select value={termFilter} onValueChange={setTermFilter}>
                <SelectTrigger className="w-32 h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{TERMS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label className="shrink-0 text-sm">Class:</Label>
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="w-36 h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Classes</SelectItem>
                  {classes.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label className="shrink-0 text-sm">Status:</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-32 h-8 text-sm"><SelectValue /></SelectTrigger>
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

          {/* Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
            {[
              { label: "Total Records", val: filteredRecords.length },
              { label: "Total Due", val: `₦${totalDue.toLocaleString()}` },
              { label: "Total Collected", val: `₦${totalPaid.toLocaleString()}`, green: true },
              { label: "Outstanding", val: `₦${(totalDue - totalPaid).toLocaleString()}`, warn: (totalDue - totalPaid) > 0 },
            ].map(s => (
              <Card key={s.label} className="border shadow-sm">
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className={`text-xl font-bold mt-0.5 font-mono ${s.warn ? "text-warning" : s.green ? "text-success" : ""}`}>{s.val}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Collection rate bar */}
          {filteredRecords.length > 0 && (
            <div className="mb-5 p-3 rounded-xl bg-muted/50 border border-border">
              <div className="flex justify-between text-xs text-muted-foreground mb-1">
                <span>Collection Rate</span>
                <span className="font-semibold text-foreground">{collectionRate}%</span>
              </div>
              <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${collectionRate >= 80 ? "bg-success" : collectionRate >= 50 ? "bg-warning" : "bg-destructive"}`}
                  style={{ width: `${Math.min(collectionRate, 100)}%` }}
                />
              </div>
            </div>
          )}

          {flaggedCount > 0 && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm mb-4">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{flaggedCount} students flagged for overdue fees.</span>
            </div>
          )}

          <DataTable
            columns={columns}
            data={filteredRecords}
            isLoading={isLoading}
            paginate
            emptyMessage="No fee records for this term. Click Generate records to create them."
            onResetFilters={() => { setClassFilter("all"); setStatusFilter("all"); }}
          />
        </TabsContent>

        <TabsContent value="approvals">
          <PaymentApprovalsQueue />
        </TabsContent>

        <TabsContent value="report">
          <FeeReportPanel
            records={allRecords}
            students={students}
            classes={classes}
            fees={fees}
            academicYears={academicYears}
            school={school}
            adminEmail={school?.admin_email}
          />
        </TabsContent>
      </Tabs>

      {/* Payment Dialog */}
      <Dialog open={!!payDialog} onOpenChange={() => setPayDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Record payment</DialogTitle></DialogHeader>
          {payDialog && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-xl bg-muted text-sm">
                <p className="font-medium">{studentMap[payDialog.student_id]?.full_name}</p>
                <p className="text-muted-foreground">{payDialog.fee_name} — Balance: ₦{((payDialog.amount_due || 0) - (payDialog.amount_paid || 0)).toLocaleString()}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount (₦)</Label>
                  <Input className="mt-1.5 h-10 rounded-xl" type="number" value={payForm.amount} onChange={e => setPayForm(f => ({ ...f, amount: e.target.value }))} />
                </div>
                <div>
                  <Label>Payment Date</Label>
                  <Input className="mt-1.5 h-10 rounded-xl" type="date" value={payForm.payment_date} onChange={e => setPayForm(f => ({ ...f, payment_date: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label>Payment Method</Label>
                <Select value={payForm.payment_method} onValueChange={v => setPayForm(f => ({ ...f, payment_method: v }))}>
                  <SelectTrigger className="mt-1.5 h-10 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Reference Number</Label>
                                  <Input className="mt-1.5 h-10 rounded-xl" placeholder="e.g. TXN-12345" value={payForm.reference_number} onChange={e => setPayForm(f => ({ ...f, reference_number: e.target.value }))} />
              </div>
              <div>
                <Label>Notes</Label>
                                   <Textarea className="mt-1.5 rounded-xl" rows={2} value={payForm.notes} onChange={e => setPayForm(f => ({ ...f, notes: e.target.value }))} />
               </div>
              <div>
                <Label>Receipt / Proof of Payment (optional)</Label>
                <Input
                  type="file"
                  accept="image/*,application/pdf"
                  className="mt-1.5 h-10 rounded-xl cursor-pointer file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-primary file:text-primary-foreground"
                  onChange={e => setReceiptFile(e.target.files?.[0] || null)}
                />
                {receiptFile && (
                  <p className="text-xs text-muted-foreground mt-1">Selected: {receiptFile.name}</p>
                )}
               </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialog(null)}>Cancel</Button>
            <Button
              onClick={() => recordPaymentMutation.mutate({ record: payDialog, payData: payForm, receipt: receiptFile })}
              loading={recordPaymentMutation.isPending || uploadingReceipt}
              disabled={!payForm.amount || parseFloat(payForm.amount) <= 0}
            >
              {uploadingReceipt ? "Uploading receipt..." : recordPaymentMutation.isPending ? "Saving..." : "Record payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt Viewer Dialog */}
      <Dialog open={!!receiptView} onOpenChange={() => setReceiptView(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Payment Receipt</DialogTitle>
          </DialogHeader>
          {receiptView && (
            <div className="space-y-3">
              {receiptView.match(/\.(pdf)$/i) ? (
                <iframe src={receiptView} className="w-full h-[60vh] rounded-xl border" title="Receipt" />
              ) : (
                <img src={receiptView} alt="Receipt" className="w-full rounded-xl border" />
              )}
              <a href={receiptView} download target="_blank" rel="noreferrer">
                <Button variant="outline" className="w-full">
                  <Download className="h-4 w-4" />
                  Download receipt
                </Button>
              </a>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}