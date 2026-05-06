import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import EmptyState from "@/components/shared/EmptyState";

const STATUS_COLORS = {
  paid: "bg-emerald-100 text-emerald-700",
  partial: "bg-yellow-100 text-yellow-700",
  unpaid: "bg-gray-100 text-gray-600",
  overdue: "bg-orange-100 text-orange-700",
  flagged: "bg-red-100 text-red-700",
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
  const { linkedStudents, schoolId, loading } = useParentContext();
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [termFilter, setTermFilter] = useState("term_1");
  const [receiptDialog, setReceiptDialog] = useState(null);

  const activeStudentId = selectedStudentId || linkedStudents[0]?.id || null;
  const selectedStudent = linkedStudents.find(s => s.id === activeStudentId);

  // Fetch ONLY this student's fee records for this school — scoped by student_id + school_id
  const { data: feeRecords = [], isLoading: feesLoading } = useQuery({
    queryKey: ["fee_records_parent", activeStudentId, termFilter, schoolId],
    queryFn: () => base44.entities.FeeRecord.filter({
      student_id: activeStudentId,
      term: termFilter,
      school_id: schoolId,
    }),
    enabled: !!activeStudentId && !!schoolId,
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

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
    </div>
  );

  if (linkedStudents.length === 0) {
    return (
      <div>
        <PageHeader title="Fee Statement" />
        <EmptyState icon={Receipt} title="No students linked" description="No student accounts are linked to your profile." />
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
          <Label className="shrink-0 text-sm">Term:</Label>
          <Select value={termFilter} onValueChange={setTermFilter}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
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
          { label: "Amount Paid", val: `₦${totalPaid.toLocaleString()}`, color: "text-emerald-600" },
          { label: "Outstanding Balance", val: `₦${totalBalance.toLocaleString()}`, color: totalBalance > 0 ? "text-orange-600" : "text-emerald-600" },
        ].map(s => (
          <Card key={s.label} className="border-0 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-lg sm:text-xl font-bold mt-0.5 ${s.color || ""}`}>{s.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {selectedStudent && (
        <p className="text-sm text-muted-foreground mb-4">
          Showing fees for <strong>{selectedStudent.full_name}</strong> — {TERMS.find(t => t.value === termFilter)?.label}
        </p>
      )}

      {feesLoading ? (
        <div className="text-muted-foreground text-sm">Loading...</div>
      ) : feeRecords.length === 0 ? (
        <EmptyState icon={Receipt} title="No fee records" description="No fees have been generated for this term yet. Please check back later." />
      ) : (
        <div className="space-y-3">
          {feeRecords.map(record => {
            const balance = (record.amount_due || 0) - (record.amount_paid || 0);
            const Icon = STATUS_ICONS[record.status] || Clock;
            const recPayments = paymentsForRecord(record.id);
            return (
              <Card key={record.id} className="border-0 shadow-sm">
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
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_COLORS[record.status]}`}>{record.status}</span>
                      {recPayments.length > 0 && (
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setReceiptDialog(record)}>
                          <Receipt className="h-3 w-3 mr-1" />Receipt
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Charged</span>
                    <span className="font-medium">₦{(record.amount_due || 0).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Paid</span>
                    <span className="font-medium text-emerald-600">₦{(record.amount_paid || 0).toLocaleString()}</span>
                  </div>
                  {balance > 0 && (
                    <div className="flex justify-between font-semibold border-t pt-2 mt-1">
                      <span>Balance</span>
                      <span className="text-orange-600">₦{balance.toLocaleString()}</span>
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
          <DialogHeader><DialogTitle>Payment Receipt</DialogTitle></DialogHeader>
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
                      <span className="font-medium text-emerald-600">₦{p.amount?.toLocaleString()}</span>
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
                <span className="text-emerald-600">₦{(receiptDialog.amount_paid || 0).toLocaleString()}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}