import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { format } from "date-fns";
import { Calendar as CalendarIcon, CheckCircle, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";

export default function AdminAttendance() {
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));

  const { data: attendance = [], isLoading } = useQuery({
    queryKey: ["attendance", date],
    queryFn: () => base44.entities.Attendance.filter({ date }),
  });
  const { data: students = [] } = useQuery({ queryKey: ["students"], queryFn: () => base44.entities.Student.list() });
  const { data: classes = [] } = useQuery({ queryKey: ["classes"], queryFn: () => base44.entities.Class.list() });

  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";
  const getClassName = (id) => classes.find((c) => c.id === id)?.name || "—";

  const presentCount = attendance.filter((a) => a.status === "present").length;
  const absentCount = attendance.filter((a) => a.status === "absent").length;

  const columns = [
    { key: "student", label: "Student", render: (row) => <span className="font-medium">{getStudentName(row.student_id)}</span> },
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{getClassName(row.class_id)}</Badge> },
    {
      key: "status", label: "Status",
      render: (row) => (
        <Badge className={row.status === "present" ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"}>
          {row.status === "present" ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
          {row.status}
        </Badge>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Attendance" description="View attendance records"
        actions={<Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44 h-10 rounded-xl" />}
      />

      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-card rounded-xl p-4 shadow-sm text-center">
          <p className="text-sm text-muted-foreground">Total Records</p>
          <p className="text-2xl font-bold">{attendance.length}</p>
        </div>
        <div className="bg-card rounded-xl p-4 shadow-sm text-center">
          <p className="text-sm text-muted-foreground">Present</p>
          <p className="text-2xl font-bold text-emerald-600">{presentCount}</p>
        </div>
        <div className="bg-card rounded-xl p-4 shadow-sm text-center">
          <p className="text-sm text-muted-foreground">Absent</p>
          <p className="text-2xl font-bold text-red-500">{absentCount}</p>
        </div>
      </div>

      <DataTable columns={columns} data={attendance} isLoading={isLoading} emptyMessage="No attendance records for this date" />
    </div>
  );
}