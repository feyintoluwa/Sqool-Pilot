import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/shared/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckCircle2, Clock, AlertTriangle, Flag, Download, Receipt } from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";

const STATUS_COLORS = {
  paid: "bg-emerald-100 text-emerald-700",
  partial: "bg-yellow-100 text-yellow-700",
  unpaid: "bg-gray-100 text-gray-600",
  overdue: "bg-orange-100 text-orange-700",
  flagged: "bg-red-100 text-red-700",
};

const STATUS_ICONS = {
  paid: CheckCircle2,
  partial: Clock,
  overdue: AlertTriangle,
  flagged: Flag,
  unpaid: Clock,
};

export default function ParentFees() {
  const [user, setUser] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [termFilter, setTermFilter] = useState("term_1");
  const [receiptDialog, setReceiptDialog] = useState(null);

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      if (u?.student_ids?.length) setSelectedStudentId(u.student_ids[0]);
    });
  }, []);

  const { data: students = [] } = useQuery({
    queryKey: ["students_parent", user?.student_ids],
    queryFn: () => base44.entities.Student.filter({ id: { $in: user.student_ids } }),
    enabled: !!user?.student_ids?.length,
  });

  const { data: feeRecords = [], isLoading } = useQuery({
    queryKey: ["fee_records_parent", selectedStudentId, termFilter],
    queryFn: () => base44.entities.FeeRecord.filter({ student_id: selectedStudentId, term: termFilter }),
    enabled: !!selectedStudentId,
  });

  const { data: payments = [] } = useQuery({
    queryKey: ["fee_payments_parent", selectedStudentId],
    queryFn: () => base44.entities.FeePayment.filter({ student_id: selectedStudentId }),
    enabled: !!selectedStudentId,
  });

  const selectedStudent = students.find(s => s.id === selectedStudentId);

  const totalDue = feeRecords.reduce((s, r) => s + (r.amount_due || 0), 0);
  const totalPaid = feeRecords.reduce((s, r) => s + (r.amount_paid || 0), 0);
  const totalBalance = totalDue - totalPaid;

  const paymentsForRecord = (recordId) => payments.filter(p => p.fee_record_id === recordId);

  if (!user?.student_ids?.length) {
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
        {students.length > 1 && (
          <div className="flex items-center gap-2">
            <Label className="shrink-0">Child:</Label>
            <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                {students.map(s => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Label className="shrink-0">Term:</Label>
          <Select value={termFilter} onValueChange={setTermFilter}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="term_1">Term 1</SelectItem>
              <SelectItem value="term_2">Term 2</SelectItem>
              <SelectItem value="term_3">Term 3</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[
          { label: "Total Charged", val: `₦${totalDue.toLocaleString()}`, color: "" },
          { label: "Total Paid", val: `₦${totalPaid.toLocaleString()}`, color: "text-emerald-600" },
          { label: "Outstanding", val: `₦${totalBalance.toLocaleString()}`, color: totalBalance > 0 ? "text-orange-600" : "text-emerald-600" },
        ].map(s => (
          <Card key={s.label} className="border-0 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-lg sm:text-xl font-bold mt-0.5 ${s.color}`}>{s.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Fee records */}
      {isLoading ? (
        <div className="text-muted-foreground text-sm">Loading...</div>
      ) : feeRecords.length === 0 ? (
        <EmptyState icon={Receipt} title="No fee records" description="No fees have been generated for this term yet." />
      ) : (
        <div className="space-y-3">
          {feeRecords.map(record => {
            const balance = record.amount_due - record.amount_paid;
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
                        <CardTitle className="text-sm">{record.fee_category_name}</CardTitle>
                        <p className="text-xs text-muted-foreground">Due: {record.due_date}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${STATUS_COLORS[record.status]}`}>
                        {record.status}
                      </span>
                      {recPayments.length > 0 && (
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setReceiptDialog(record)}>
                          <Receipt className="h-3 w-3 mr-1" /> Receipt
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex justify-between text-sm mt-1">
                    <span className="text-muted-foreground">Charged</span>
                    <span className="font-medium">₦{record.amount_due?.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm mt-1">
                    <span className="text-muted-foreground">Paid</span>
                    <span className="font-medium text-emerald-600">₦{record.amount_paid?.toLocaleString()}</span>
                  </div>
                  {balance > 0 && (
                    <div className="flex justify-between text-sm mt-1 font-semibold border-t pt-1 mt-2">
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
          <DialogHeader>
            <DialogTitle>Payment Receipt</DialogTitle>
          </DialogHeader>
          {receiptDialog && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-muted text-sm space-y-1">
                <p className="font-semibold text-base">{selectedStudent?.full_name}</p>
                <p className="text-muted-foreground">{receiptDialog.fee_category_name} — {receiptDialog.term.replace("_", " ")}</p>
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
                <span className="text-emerald-600">₦{receiptDialog.amount_paid?.toLocaleString()}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}