import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { GraduationCap, ClipboardCheck, BookOpen, TrendingUp } from "@/lib/icons";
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

  const schoolId = teacherData?.school_id;
  const { data: classes = [] } = useQuery({ queryKey: ["classes", schoolId], queryFn: () => schoolId ? base44.entities.Class.filter({ school_id: schoolId }) : [], enabled: !!schoolId });
  const myClassIdsForQuery = teacherData ? classes.filter((c) => c.teacher_id === teacherData.id || (c.teacher_ids || []).includes(teacherData.id)).map((c) => c.id) : [];
  const { data: students = [] } = useQuery({ queryKey: ["students", "teacher-classes", myClassIdsForQuery.join(",")], queryFn: () => myClassIdsForQuery.length > 0 ? base44.entities.Student.filter({ class_id: { $in: myClassIdsForQuery } }) : [], enabled: myClassIdsForQuery.length > 0 });
  const { data: todayAttendance = [] } = useQuery({
    queryKey: ["attendance-today-teacher", schoolId],
    queryFn: () => schoolId ? base44.entities.Attendance.filter({ school_id: schoolId, date: format(new Date(), "yyyy-MM-dd") }) : [],
    enabled: !!schoolId,
  });

  const myClasses = classes.filter((c) => c.teacher_id === teacherData?.id || (c.teacher_ids || []).includes(teacherData?.id));
  const myClassIds = myClasses.map((c) => c.id);
  const myStudents = students.filter((s) => myClassIds.includes(s.class_id));
  const myAttendance = todayAttendance.filter((a) => myClassIds.includes(a.class_id));
  const presentCount = myAttendance.filter((a) => a.status === "present").length;
  const attendanceRate = myAttendance.length > 0 ? Math.round((presentCount / myAttendance.length) * 100) : 0;

  return (
    <div>
      <PageHeader title="Dashboard" description={teacherData ? `Welcome, ${teacherData.full_name}` : "Welcome"} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <StatsCard title="My Classes" value={myClasses.length} icon={BookOpen} sublabel={`${myStudents.length} students`} />
        <StatsCard title="My Students" value={myStudents.length} icon={GraduationCap} sublabel={`${myClasses.length} classes`} />
        <StatsCard title="Attendance Rate" value={`${attendanceRate}%`} icon={ClipboardCheck} sublabel={`${presentCount}/${myAttendance.length} present today`} />
      </div>

      {teacherData && (
        <div className="mb-8">
          <h2 className="text-base font-semibold mb-4">My Attendance</h2>
          <AttendanceOverview teacherId={teacherData.id} schoolId={teacherData.school_id} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border shadow-sm p-6">
          <h3 className="font-semibold mb-4">My Classes</h3>
          {myClasses.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-sm text-muted-foreground mb-1">No classes assigned yet</p>
              <p className="text-xs text-muted-foreground">Contact your school admin to add you to a class.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {myClasses.map((cls) => (
                <div key={cls.id} className="flex items-center justify-between py-2.5 border-b border-border last:border-0">
                  <div className="flex items-center gap-3">
                    <BookOpen className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{cls.name}</span>
                  </div>
                  <Badge variant="secondary">{students.filter((s) => s.class_id === cls.id).length} students</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="border shadow-sm p-6">
          <h3 className="font-semibold mb-4">Recent Students</h3>
          <div className="space-y-3">
            {myStudents.slice(0, 6).map((s) => (
              <div key={s.id} className="flex items-center gap-3 py-2 border-b border-border last:border-0">
                <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-sm font-semibold text-primary">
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