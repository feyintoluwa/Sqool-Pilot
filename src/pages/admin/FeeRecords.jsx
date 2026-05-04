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
import { format, addDays } from "date-fns";

const STATUS_COLORS = {
  paid: "bg-emerald-100 text-emerald-700",
  partial: "bg-yellow-100 text-yellow-700",
  unpaid: "bg-gray-100 text-gray-600",
  overdue: "bg-orange-100 text-orange-700",
  flagged: "bg-red-100 text-red-700",
};

export default function FeeRecords() {
  const { schoolId } = useSchoolContext();
  const qc = useQueryClient();
  const [termFilter, setTermFilter] = useState("term_1");
  const [payDialog, setPayDialog] = useState(null);
  const [payForm, setPayForm] = useState({ amount: "", payment_date: format(new Date(), "yyyy-MM-dd"), payment_method: "cash", reference_number: "", notes: "" });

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

  const { data: categories = [] } = useQuery({
    queryKey: ["fee_categories", schoolId],
    queryFn: () => base44.entities.FeeCategory.filter({ school_id: schoolId }),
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

  const generateMutation = useMutation({
    mutationFn: async () => {
      const activeStudents = students.filter(s => s.status === "active");
      const termCategories = categories.filter(c => c.term === termFilter || c.term === "all_terms");
      const today = new Date();
      const records = [];

      for (const student of activeStudents) {
        for (const cat of termCategories) {
          const existing = await base44.entities.FeeRecord.filter({
            student_id: student.id,
            fee_category_id: cat.id,
            term: termFilter,
          });
          if (existing.length > 0) continue;

          let amount = cat.flat_amount || 0;
          if (cat.amount_type === "per_class" && cat.class_amounts) {
            const ca = cat.class_amounts.find(x => x.class_id === student.class_id);
            amount = ca?.amount || 0;
          }

          records.push({
            student_id: student.id,
            class_id: student.class_id || "",
            school_id: schoolId,
            academic_year_id: currentYear?.id || "",
            term: termFilter,
            fee_category_id: cat.id,
            fee_category_name: cat.name,
            amount_due: amount,
            amount_paid: 0,
            status: "unpaid",
            due_date: format(addDays(today, cat.grace_period_days || 14), "yyyy-MM-dd"),
            parent_email: student.parent_email || "",
            parent_name: student.parent_name || "",
          });
        }
      }

      if (records.length === 0) return { count: 0 };

      // Send notification emails to parents
      for (const rec of records) {
        const student = studentMap[rec.student_id];
        if (student?.parent_email) {
          await base44.integrations.Core.SendEmail({
            to: student.parent_email,
            subject: `Fee Notice: ${rec.fee_category_name} - ${rec.term.replace("_", " ")}`,
            body: `Dear ${student.parent_name || "Parent"},\n\nA fee of ₦${rec.amount_due.toLocaleString()} has been generated for ${student.full_name} for ${rec.fee_category_name} (${rec.term.replace("_", " ")}).\n\nDue date: ${rec.due_date}\n\nPlease log in to your parent portal to view the full statement.\n\nThank you.`,
          });
        }
      }

      await base44.entities.FeeRecord.bulkCreate(records);
      return { count: records.length };
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      toast.success(data.count > 0 ? `Generated ${data.count} fee records` : "All fee records already exist for this term");
    },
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

      await base44.entities.FeeRecord.update(record.id, {
        amount_paid: newPaid,
        status: newStatus,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      setPayDialog(null);
      toast.success("Payment recorded successfully");
    },
  });

  const sendRemindersMutation = useMutation({
    mutationFn: async () => {
      const today = new Date();
      let sent = 0;
      for (const rec of records) {
        if (rec.status === "paid") continue;
        const student = studentMap[rec.student_id];
        if (!student?.parent_email) continue;
        const due = new Date(rec.due_date);
        const daysPast = Math.floor((today - due) / 86400000);
        const cat = categories.find(c => c.id === rec.fee_category_id);
        const overdueDays = cat?.overdue_days || 30;

        if (daysPast >= overdueDays && !rec.overdue_notice_sent) {
          await base44.integrations.Core.SendEmail({
            to: student.parent_email,
            subject: `OVERDUE: ${rec.fee_category_name} for ${student.full_name}`,
            body: `Dear ${student.parent_name || "Parent"},\n\nThis is an escalation notice. The fee of ₦${(rec.amount_due - rec.amount_paid).toLocaleString()} for ${student.full_name} (${rec.fee_category_name}) is now ${daysPast} days overdue.\n\nThe admin has been notified. Please make payment immediately.\n\nBalance: ₦${(rec.amount_due - rec.amount_paid).toLocaleString()}`,
          });
          await base44.entities.FeeRecord.update(rec.id, { overdue_notice_sent: true, flagged: true, status: "flagged" });
          sent++;
        } else if (daysPast >= 0 && !rec.reminder_sent) {
          await base44.integrations.Core.SendEmail({
            to: student.parent_email,
            subject: `Payment Reminder: ${rec.fee_category_name} for ${student.full_name}`,
            body: `Dear ${student.parent_name || "Parent"},\n\nThis is a reminder that a fee of ₦${(rec.amount_due - rec.amount_paid).toLocaleString()} for ${student.full_name} (${rec.fee_category_name}) is due.\n\nPlease log in to your parent portal to make payment.\n\nBalance: ₦${(rec.amount_due - rec.amount_paid).toLocaleString()}`,
          });
          await base44.entities.FeeRecord.update(rec.id, { reminder_sent: true });
          sent++;
        }
      }
      return sent;
    },
    onSuccess: (sent) => {
      qc.invalidateQueries({ queryKey: ["fee_records"] });
      toast.success(`Sent ${sent} reminder/escalation email(s)`);
    },
  });

  const openPayDialog = (record) => {
    setPayDialog(record);
    setPayForm({ amount: (record.amount_due - record.amount_paid).toString(), payment_date: format(new Date(), "yyyy-MM-dd"), payment_method: "cash", reference_number: "", notes: "" });
  };

  const flaggedCount = records.filter(r => r.flagged).length;
  const totalDue = records.reduce((s, r) => s + (r.amount_due || 0), 0);
  const totalPaid = records.reduce((s, r) => s + (r.amount_paid || 0), 0);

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
    { key: "fee_category_name", label: "Fee Category", render: (r) => <span className="text-sm">{r.fee_category_name}</span> },
    { key: "amount_due", label: "Amount Due", render: (r) => <span className="text-sm font-medium">₦{r.amount_due?.toLocaleString()}</span> },
    { key: "amount_paid", label: "Paid", render: (r) => <span className="text-sm text-emerald-600 font-medium">₦{r.amount_paid?.toLocaleString()}</span> },
    { key: "balance", label: "Balance", render: (r) => <span className="text-sm font-semibold text-orange-600">₦{(r.amount_due - r.amount_paid)?.toLocaleString()}</span> },
    {
      key: "status", label: "Status",
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[r.status]}`}>{r.status}</span>
          {r.flagged && <Flag className="h-3.5 w-3.5 text-red-500" />}
        </div>
      )
    },
    { key: "due_date", label: "Due Date", render: (r) => <span className="text-xs text-muted-foreground">{r.due_date}</span> },
    {
      key: "actions", label: "",
      render: (r) => r.status !== "paid" && (
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => openPayDialog(r)}>
          <CreditCard className="h-3 w-3 mr-1" /> Record Payment
        </Button>
      )
    },
  ];

  return (
    <div>
      <PageHeader
        title="Fee Records"
        description="View, generate, and manage student fee records"
        actions={
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={() => sendRemindersMutation.mutate()} disabled={sendRemindersMutation.isPending}>
              <Bell className="h-4 w-4 mr-1.5" />
              {sendRemindersMutation.isPending ? "Sending..." : "Send Reminders"}
            </Button>
            <Button onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}>
              <Zap className="h-4 w-4 mr-1.5" />
              {generateMutation.isPending ? "Generating..." : "Generate Fee Records"}
            </Button>
          </div>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Total Records", val: records.length },
          { label: "Total Due", val: `₦${totalDue.toLocaleString()}` },
          { label: "Total Collected", val: `₦${totalPaid.toLocaleString()}` },
          { label: "Flagged", val: flaggedCount, warn: flaggedCount > 0 },
        ].map(s => (
          <Card key={s.label} className={`border-0 shadow-sm ${s.warn ? "border border-red-200" : ""}`}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-xl font-bold mt-0.5 ${s.warn ? "text-red-500" : ""}`}>{s.val}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {flaggedCount > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm mb-4">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{flaggedCount} student(s) have been flagged for overdue fees. Please follow up with parents.</span>
        </div>
      )}

      <div className="flex items-center gap-3 mb-4">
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

      <DataTable columns={columns} data={records} isLoading={isLoading} emptyMessage="No fee records. Click 'Generate Fee Records' to create them." />

      {/* Payment Dialog */}
      <Dialog open={!!payDialog} onOpenChange={() => setPayDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
          </DialogHeader>
          {payDialog && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-xl bg-muted text-sm">
                <p className="font-medium">{studentMap[payDialog.student_id]?.full_name}</p>
                <p className="text-muted-foreground">{payDialog.fee_category_name} — Balance: ₦{(payDialog.amount_due - payDialog.amount_paid).toLocaleString()}</p>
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