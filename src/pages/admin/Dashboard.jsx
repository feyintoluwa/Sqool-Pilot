import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Users, GraduationCap, BookOpen, ClipboardCheck } from "lucide-react";
import StatsCard from "@/components/shared/StatsCard";
import { format, subDays } from "date-fns";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import AppLoader from "@/components/shared/AppLoader";
import StaffPresenceCard from "@/components/dashboard/StaffPresenceCard";
import AttendanceRateCard from "@/components/dashboard/AttendanceRateCard";
import FeeCollectionCard from "@/components/dashboard/FeeCollectionCard";
import TeacherComplianceCard from "@/components/dashboard/TeacherComplianceCard";
import TeacherActivityCard from "@/components/dashboard/TeacherActivityCard";
import PendingActionsCard from "@/components/dashboard/PendingActionsCard";
import SubscriptionBanner from "@/components/subscription/SubscriptionBanner";
import AdminNotificationBell from "@/components/dashboard/AdminNotificationBell";
import PullToRefresh from "@/components/shared/PullToRefresh";

export default function AdminDashboard() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription } = useSubscription(school?.id);
  const qc = useQueryClient();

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
    queryKey: ["attendance-30d", school?.id],
    queryFn: () => base44.entities.Attendance.filter({ school_id: school.id, date: { $gte: format(subDays(new Date(), 29), "yyyy-MM-dd") } }),
    enabled: !!school,
  });

  const { data: gradeEntries = [] } = useQuery({
    queryKey: ["grade-entries-dashboard", school?.id],
    queryFn: () => base44.entities.GradeEntry.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: feeRecords = [] } = useQuery({
    queryKey: ["fee-records-dashboard", school?.id],
    queryFn: () => base44.entities.FeeRecord.filter({ school_id: school.id }),
    enabled: !!school,
  });

  const { data: teacherAttendance = [] } = useQuery({
    queryKey: ["teacher-attendance-today", school?.id],
    queryFn: () => base44.entities.TeacherAttendance.filter({ school_id: school.id, date: format(new Date(), "yyyy-MM-dd") }),
    enabled: !!school,
  });

  const today = format(new Date(), "yyyy-MM-dd");
  const todayAttendance = attendance.filter((a) => a.date === today);
  const presentToday = todayAttendance.filter((a) => ["present", "late"].includes(a.status)).length;
  const absentToday = todayAttendance.filter((a) => a.status === "absent").length;
  const todayRate = todayAttendance.length > 0 ? Math.round((presentToday / todayAttendance.length) * 100) : null;

  const activeStudents = students.filter((s) => s.status !== "inactive" && s.status !== "transferred" && s.status !== "graduated").length;
  const activeTeachersList = teachers.filter((t) => t.status !== "inactive");
  const activeTeachers = activeTeachersList.length;

  // Staff clock-in status for actionable sublabel
  const clockedInToday = teacherAttendance.filter((a) => a.date === today).length;
  const notClockedIn = activeTeachers - clockedInToday;

  // Recent registrations (last 7 days)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const recentStudents = students.filter((s) => s.created_date && s.created_date >= sevenDaysAgo).length;
  const recentTeachers = teachers.filter((t) => t.created_date && t.created_date >= sevenDaysAgo).length;

  // Attendance target context
  const attendanceTarget = 90;
  const attendanceGap = todayRate !== null ? attendanceTarget - todayRate : null;

  const handleRefresh = () => qc.invalidateQueries({ queryKey: ["students", school?.id, "teachers", school?.id, "attendance-30d", school?.id, "fee-records-dashboard", school?.id, "teacher-attendance-today", school?.id] });

  if (schoolLoading) return <AppLoader />;

  return (
    <PullToRefresh onRefresh={handleRefresh}>
    <div>
      <div className="flex items-start justify-between gap-4 mb-6 sm:mb-8">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground mt-0.5 text-sm sm:text-base">{`School dashboard · ${format(new Date(), "EEEE, MMMM d yyyy")}`}</p>
        </div>
        <div className="shrink-0 mt-1">
          <AdminNotificationBell
            students={students}
            attendance={attendance}
            feeRecords={feeRecords}
            gradeEntries={gradeEntries}
            classes={classes}
          />
        </div>
      </div>
      <SubscriptionBanner subscription={subscription} />

      {/* Staff Presence — operational hero */}
      <div className="mb-6">
        <StaffPresenceCard teachers={teachers} teacherAttendance={teacherAttendance} />
      </div>

      {/* Headline KPI cards — actionable sublabels */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatsCard
          title="Active Students"
          value={activeStudents}
          icon={GraduationCap}
          sublabel={absentToday > 0 ? `${absentToday} absent today` : recentStudents > 0 ? `+${recentStudents} this week` : `${students.length} total enrolled`}
        />
        <StatsCard
          title="Active Teachers"
          value={activeTeachers}
          icon={Users}
          sublabel={notClockedIn > 0 ? `${notClockedIn} not clocked in` : recentTeachers > 0 ? `+${recentTeachers} this week` : `${teachers.length} total`}
        />
        <StatsCard
          title="Total Classes"
          value={classes.length}
          icon={BookOpen}
          sublabel={`${classes.filter((c) => c.teacher_id).length} with a teacher`}
        />
        <StatsCard
          title="Attendance Today"
          value={todayRate !== null ? `${todayRate}%` : "—"}
          icon={ClipboardCheck}
          sublabel={attendanceGap !== null ? (attendanceGap > 0 ? `${attendanceGap}% below target` : "On target") : "No attendance marked today"}
        />
      </div>

      {/* Pending actions */}
      <div className="mb-6">
        <PendingActionsCard
          teachers={teachers}
          classes={classes}
          attendance={attendance}
          feeRecords={feeRecords}
        />
      </div>

      {/* Financial + Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <FeeCollectionCard feeRecords={feeRecords} />
        <AttendanceRateCard attendance={attendance} />
      </div>

      {/* Compliance + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <TeacherComplianceCard classes={classes} attendance={attendance} teachers={teachers} />
        <TeacherActivityCard teachers={teachers} attendance={attendance} gradeEntries={gradeEntries} />
      </div>
    </div>
    </PullToRefresh>
  );
}