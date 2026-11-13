import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { AlertTriangle, UserCheck, BookOpen, CreditCard, ClipboardList, ChevronRight } from "@/lib/icons";

export default function PendingActionsCard({ teachers = [], classes = [], attendance = [], feeRecords = [] }) {
  const today = new Date().toISOString().slice(0, 10);

  const pendingPhotos = teachers.filter((t) => t.photo_status === "pending_approval" || !!t.pending_photo_url).length;
  const unassignedClasses = classes.filter((c) => !c.teacher_id).length;
  const overdueFees = feeRecords.filter((r) => r.status === "overdue" || r.status === "flagged").length;

  const assignedClasses = classes.filter((c) => c.teacher_id);
  const submittedToday = new Set(
    attendance.filter((a) => a.date === today).map((a) => a.class_id)
  );
  const pendingAttendance = assignedClasses.filter((c) => !submittedToday.has(c.id)).length;

  const items = [
    { key: "photos", label: "Photo approvals", value: pendingPhotos, to: "/admin/teachers", icon: UserCheck, tone: "warning" },
    { key: "unassigned", label: "Classes without a teacher", value: unassignedClasses, to: "/admin/classes", icon: BookOpen, tone: "destructive" },
    { key: "attendance", label: "Attendance pending today", value: pendingAttendance, to: "/admin/attendance", icon: ClipboardList, tone: "warning" },
    { key: "fees", label: "Overdue / flagged fees", value: overdueFees, to: "/admin/fee-records", icon: CreditCard, tone: "destructive" },
  ].filter((i) => i.value > 0);

  const total = items.reduce((s, i) => s + i.value, 0);

  return (
    <Card className="border shadow-sm">
      <div className="flex items-center gap-2 px-5 py-4 border-b border-border">
        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
        <h3 className="font-semibold text-sm">Pending Actions</h3>
        {total > 0 && (
          <span className="ml-auto text-xs font-semibold font-mono text-muted-foreground">{total} total</span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-6 text-center">
          <p className="text-sm text-muted-foreground">Nothing pending — all caught up.</p>
        </div>
      ) : (
        <div className="divide-y divide-border">
          {items.map(({ key, label, value, to, icon: Icon, tone }) => (
            <Link
              key={key}
              to={to}
              className="flex items-center gap-3 px-5 py-3.5 hover:bg-muted/40 transition-colors group"
            >
              <Icon className={`h-4 w-4 shrink-0 ${tone === "destructive" ? "text-destructive" : "text-warning"}`} />
              <span className="text-sm font-medium flex-1">{label}</span>
              <span className="text-sm font-bold font-mono">{value}</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}