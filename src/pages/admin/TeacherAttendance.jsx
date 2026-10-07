import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { format } from "date-fns";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "react-router-dom";
import { Settings2, MapPin, Clock } from "@/lib/icons";
import { usePendingPhotoApprovals } from "@/hooks/usePendingPhotoApprovals";
import PendingPhotoApprovals from "@/components/admin/PendingPhotoApprovals";
import { usePendingClockInApprovals } from "@/hooks/usePendingClockInApprovals";
import PendingClockInApprovals from "@/components/admin/PendingClockInApprovals";

const statusStyle = {
  on_time: "bg-emerald-50 text-emerald-700 border-emerald-200",
  late: "bg-amber-50 text-amber-700 border-amber-200",
};

export default function AdminTeacherAttendance() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));

  const { data: records = [], isLoading } = useQuery({
    queryKey: ["teacher-attendance", school?.id, date],
    queryFn: () => base44.entities.TeacherAttendance.filter({ school_id: school.id, date }),
    enabled: !!school,
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () => school ? base44.entities.Teacher.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: configs = [] } = useQuery({
    queryKey: ["attendance-config", school?.id],
    queryFn: () => school ? base44.entities.AttendanceConfig.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const config = configs[0];
  const { pendingTeachers } = usePendingPhotoApprovals(!!school);
  const { pendingApprovals } = usePendingClockInApprovals(!!school);

  if (schoolLoading) return <div className="flex items-center justify-center h-64"><div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  const presentIds = new Set(records.map((r) => r.teacher_id));
  const absentTeachers = teachers.filter((t) => !presentIds.has(t.id));

  return (
    <div>
      <PageHeader
        title="Teacher Attendance"
        description="Daily geo-fenced clock-in records"
        actions={
          <Button asChild variant="outline" className="rounded-xl">
            <Link to="/admin/teacher-attendance-config"><Settings2 className="h-4 w-4 mr-2" />Set up</Link>
          </Button>
        }
      />

      {/* Pending clock-in approvals */}
      <PendingClockInApprovals approvals={pendingApprovals} />

      {/* Pending photo approvals */}
      <PendingPhotoApprovals teachers={pendingTeachers} />

      {/* Config summary */}
      {config ? (
        <Card className="border shadow-sm p-4 mb-6 flex flex-wrap gap-4 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <MapPin className="h-4 w-4 text-primary" />
            <span>Geo-fence: <strong className="text-foreground">{config.radius_meters ?? 200}m</strong> radius @ {config.latitude?.toFixed(5)}, {config.longitude?.toFixed(5)}</span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="h-4 w-4 text-primary" />
            <span>Window: <strong className="text-foreground">{config.clock_in_start} – {config.clock_in_end}</strong>{config.late_after ? ` · Late after ${config.late_after}` : ""}</span>
          </div>
        </Card>
      ) : (
        <Card className="border shadow-sm p-4 mb-6 text-sm text-amber-700 bg-amber-50 border border-amber-200">
          Attendance not set up.{" "}
          <Link to="/admin/teacher-attendance-config" className="underline font-semibold">Set it up now →</Link>
        </Card>
      )}

      {/* Date picker + summary */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6 items-start sm:items-center">
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44 h-10 rounded-xl" />
        <div className="flex gap-3">
          <span className="text-sm px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
            {records.filter((r) => r.status === "on_time").length} On Time
          </span>
          <span className="text-sm px-3 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 font-medium">
            {records.filter((r) => r.status === "late").length} Late
          </span>
          <span className="text-sm px-3 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 font-medium">
            {absentTeachers.length} Absent
          </span>
        </div>
      </div>

      {/* Records table */}
      <div className="border border-border overflow-hidden mb-6">
        <div className="p-4 border-b border-border">
          <h3 className="font-semibold">Clocked In ({records.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <Table className="min-w-[600px]" containerClassName="max-h-[65vh]">
            <TableHeader>
              <TableRow className="bg-muted sticky top-0 z-10">
                <TableHead>Teacher</TableHead>
                <TableHead>Clock In</TableHead>
                <TableHead>Clock Out</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>GPS</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array(4).fill(0).map((_, i) => (
                  <TableRow key={i}>{Array(5).fill(0).map((_, j) => <TableCell key={j}><Skeleton className="h-4 w-24" /></TableCell>)}</TableRow>
                ))
              ) : records.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-10 text-muted-foreground">No clock-ins for this date</TableCell></TableRow>
              ) : (
                records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.teacher_name}</TableCell>
                    <TableCell>{r.clock_in_time || "—"}</TableCell>
                    <TableCell>{r.clock_out_time || <span className="text-muted-foreground text-xs">Not yet</span>}</TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <Badge className={`text-xs ${statusStyle[r.status]}`}>
                          {r.status === "on_time" ? "On Time" : "Late"}
                        </Badge>
                        {r.verification_method === "admin_approved" && (
                          <span className="text-[10px] text-primary font-medium">Admin approved</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {r.clock_in_lat ? `${r.clock_in_lat.toFixed(4)}, ${r.clock_in_lng.toFixed(4)}` : "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Absent teachers */}
      {absentTeachers.length > 0 && (
        <div className="border border-border overflow-hidden">
          <div className="p-4 border-b border-border">
            <h3 className="font-semibold text-red-600">Absent / Not Clocked In ({absentTeachers.length})</h3>
          </div>
          <div className="divide-y divide-border">
            {absentTeachers.map((t) => (
              <div key={t.id} className="px-5 py-3 flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-red-100 flex items-center justify-center text-sm font-semibold text-red-600">
                  {t.full_name?.charAt(0)}
                </div>
                <div>
                  <p className="text-sm font-medium">{t.full_name}</p>
                  <p className="text-xs text-muted-foreground">{t.subject || t.email}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}