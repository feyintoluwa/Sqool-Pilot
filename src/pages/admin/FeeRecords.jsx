import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import DataTable from "@/components/shared/DataTable";
import { Zap, CreditCard, Flag, Bell, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

const STATUS_COLORS = {
  paid: "bg-emerald-100 text-emerald-700",
  partial: "bg-yellow-100 text-yellow-700",
  unpaid: "bg-gray-100 text-gray-600",
  overdue: "bg-orange-100 text-orange-700",
  flagged: "bg-red-100 text-red-700",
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
  const [termFilter, setTermFilter] = useState("term_1");
  const [classFilter, setClassFilter] = useState("all");
  const [payDialog, setPayDialog] = useState(null);
  const [payForm, setPayForm] = useState({ amount: "", payment_date: format(new Date(), "yyyy-MM-dd"), payment_method: "cash", reference_number: "", notes: "" });

  const { data: fees = [] } = useQuery({
    queryKey: ["fees", schoolId],
    queryFn: () => base44.entities.Fee.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: records = [], isLoading } = useQuery({
    queryKey: ["fee_records", schoolId, termFilter],
    queryFn: () => base44.entities.FeeRecord.filter({ school_id: schoolId, term: termFilter }),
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

  // Determine which classes a fee applies to
  const getFeeClassIds = (fee) => {
    if (fee.apply_to_all_classes) return classes.map(c => c.id);
    return mappings.filter(m => m.fee_id === fee.id).map(m => m.class_id);
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const publishedFees = fees.filter(f => f.is_published && f.term === termFilter);
      if (publishedFees.length === 0) throw new Error("No published fees found for this term. Please publish fees in the Fee Structure page first.");

      const activeStudents = students.filter(s => s.status === "active");
      const toCreate = [];

      for (const fee of publishedFees) {
        const applicableClassIds = getFeeClassIds(fee);
        const eligibleStudents = activeStudents.filter(s => applicableClassIds.includes(s.class_id));

        for (const student of eligibleStudents) {
          // Duplicate check
          const existing = records.find(r => r.student_id === student.id && r.fee_id === fee.id && r.term === termFilter);
          if (existing) continue;

          toCreate.push({
            student_id: student.id,
            class_id: student.class_id || "",
            school_id: schoolId,
            fee_id: fee.id,
            fee_name: fee.name,
            term: termFilter,
            academic_year_id: currentYear?.id || "",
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

      // Batch create
      for (const rec of toCreate) {
        await base44.entities.FeeRecord.create(rec);
      }
      return { count: toCreate.length };
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      toast.success(data.count > 0 ? `Generated ${data.count} fee record(s)` : "All records already exist for this term");
    },
    onError: (e) => toast.error(e.message),
  });

  const recordPaymentMutation = useMutation({
    mutationFn: async ({ record, payData }) => {
      const user = await base44.auth.me();
      const newPaid = (record.amount_paid || 0) + parseFloat(payData.amount);
      const balance = record.amount_due - newPaid;
      const newStatus = balance <= 0 ? "paid" : newPaid > 0 ? "partial" : "unpaid";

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
      });

      await base44.entities.FeeRecord.update(record.id, { amount_paid: newPaid, status: newStatus });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      setPayDialog(null);
      toast.success("Payment recorded");
    },
  });

  const openPayDialog = (record) => {
    setPayDialog(record);
    setPayForm({ amount: (record.amount_due - record.amount_paid).toString(), payment_date: format(new Date(), "yyyy-MM-dd"), payment_method: "cash", reference_number: "", notes: "" });
  };

  const filteredRecords = classFilter === "all" ? records : records.filter(r => r.class_id === classFilter);

  const totalDue = filteredRecords.reduce((s, r) => s + (r.amount_due || 0), 0);
  const totalPaid = filteredRecords.reduce((s, r) => s + (r.amount_paid || 0), 0);
  const flaggedCount = filteredRecords.filter(r => r.flagged).length;

  const publishedCount = fees.filter(f => f.is_published && f.term === termFilter).length;

  const columns = [
    {
      key: "student", label: "Student",
      render: (r) => {
        const s = studentMap[r.student_id];
        return (
          <div>
            <p className="font-medium text-sm">{s?.full_name || "Unknown"}</p>
            <p className="text-xs text-muted-foreground">{classMap[r.class_id]?.name || "—"}</p>
          </div>
        );
      }
    },
    { key: "fee_name", label: "Fee", render: (r) => <span className="text-sm">{r.fee_name}</span> },
    { key: "amount_due", label: "Amount Due", render: (r) => <span className="text-sm font-medium">₦{r.amount_due?.toLocaleString()}</span> },
    { key: "amount_paid", label: "Paid", render: (r) => <span className="text-sm text-emerald-600 font-medium">₦{(r.amount_paid || 0)?.toLocaleString()}</span> },
    { key: "balance", label: "Balance", render: (r) => <span className="text-sm font-semibold text-orange-600">₦{((r.amount_due || 0) - (r.amount_paid || 0)).toLocaleString()}</span> },
    {
      key: "status", label: "Status",
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[r.status]}`}>{r.status}</span>
          {r.flagged && <Flag className="h-3.5 w-3.5 text-red-500" />}
        </div>
      )
    },
    {
      key: "actions", label: "",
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
        description="Generate and manage student fee records by term"
        actions={
          <Button onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}>
            <Zap className="h-4 w-4 mr-1.5" />
            {generateMutation.isPending ? "Generating..." : "Generate Records"}
          </Button>
        }
      />

      {publishedCount === 0 && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-sm mb-4">
          <Bell className="h-4 w-4 shrink-0" />
          <span>No published fees for this term. Go to <strong>Fee Structure</strong> to create and publish fees first.</span>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5 items-center">
        <div className="flex items-center gap-2">
          <Label className="shrink-0 text-sm">Term:</Label>
          <Select value={termFilter} onValueChange={setTermFilter}>
            <SelectTrigger className="w-32 h-8 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TERMS.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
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
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {[
          { label: "Total Records", val: filteredRecords.length },
          { label: "Total Due", val: `₦${totalDue.toLocaleString()}` },
          { label: "Total Collected", val: `₦${totalPaid.toLocaleString()}` },
          { label: "Outstanding", val: `₦${(totalDue - totalPaid).toLocaleString()}`, warn: (totalDue - totalPaid) > 0 },
        ].map(s => (
          <Card key={s.label} className="border-0 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-xl font-bold mt-0.5 ${s.warn ? "text-orange-500" : ""}`}>{s.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {flaggedCount > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm mb-4">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{flaggedCount} student(s) flagged for overdue fees.</span>
        </div>
      )}

      <DataTable columns={columns} data={filteredRecords} isLoading={isLoading} emptyMessage="No fee records. Click 'Generate Records' to create them for this term." />

      {/* Payment Dialog */}
      <Dialog open={!!payDialog} onOpenChange={() => setPayDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Record Payment</DialogTitle></DialogHeader>
          {payDialog && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-xl bg-muted text-sm">
                <p className="font-medium">{studentMap[payDialog.student_id]?.full_name}</p>
                <p className="text-muted-foreground">{payDialog.fee_name} — Balance: ₦{((payDialog.amount_due || 0) - (payDialog.amount_paid || 0)).toLocaleString()}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount (₦)</Label>
                  <Input className="mt-1.5" type="number" value={payForm.amount} onChange={e => setPayForm(f => ({ ...f, amount: e.target.value }))} />
                </div>
                <div>
                  <Label>Payment Date</Label>
                  <Input className="mt-1.5" type="date" value={payForm.payment_date} onChange={e => setPayForm(f => ({ ...f, payment_date: e.target.value }))} />
                </div>
              </div>
              <div>
                <Label>Payment Method</Label>
                <Select value={payForm.payment_method} onValueChange={v => setPayForm(f => ({ ...f, payment_method: v }))}>
                  <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                    <SelectItem value="online">Online</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Reference Number</Label>
                <Input className="mt-1.5" placeholder="e.g. TXN-12345" value={payForm.reference_number} onChange={e => setPayForm(f => ({ ...f, reference_number: e.target.value }))} />
              </div>
              <div>
                <Label>Notes</Label>
                <Textarea className="mt-1.5" rows={2} value={payForm.notes} onChange={e => setPayForm(f => ({ ...f, notes: e.target.value }))} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialog(null)}>Cancel</Button>
            <Button onClick={() => recordPaymentMutation.mutate({ record: payDialog, payData: payForm })} disabled={recordPaymentMutation.isPending}>
              {recordPaymentMutation.isPending ? "Saving..." : "Record Payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}