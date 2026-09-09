import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import StatsCard from "@/components/shared/StatsCard";
import { ILLUSTRATED_ICONS } from "@/lib/illustratedIcons";
import { format, subDays } from "date-fns";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import AppLoader from "@/components/shared/AppLoader";
import EnrollmentByClass from "@/components/dashboard/EnrollmentByClass";
import AttendanceRateCard from "@/components/dashboard/AttendanceRateCard";
import FeeCollectionCard from "@/components/dashboard/FeeCollectionCard";
import TeacherComplianceCard from "@/components/dashboard/TeacherComplianceCard";
import TeacherActivityCard from "@/components/dashboard/TeacherActivityCard";
import AuditTrailLog from "@/components/dashboard/AuditTrailLog";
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

  const today = format(new Date(), "yyyy-MM-dd");
  const todayAttendance = attendance.filter((a) => a.date === today);
  const presentToday = todayAttendance.filter((a) => ["present", "late"].includes(a.status)).length;
  const todayRate = todayAttendance.length > 0 ? Math.round((presentToday / todayAttendance.length) * 100) : null;

  const activeStudents = students.filter((s) => s.status !== "inactive" && s.status !== "transferred" && s.status !== "graduated").length;
  const activeTeachers = teachers.filter((t) => t.status !== "inactive").length;

  // Recent registrations (last 7 days)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const recentStudents = students.filter((s) => s.created_date && s.created_date >= sevenDaysAgo).length;
  const recentTeachers = teachers.filter((t) => t.created_date && t.created_date >= sevenDaysAgo).length;

  // Attendance target context
  const attendanceTarget = 90;
  const attendanceSublabel = todayRate !== null
    ? `${presentToday}/${todayAttendance.length} present · target ${attendanceTarget}%`
    : "No attendance marked today";

  const handleRefresh = () => qc.invalidateQueries({ queryKey: ["students", school?.id, "teachers", school?.id, "attendance-30d", school?.id, "fee-records-dashboard", school?.id] });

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

      {/* Pending actions — top operational priority */}
      <div className="mb-6">
        <PendingActionsCard
          teachers={teachers}
          classes={classes}
          attendance={attendance}
          feeRecords={feeRecords}
        />
      </div>

      {/* Headline KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatsCard title="Active Students" value={activeStudents} illustration={ILLUSTRATED_ICONS.students} sublabel={recentStudents > 0 ? `+${recentStudents} this week` : `${students.length} total enrolled`} />
        <StatsCard title="Active Teachers" value={activeTeachers} illustration={ILLUSTRATED_ICONS.teachers} sublabel={recentTeachers > 0 ? `+${recentTeachers} this week` : `${teachers.length} total`} />
        <StatsCard title="Total Classes" value={classes.length} illustration={ILLUSTRATED_ICONS.classes} sublabel={`${classes.filter((c) => c.teacher_id).length} with a teacher`} />
        <StatsCard title="Attendance Today" value={todayRate !== null ? `${todayRate}%` : "—"} illustration={ILLUSTRATED_ICONS.attendance} sublabel={attendanceSublabel} />
      </div>

      {/* Financial + Attendance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <FeeCollectionCard feeRecords={feeRecords} />
        <AttendanceRateCard attendance={attendance} />
      </div>

      {/* Enrollment + Compliance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <EnrollmentByClass classes={classes} students={students} />
        <TeacherComplianceCard classes={classes} attendance={attendance} teachers={teachers} />
      </div>

      {/* Teacher Activity */}
      <TeacherActivityCard teachers={teachers} attendance={attendance} gradeEntries={gradeEntries} />

      {/* Audit Trail Log */}
      <div className="mt-6">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground mb-3">Audit Trail Log</p>
        <AuditTrailLog />
      </div>
    </div>
    </PullToRefresh>
  );
}