import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Users, GraduationCap, BookOpen, ClipboardCheck, TrendingUp, Clock } from "lucide-react";
import StatsCard from "@/components/shared/StatsCard";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { useSchoolContext } from "@/hooks/useSchoolContext";

export default function AdminDashboard() {
  const { school, loading: schoolLoading } = useSchoolContext();

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => base44.entities.Student.filter({ school_id: school.id }),
    enabled: !!school,
  });
  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () => base44.entities.Teacher.filter({ school_id: school.id }),
    enabled: !!school,
  });
  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => base44.entities.Class.filter({ school_id: school.id }),
    enabled: !!school,
  });
  const { data: attendance = [] } = useQuery({
    queryKey: ["attendance-today", school?.id],
    queryFn: () => base44.entities.Attendance.filter({ school_id: school.id, date: format(new Date(), "yyyy-MM-dd") }),
    enabled: !!school,
  });

  const presentCount = attendance.filter((a) => a.status === "present").length;
  const attendanceRate = attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : 0;

  if (schoolLoading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
    </div>
  );

  return (
    <div>
      <PageHeader title="Dashboard" description="Overview of your school" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatsCard title="Total Students" value={students.length} icon={GraduationCap} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatsCard title="Total Teachers" value={teachers.length} icon={Users} iconBg="bg-emerald-50" iconColor="text-emerald-600" />
        <StatsCard title="Total Classes" value={classes.length} icon={BookOpen} iconBg="bg-amber-50" iconColor="text-amber-600" />
        <StatsCard title="Attendance Today" value={`${attendanceRate}%`} icon={ClipboardCheck} iconBg="bg-violet-50" iconColor="text-violet-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Activity */}
        <Card className="lg:col-span-2 border-0 shadow-sm p-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            Recent Students
          </h3>
          <div className="space-y-3">
            {students.slice(0, 5).map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
                    {s.full_name?.charAt(0)}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{s.full_name}</p>
                    <p className="text-xs text-muted-foreground">{s.parent_name || "No parent info"}</p>
                  </div>
                </div>
                <Badge variant="secondary" className="text-xs">{s.status || "active"}</Badge>
              </div>
            ))}
            {students.length === 0 && (
              <p className="text-sm text-muted-foreground py-4 text-center">No students yet</p>
            )}
          </div>
        </Card>

        {/* Quick Stats */}
        <Card className="border-0 shadow-sm p-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
            Quick Info
          </h3>
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-muted/50">
              <p className="text-xs text-muted-foreground">Active Students</p>
              <p className="text-2xl font-bold mt-1">{students.filter((s) => s.status !== "inactive").length}</p>
            </div>
            <div className="p-4 rounded-xl bg-muted/50">
              <p className="text-xs text-muted-foreground">Active Teachers</p>
              <p className="text-2xl font-bold mt-1">{teachers.filter((t) => t.status !== "inactive").length}</p>
            </div>
            <div className="p-4 rounded-xl bg-muted/50">
              <p className="text-xs text-muted-foreground">Today's Records</p>
              <p className="text-2xl font-bold mt-1">{attendance.length}</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}