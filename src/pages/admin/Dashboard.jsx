import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Users, GraduationCap, BookOpen, ClipboardCheck } from "@/lib/icons";
import StatsCard from "@/components/shared/StatsCard";
import { format, subDays } from "date-fns";
import { useMemo } from "react";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import AppLoader from "@/components/shared/AppLoader";
import StaffPresenceCard from "@/components/dashboard/StaffPresenceCard";
import AttendanceRateCard from "@/components/dashboard/AttendanceRateCard";
import FeeCollectionCard from "@/components/dashboard/FeeCollectionCard";
import TeacherComplianceCard from "@/components/dashboard/TeacherComplianceCard";
import TeacherActivityCard from "@/components/dashboard/TeacherActivityCard";
import TeacherPunctualityCard from "@/components/dashboard/TeacherPunctualityCard";
import PendingActionsCard from "@/components/dashboard/PendingActionsCard";
import SubscriptionBanner from "@/components/subscription/SubscriptionBanner";
import PullToRefresh from "@/components/shared/PullToRefresh";
import { AdminHero, AttendanceClassesSection } from "@/components/dashboard/AdminHero";

export default function AdminDashboard() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription } = useSubscription(school?.id);
  const qc = useQueryClient();

  // Stable date strings so query keys don't change every render
  const today = format(new Date(), "yyyy-MM-dd");
  const thirtyDaysAgo = format(subDays(new Date(), 29), "yyyy-MM-dd");
  const sevenDaysAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString();
  }, []);

  // Students — only counts are needed on the dashboard, so use count() instead of
  // loading every student record (student records are the largest per-row).
  const { data: studentCount = 0 } = useQuery({
    queryKey: ["students-count", school?.id],
    queryFn: () => base44.entities.Student.count({ school_id: school.id }),
    enabled: !!school,
  });
  const { data: activeStudentCount = 0 } = useQuery({
    queryKey: ["students-active-count", school?.id],
    queryFn: () => base44.entities.Student.count({ school_id: school.id, status: { $nin: ["inactive", "transferred", "graduated"] } }),
    enabled: !!school,
  });
  const { data: recentStudentCount = 0 } = useQuery({
    queryKey: ["students-recent-count", school?.id, sevenDaysAgo],
    queryFn: () => base44.entities.Student.count({ school_id: school.id, created_date: { $gte: sevenDaysAgo } }),
    enabled: !!school,
  });

  // Teachers — needed as an array by several cards; bound with limit + field selection
  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () => base44.entities.Teacher.filter({ school_id: school.id }, { limit: 500, fields: ["full_name", "email", "subject", "phone", "status", "created_date", "level", "reference_photo_url", "pending_photo_url", "photo_status"] }).then(r => r.items),
    enabled: !!school,
  });
  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => base44.entities.Class.filter({ school_id: school.id }, { limit: 200, fields: ["name", "teacher_id", "teacher_ids", "capacity", "level"] }).then(r => r.items),
    enabled: !!school,
  });

  const { data: attendance = [] } = useQuery({
    queryKey: ["attendance-30d", school?.id],
    queryFn: () => base44.entities.Attendance.filter({ school_id: school.id, date: { $gte: thirtyDaysAgo } }, { limit: 5000, fields: ["date", "status", "student_id", "class_id"] }).then(r => r.items),
    enabled: !!school,
  });

  const { data: gradeEntries = [] } = useQuery({
    queryKey: ["grade-entries-dashboard", school?.id],
    queryFn: () => base44.entities.GradeEntry.filter({ school_id: school.id }, { limit: 1000, fields: ["student_id", "subject", "total", "grade", "term", "class_id"] }).then(r => r.items),
    enabled: !!school,
  });

  const { data: feeRecords = [] } = useQuery({
    queryKey: ["fee-records-dashboard", school?.id],
    queryFn: () => base44.entities.FeeRecord.filter({ school_id: school.id }, { limit: 1000, fields: ["amount_due", "amount_paid", "status", "flagged", "term", "student_id", "fee_name", "due_date"] }).then(r => r.items),
    enabled: !!school,
  });

  const { data: teacherAttendance = [] } = useQuery({
    queryKey: ["teacher-attendance-today", school?.id],
    queryFn: () => base44.entities.TeacherAttendance.filter({ school_id: school.id, date: today }, { limit: 500, fields: ["date", "teacher_id", "status", "clock_in_time"] }).then(r => r.items),
    enabled: !!school,
  });

  // Teacher punctuality — aggregate total and late clock-ins per teacher over 30 days
  const { data: teacherPunctualityTotal = { rows: [] } } = useQuery({
    queryKey: ["teacher-punctuality-total", school?.id, thirtyDaysAgo],
    queryFn: () => base44.entities.TeacherAttendance.aggregate({
      query: { school_id: school.id, date: { $gte: thirtyDaysAgo } },
      groupBy: "teacher_id",
    }),
    enabled: !!school,
  });
  const { data: teacherPunctualityLate = { rows: [] } } = useQuery({
    queryKey: ["teacher-punctuality-late", school?.id, thirtyDaysAgo],
    queryFn: () => base44.entities.TeacherAttendance.aggregate({
      query: { school_id: school.id, date: { $gte: thirtyDaysAgo }, status: "late" },
      groupBy: "teacher_id",
    }),
    enabled: !!school,
  });

  const todayAttendance = attendance.filter((a) => a.date === today);
  const presentToday = todayAttendance.filter((a) => ["present", "late"].includes(a.status)).length;
  const absentToday = todayAttendance.filter((a) => a.status === "absent").length;
  const todayRate = todayAttendance.length > 0 ? Math.round((presentToday / todayAttendance.length) * 100) : null;

  const activeTeachersList = teachers.filter((t) => t.status !== "inactive");
  const activeTeachers = activeTeachersList.length;

  // Staff clock-in status for actionable sublabel
  const clockedInToday = teacherAttendance.filter((a) => a.date === today).length;
  const notClockedIn = activeTeachers - clockedInToday;
  const recentTeachers = teachers.filter((t) => t.created_date && t.created_date >= sevenDaysAgo).length;

  // Attendance target context
  const attendanceTarget = 90;
  const attendanceGap = todayRate !== null ? attendanceTarget - todayRate : null;

  const handleRefresh = () => qc.invalidateQueries({ queryKey: ["students-count", school?.id, "students-active-count", school?.id, "students-recent-count", school?.id, "teachers", school?.id, "attendance-30d", school?.id, "fee-records-dashboard", school?.id, "teacher-attendance-today", school?.id] });

  if (schoolLoading) return <AppLoader />;

  return (
    <PullToRefresh onRefresh={handleRefresh}>
    <div>
      <SubscriptionBanner subscription={subscription} />

      <AdminHero
        schoolName={school?.name}
        staffIn={clockedInToday}
        staffTotal={activeTeachers}
        studentsPresent={presentToday}
        studentsMarked={todayAttendance.length}
      />

      {/* Staff Presence — operational hero */}
      <div className="mb-6">
        <StaffPresenceCard teachers={teachers} teacherAttendance={teacherAttendance} />
      </div>

      {/* Headline KPI cards — actionable sublabels */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatsCard
          title="Active Students"
          value={activeStudentCount}
          icon={GraduationCap}
          sublabel={absentToday > 0 ? `${absentToday} absent today` : recentStudentCount > 0 ? `+${recentStudentCount} this week` : `${studentCount} total enrolled`}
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

      <AttendanceClassesSection
        attendance={attendance}
        classCount={classes.length}
        classesWithTeacher={classes.filter((c) => c.teacher_id).length}
        studentsPresent={presentToday}
        studentsMarked={todayAttendance.length}
      />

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

      {/* Punctuality rankings */}
      <div className="mb-6">
        <TeacherPunctualityCard
          teachers={teachers}
          totalStats={teacherPunctualityTotal}
          lateStats={teacherPunctualityLate}
        />
      </div>
    </div>
    </PullToRefresh>
  );
}