import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import PageHeader from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckCircle2, Clock, AlertTriangle, Flag, Receipt } from "lucide-react";
import AppLoader from "@/components/shared/AppLoader";
import EmptyState from "@/components/shared/EmptyState";
import { ILLUSTRATED_ICONS } from "@/lib/illustratedIcons";
import DeclarePaymentDialog from "@/components/fees/DeclarePaymentDialog";

const STATUS_COLORS = {
  paid: "bg-success/15 text-success",
  partial: "bg-warning/15 text-warning",
  unpaid: "bg-muted text-muted-foreground",
  overdue: "bg-warning/15 text-warning",
  flagged: "bg-destructive/15 text-destructive",
};

const STATUS_ICONS = {
  paid: CheckCircle2, partial: Clock, overdue: AlertTriangle, flagged: Flag, unpaid: Clock,
};

const TERMS = [
  { value: "term_1", label: "1st Term" },
  { value: "term_2", label: "2nd Term" },
  { value: "term_3", label: "3rd Term" },
];

export default function ParentFees() {
  const { user, linkedStudents, schoolId, loading } = useParentContext();
  const qc = useQueryClient();
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [academicYearFilter, setAcademicYearFilter] = useState("");
  const [termFilter, setTermFilter] = useState("");
  const [receiptDialog, setReceiptDialog] = useState(null);
  const [declareDialog, setDeclareDialog] = useState(null);

  const activeStudentId = selectedStudentId || linkedStudents[0]?.id || null;
  const selectedStudent = linkedStudents.find(s => s.id === activeStudentId);

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic_years", schoolId],
    queryFn: () => base44.entities.AcademicYear.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  // Auto-select current academic year and active term on first load
  useEffect(() => {
    if (academicYearFilter || academicYears.length === 0) return;
    const currentYr = academicYears.find(y => y.is_current) || academicYears[0];
    if (!currentYr) return;
    setAcademicYearFilter(currentYr.id);
    // Pick the active term from the year, fallback to term_1
    const activeTerm = currentYr.terms?.find(t => t.is_active);
    const termMap = { "First Term": "term_1", "Second Term": "term_2", "Third Term": "term_3" };
    setTermFilter(activeTerm ? (termMap[activeTerm.name] || "term_1") : "term_1");
  }, [academicYears]);

  // Fetch ONLY this student's fee records for this school — scoped by student_id + school_id
  const { data: feeRecords = [], isLoading: feesLoading } = useQuery({
    queryKey: ["fee_records_parent", activeStudentId, academicYearFilter, termFilter, schoolId],
    queryFn: () => base44.entities.FeeRecord.filter({
      student_id: activeStudentId,
      academic_year_id: academicYearFilter,
      term: termFilter,
      school_id: schoolId,
    }),
    enabled: !!activeStudentId && !!schoolId && !!academicYearFilter && !!termFilter,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["fee_payments_parent", activeStudentId, schoolId],
    queryFn: () => base44.entities.FeePayment.filter({ student_id: activeStudentId, school_id: schoolId }),
    enabled: !!activeStudentId && !!schoolId,
  });

  const totalDue = feeRecords.reduce((s, r) => s + (r.amount_due || 0), 0);
  const totalPaid = feeRecords.reduce((s, r) => s + (r.amount_paid || 0), 0);
  const totalBalance = totalDue - totalPaid;
  const paymentsForRecord = (recordId) => payments.filter(p => p.fee_record_id === recordId);

  if (loading) return <AppLoader />;

  if (linkedStudents.length === 0) {
    return (
      <div>
        <PageHeader title="Fee Statement" />
        <EmptyState illustration={ILLUSTRATED_ICONS.parents} title="No students linked" description="No student accounts are linked to your profile." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Fee Statement" description="View charges, payments, and outstanding balances" />

      {/* Student + Term selectors */}
      <div className="flex flex-wrap gap-4 mb-6">
        {linkedStudents.length > 1 && (
          <div className="flex items-center gap-2">
            <Label className="shrink-0 text-sm">Child:</Label>
            <Select value={activeStudentId} onValueChange={setSelectedStudentId}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                {linkedStudents.map(s => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Label className="shrink-0 text-sm">Year:</Label>
          <Select value={academicYearFilter} onValueChange={(v) => { setAcademicYearFilter(v); setTermFilter(""); }}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Select year" /></SelectTrigger>
            <SelectContent>
              {academicYears.map(y => <SelectItem key={y.id} value={y.id}>{y.name}{y.is_current ? " (Current)" : ""}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label className="shrink-0 text-sm">Term:</Label>
          <Select value={termFilter} onValueChange={setTermFilter} disabled={!academicYearFilter}>
            <SelectTrigger className="w-36"><SelectValue placeholder={academicYearFilter ? "Select term" : "Select year first"} /></SelectTrigger>
            <SelectContent>
              {TERMS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[
          { label: "Total Fees", val: `₦${totalDue.toLocaleString()}` },
          { label: "Amount Paid", val: `₦${totalPaid.toLocaleString()}`, color: "text-success" },
          { label: "Outstanding Balance", val: `₦${totalBalance.toLocaleString()}`, color: totalBalance > 0 ? "text-warning" : "text-success" },
        ].map(s => (
          <Card key={s.label} className="border shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-lg sm:text-xl font-bold mt-0.5 font-mono ${s.color || ""}`}>{s.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {selectedStudent && academicYearFilter && termFilter && (
        <p className="text-sm text-muted-foreground mb-4">
          Showing fees for <strong>{selectedStudent.full_name}</strong> — {academicYears.find(y => y.id === academicYearFilter)?.name}, {TERMS.find(t => t.value === termFilter)?.label}
        </p>
      )}

      {feesLoading ? (
        <div className="text-muted-foreground text-sm">Loading...</div>
      ) : !academicYearFilter || !termFilter ? (
        <EmptyState icon={Receipt} title="Select academic year and term" description="Choose an academic year and term to view fee records." />
      ) : feeRecords.length === 0 ? (
        <EmptyState illustration={ILLUSTRATED_ICONS.fees} title="No fee records" description="No fees have been generated for this term yet. Check back later." />
      ) : (
        <div className="space-y-3">
          {feeRecords.map(record => {
            const balance = (record.amount_due || 0) - (record.amount_paid || 0);
            const Icon = STATUS_ICONS[record.status] || Clock;
            const recPayments = paymentsForRecord(record.id);
            return (
              <Card key={record.id} className="border shadow-sm">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-sm">{record.fee_name}</CardTitle>
                        <p className="text-xs text-muted-foreground">Due: {record.due_date || "—"}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_COLORS[record.status]}`}>{record.status}</span>
                      {recPayments.some(p => p.verification_status === "pending") && (
                        <span className="text-xs px-2 py-1 rounded-full font-medium bg-warning/15 text-warning">Pending verification</span>
                      )}
                      {recPayments.some(p => p.verification_status === "rejected") && (
                        <span className="text-xs px-2 py-1 rounded-full font-medium bg-destructive/15 text-destructive">Rejected</span>
                      )}
                      {recPayments.length > 0 && (
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setReceiptDialog(record)}>
                          <Receipt className="h-3 w-3 mr-1" />Receipt
                        </Button>
                      )}
                      {balance > 0 && (
                        <Button size="sm" className="h-7 text-xs" onClick={() => setDeclareDialog(record)}>
                          Declare payment
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Charged</span>
                    <span className="font-medium font-mono">₦{(record.amount_due || 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Paid</span>
                    <span className="font-medium text-success font-mono">₦{(record.amount_paid || 0).toLocaleString()}</span>
                  </div>
                  {balance > 0 && (
                    <div className="flex justify-between font-semibold border-t pt-2 mt-1">
                      <span>Balance</span>
                      <span className="text-warning font-mono">₦{balance.toLocaleString()}</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Receipt Dialog */}
      <Dialog open={!!receiptDialog} onOpenChange={() => setReceiptDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Payment receipt</DialogTitle></DialogHeader>
          {receiptDialog && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-muted text-sm space-y-1">
                <p className="font-semibold text-base">{selectedStudent?.full_name}</p>
                <p className="text-muted-foreground">{receiptDialog.fee_name} — {TERMS.find(t => t.value === receiptDialog.term)?.label}</p>
              </div>
              <div className="space-y-2">
                {paymentsForRecord(receiptDialog.id).map((p, i) => (
                  <div key={p.id || i} className="p-3 rounded-xl border text-sm">
                    <div className="flex justify-between">
                      <span className="font-medium text-success font-mono">₦{p.amount?.toLocaleString()}</span>
                      <span className="text-muted-foreground">{p.payment_date}</span>
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground mt-1">
                      <span className="capitalize">{p.payment_method?.replace("_", " ")}</span>
                      {p.reference_number && <span>Ref: {p.reference_number}</span>}
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-3 rounded-xl bg-muted flex justify-between text-sm font-semibold">
                <span>Total Paid</span>
                <span className="text-success font-mono">₦{(receiptDialog.amount_paid || 0).toLocaleString()}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Declare Payment Dialog */}
      <DeclarePaymentDialog
        open={!!declareDialog}
        onOpenChange={() => setDeclareDialog(null)}
        feeRecord={declareDialog}
        student={selectedStudent}
        parentEmail={user?.email}
        onSuccess={() => qc.invalidateQueries({ queryKey: ["fee_payments_parent"] })}
      />
    </div>
  );
}