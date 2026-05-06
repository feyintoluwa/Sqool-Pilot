import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import { GraduationCap, ClipboardCheck, Award, BookOpen } from "lucide-react";
import StatsCard from "@/components/shared/StatsCard";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import EmptyState from "@/components/shared/EmptyState";

export default function ParentDashboard() {
  const { linkedStudents, schoolId, loading } = useParentContext();
  const studentIds = linkedStudents.map((s) => s.id);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", schoolId],
    queryFn: () => base44.entities.Class.filter({ school_id: schoolId }),
    enabled: !!schoolId,
  });

  const { data: grades = [] } = useQuery({
    queryKey: ["grades-parent", studentIds],
    queryFn: () => base44.entities.Grade.filter({ school_id: schoolId }),
    enabled: !!schoolId && studentIds.length > 0,
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["attendance-parent", studentIds],
    queryFn: () => base44.entities.Attendance.filter({ school_id: schoolId }),
    enabled: !!schoolId && studentIds.length > 0,
  });

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
    </div>
  );

  if (linkedStudents.length === 0) {
    return (
      <div>
        <PageHeader title="Parent Dashboard" />
        <EmptyState icon={GraduationCap} title="No children linked" description="Ask the school admin to link your account to your child's profile." />
      </div>
    );
  }

  const childGrades = grades.filter((g) => studentIds.includes(g.student_id));
  const childAttendance = attendance.filter((a) => studentIds.includes(a.student_id));
  const presentCount = childAttendance.filter((a) => a.status === "present").length;
  const attendanceRate = childAttendance.length > 0 ? Math.round((presentCount / childAttendance.length) * 100) : 0;
  const avgScore = childGrades.length > 0 ? Math.round(childGrades.reduce((sum, g) => sum + (g.score || 0), 0) / childGrades.length) : 0;

  return (
    <div>
      <PageHeader title="Parent Dashboard" description="Track your child's progress" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatsCard title="Children" value={linkedStudents.length} icon={GraduationCap} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatsCard title="Attendance Rate" value={`${attendanceRate}%`} icon={ClipboardCheck} iconBg="bg-emerald-50" iconColor="text-emerald-600" />
        <StatsCard title="Average Grade" value={`${avgScore}%`} icon={Award} iconBg="bg-amber-50" iconColor="text-amber-600" />
        <StatsCard title="Total Grades" value={childGrades.length} icon={BookOpen} iconBg="bg-violet-50" iconColor="text-violet-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {linkedStudents.map((child) => {
          const cls = classes.find((c) => c.id === child.class_id);
          const cGrades = grades.filter((g) => g.student_id === child.id).slice(0, 5);
          return (
            <Card key={child.id} className="border-0 shadow-sm p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-lg font-bold text-primary">
                  {child.full_name?.charAt(0)}
                </div>
                <div>
                  <h3 className="font-semibold">{child.full_name}</h3>
                  <p className="text-sm text-muted-foreground">{cls?.name || "No class assigned"}</p>
                </div>
              </div>
              <h4 className="text-sm font-semibold text-muted-foreground mb-2">Recent Grades</h4>
              {cGrades.length === 0 ? (
                <p className="text-sm text-muted-foreground">No grades yet</p>
              ) : (
                <div className="space-y-2">
                  {cGrades.map((g) => (
                    <div key={g.id} className="flex items-center justify-between py-1.5">
                      <span className="text-sm">{g.subject}</span>
                      <Badge className={g.score >= 80 ? "bg-emerald-50 text-emerald-600" : g.score >= 60 ? "bg-amber-50 text-amber-600" : "bg-red-50 text-red-600"}>
                        {g.score}%
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}