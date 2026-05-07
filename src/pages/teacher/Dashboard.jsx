import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { GraduationCap, ClipboardCheck, BookOpen, TrendingUp } from "lucide-react";
import StatsCard from "@/components/shared/StatsCard";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { useState, useEffect } from "react";
import AttendanceOverview from "@/components/teacher/AttendanceOverview";

export default function TeacherDashboard() {
  const [teacherData, setTeacherData] = useState(null);

  useEffect(() => {
    const loadTeacher = async () => {
      const user = await base44.auth.me();
      if (user?.teacher_id) {
        const teachers = await base44.entities.Teacher.filter({ id: user.teacher_id });
        if (teachers.length) setTeacherData(teachers[0]);
      }
    };
    loadTeacher();
  }, []);

  const { data: classes = [] } = useQuery({ queryKey: ["classes"], queryFn: () => base44.entities.Class.list() });
  const { data: students = [] } = useQuery({ queryKey: ["students"], queryFn: () => base44.entities.Student.list() });
  const { data: todayAttendance = [] } = useQuery({
    queryKey: ["attendance-today-teacher"],
    queryFn: () => base44.entities.Attendance.filter({ date: format(new Date(), "yyyy-MM-dd") }),
  });

  const myClasses = classes.filter((c) => c.teacher_id === teacherData?.id);
  const myClassIds = myClasses.map((c) => c.id);
  const myStudents = students.filter((s) => myClassIds.includes(s.class_id));
  const myAttendance = todayAttendance.filter((a) => myClassIds.includes(a.class_id));
  const presentCount = myAttendance.filter((a) => a.status === "present").length;
  const attendanceRate = myAttendance.length > 0 ? Math.round((presentCount / myAttendance.length) * 100) : 0;

  return (
    <div>
      <PageHeader title="Teacher Dashboard" description={teacherData ? `Welcome, ${teacherData.full_name}` : "Welcome"} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <StatsCard title="My Classes" value={myClasses.length} icon={BookOpen} iconBg="bg-primary/10" iconColor="text-primary" />
        <StatsCard title="My Students" value={myStudents.length} icon={GraduationCap} iconBg="bg-emerald-50" iconColor="text-emerald-600" />
        <StatsCard title="Attendance Rate" value={`${attendanceRate}%`} icon={ClipboardCheck} iconBg="bg-amber-50" iconColor="text-amber-600" />
      </div>

      {teacherData && (
        <div className="mb-8">
          <h2 className="text-base font-semibold mb-4">My Attendance</h2>
          <AttendanceOverview teacherId={teacherData.id} schoolId={teacherData.school_id} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-0 shadow-sm p-6">
          <h3 className="font-semibold mb-4">My Classes</h3>
          {myClasses.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No classes assigned yet</p>
          ) : (
            <div className="space-y-3">
              {myClasses.map((cls) => (
                <div key={cls.id} className="flex items-center justify-between p-3 rounded-xl bg-muted/50">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                      <BookOpen className="h-4 w-4 text-primary" />
                    </div>
                    <span className="font-medium">{cls.name}</span>
                  </div>
                  <Badge variant="secondary">{students.filter((s) => s.class_id === cls.id).length} students</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="border-0 shadow-sm p-6">
          <h3 className="font-semibold mb-4">Recent Students</h3>
          <div className="space-y-3">
            {myStudents.slice(0, 6).map((s) => (
              <div key={s.id} className="flex items-center gap-3 py-2 border-b border-border last:border-0">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
                  {s.full_name?.charAt(0)}
                </div>
                <div>
                  <p className="text-sm font-medium">{s.full_name}</p>
                  <p className="text-xs text-muted-foreground">{classes.find((c) => c.id === s.class_id)?.name || "—"}</p>
                </div>
              </div>
            ))}
            {myStudents.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No students in your classes</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}