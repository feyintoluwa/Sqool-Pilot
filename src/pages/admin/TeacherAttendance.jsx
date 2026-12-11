import { useState, useMemo, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import AdminAttendanceSetupWizard from "@/components/attendance-setup/AdminAttendanceSetupWizard";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { format, endOfMonth } from "date-fns";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "react-router-dom";
import { Settings2, MapPin, Clock } from "@/lib/icons";
import { usePendingPhotoApprovals } from "@/hooks/usePendingPhotoApprovals";
import PendingPhotoApprovals from "@/components/admin/PendingPhotoApprovals";
import { usePendingClockInApprovals } from "@/hooks/usePendingClockInApprovals";
import PendingClockInApprovals from "@/components/admin/PendingClockInApprovals";
import AttendanceArchiveToolbar from "@/components/admin/AttendanceArchiveToolbar";
import AttendanceArchiveStats from "@/components/admin/AttendanceArchiveStats";
import { useSchoolCalendar } from "@/hooks/useSchoolCalendar";

const statusStyle = {
  on_time: "bg-emerald-50 text-emerald-700 border-emerald-200",
  late: "bg-amber-50 text-amber-700 border-amber-200",
};

// Flatten all terms from all academic years into a pickable list
function getAllTerms(academicYears) {
  return (academicYears || []).flatMap((year) =>
    (year.terms || []).map((term, i) => ({
      key: `${year.id}-${i}`,
      label: `${term.name} — ${year.name}`,
      start_date: term.start_date,
      end_date: term.end_date,
      yearName: year.name,
      termName: term.name,
    }))
  );
}

export default function AdminTeacherAttendance() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { calendarData } = useSchoolCalendar();
  const qc = useQueryClient();
  const [mode, setMode] = useState("daily"); // "daily" | "month" | "term"
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [monthYear, setMonthYear] = useState(format(new Date(), "yyyy-MM"));
  const [termKey, setTermKey] = useState(null);

  // Academic years (for term selector)
  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () =>
      school
        ? base44.entities.AcademicYear.filter({ school_id: school.id }).then((r) => r.items || r)
        : [],
    enabled: !!school,
  });

  const allTerms = useMemo(() => getAllTerms(academicYears), [academicYears]);

  // Auto-select current term when entering term mode
  useEffect(() => {
    if (mode === "term" && !termKey && allTerms.length > 0) {
      const today = format(new Date(), "yyyy-MM-dd");
      const current = allTerms.find((t) => t.start_date <= today && t.end_date >= today);
      setTermKey(current?.key || allTerms[0].key);
    }
  }, [mode, termKey, allTerms]);

  // Compute date range for the selected period
  const dateRange = useMemo(() => {
    if (mode === "daily") return { start: date, end: date };
    if (mode === "month") {
      const d = new Date(monthYear + "-01T00:00:00");
      return {
        start: format(d, "yyyy-MM-dd"),
        end: format(endOfMonth(d), "yyyy-MM-dd"),
      };
    }
    if (mode === "term" && termKey) {
      const term = allTerms.find((t) => t.key === termKey);
      if (term) return { start: term.start_date, end: term.end_date };
    }
    return null;
  }, [mode, date, monthYear, termKey, allTerms]);

  // Fetch records for the selected period (server-side date filtering, ascending sort)
  const { data: records = [], isLoading } = useQuery({
    queryKey: ["teacher-attendance-archive", school?.id, dateRange?.start, dateRange?.end],
    queryFn: async () => {
      const res = await base44.entities.TeacherAttendance.filter(
        { school_id: school.id, date: { $gte: dateRange.start, $lte: dateRange.end } },
        { sort: "date", limit: 2000 }
      );
      return Array.isArray(res) ? res : res.items || [];
    },
    enabled: !!school && !!dateRange,
  });

  // Teachers (needed for daily absent list)
  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", school?.id],
    queryFn: () =>
      school
        ? base44.entities.Teacher.filter({ school_id: school.id }).then((r) => r.items || r)
        : [],
    enabled: !!school,
  });

  // Attendance config
  const { data: configs = [], isLoading: configLoading } = useQuery({
    queryKey: ["attendance-config", school?.id],
    queryFn: () =>
      school
        ? base44.entities.AttendanceConfig.filter({ school_id: school.id }).then((r) => r.items || r)
        : [],
    enabled: !!school,
  });

  const config = configs[0];
  const { pendingTeachers } = usePendingPhotoApprovals(!!school);
  const { pendingApprovals } = usePendingClockInApprovals(!!school);

  // Sort records chronologically (earliest first) for archive view
  const sortedRecords = useMemo(() => {
    return [...records].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.clock_in_time || "").localeCompare(b.clock_in_time || "");
    });
  }, [records]);

  // Period label for display
  const periodLabel = useMemo(() => {
    if (mode === "daily") return format(new Date(date + "T00:00:00"), "MMMM d, yyyy");
    if (mode === "month") return format(new Date(monthYear + "-01T00:00:00"), "MMMM yyyy");
    if (mode === "term" && termKey) {
      const term = allTerms.find((t) => t.key === termKey);
      return term ? `${term.termName} — ${term.yearName}` : "";
    }
    return "";
  }, [mode, date, monthYear, termKey, allTerms]);

  if (schoolLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  if (configLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  // School must be loaded before we can check setup or show the wizard
  if (!school) {
    return (
      <div className="flex items-center justify-center h-64 text-sm text-muted-foreground">
        School not found. Please complete your school registration first.
      </div>
    );
  }

  // First-time setup wizard — gates the normal attendance menu until complete
  if (!config?.setup_completed) {
    return (
      <AdminAttendanceSetupWizard
        school={school}
        config={config}
        onComplete={() => qc.invalidateQueries({ queryKey: ["attendance-config"] })}
      />
    );
  }

  const presentIds = new Set(records.map((r) => r.teacher_id));
  const absentTeachers = teachers.filter((t) => !presentIds.has(t.id));

  return (
    <div>
      <PageHeader
        title="Teacher Attendance"
        description="Daily geo-fenced clock-in records"
        actions={
          <Button asChild variant="outline" className="rounded-xl">
            <Link to="/admin/teacher-attendance-config">
              <Settings2 className="h-4 w-4 mr-2" />
              Set up
            </Link>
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
          {config.primary_latitude != null && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="h-4 w-4 text-primary" />
              <span>
                Primary: <strong className="text-foreground">{config.primary_radius_meters ?? 200}m</strong>{" "}
                @ {config.primary_latitude?.toFixed(5)}, {config.primary_longitude?.toFixed(5)}
              </span>
            </div>
          )}
          {config.secondary_latitude != null && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="h-4 w-4 text-primary" />
              <span>
                Secondary: <strong className="text-foreground">{config.secondary_radius_meters ?? 200}m</strong>{" "}
                @ {config.secondary_latitude?.toFixed(5)}, {config.secondary_longitude?.toFixed(5)}
              </span>
            </div>
          )}
          {!config.primary_latitude && !config.secondary_latitude && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="h-4 w-4 text-primary" />
              <span>No campus geo-fence configured yet</span>
            </div>
          )}
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="h-4 w-4 text-primary" />
            <span>
              Window: <strong className="text-foreground">
                {config.clock_in_start} – {config.clock_in_end}
              </strong>
              {config.late_after ? ` · Late after ${config.late_after}` : ""}
            </span>
          </div>
        </Card>
      ) : (
        <Card className="border shadow-sm p-4 mb-6 text-sm text-amber-700 bg-amber-50 border border-amber-200">
          Attendance not set up.{" "}
          <Link to="/admin/teacher-attendance-config" className="underline font-semibold">
            Set it up now →
          </Link>
        </Card>
      )}

      {/* Archive toolbar (mode toggle + period selector) */}
      <AttendanceArchiveToolbar
        mode={mode}
        setMode={setMode}
        date={date}
        setDate={setDate}
        monthYear={monthYear}
        setMonthYear={setMonthYear}
        termKey={termKey}
        setTermKey={setTermKey}
        allTerms={allTerms}
      />

      {/* ── Daily view (existing behavior preserved) ── */}
      {mode === "daily" && (
        <>
          <div className="flex flex-wrap gap-3 mb-6">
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
                    Array(4)
                      .fill(0)
                      .map((_, i) => (
                        <TableRow key={i}>
                          {Array(5)
                            .fill(0)
                            .map((_, j) => (
                              <TableCell key={j}>
                                <Skeleton className="h-4 w-24" />
                              </TableCell>
                            ))}
                        </TableRow>
                      ))
                  ) : records.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                        No clock-ins for this date
                      </TableCell>
                    </TableRow>
                  ) : (
                    records.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">
                          {r.teacher_id ? (
                            <Link
                              to={`/admin/teachers/${r.teacher_id}`}
                              className="text-primary hover:underline"
                            >
                              {r.teacher_name}
                            </Link>
                          ) : (
                            r.teacher_name
                          )}
                        </TableCell>
                        <TableCell>{r.clock_in_time || "—"}</TableCell>
                        <TableCell>
                          {r.clock_out_time || (
                            <span className="text-muted-foreground text-xs">Not yet</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <Badge className={`text-xs ${statusStyle[r.status]}`}>
                              {r.status === "on_time" ? "On Time" : "Late"}
                            </Badge>
                            {r.verification_method === "admin_approved" && (
                              <span className="text-[10px] text-primary font-medium">
                                Admin approved
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {r.clock_in_lat
                            ? `${r.clock_in_lat.toFixed(4)}, ${r.clock_in_lng.toFixed(4)}`
                            : "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {absentTeachers.length > 0 && (
            <div className="border border-border overflow-hidden">
              <div className="p-4 border-b border-border">
                <h3 className="font-semibold text-red-600">
                  Absent / Not Clocked In ({absentTeachers.length})
                </h3>
              </div>
              <div className="divide-y divide-border">
                {absentTeachers.map((t) => (
                  <Link
                    key={t.id}
                    to={`/admin/teachers/${t.id}`}
                    className="px-5 py-3 flex items-center gap-3 hover:bg-muted/40 transition-colors"
                  >
                    <div className="h-8 w-8 rounded-none bg-red-100 flex items-center justify-center text-sm font-semibold text-red-600">
                      {t.full_name?.charAt(0)}
                    </div>
                    <div>
                      <p className="text-sm font-medium hover:underline">{t.full_name}</p>
                      <p className="text-xs text-muted-foreground">{t.subject || t.email}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Month / Term archive view ── */}
      {mode !== "daily" && (
        <>
          {mode === "term" && allTerms.length === 0 ? (
            <Card className="p-8 border-border text-center">
              <p className="text-sm text-muted-foreground mb-2">
                No academic terms set up yet.
              </p>
              <Link
                to="/admin/academic-years"
                className="text-sm text-primary font-medium underline"
              >
                Set up academic years →
              </Link>
            </Card>
          ) : (
            <>
              {/* Analytics: summary, rankings, trend */}
              <AttendanceArchiveStats records={sortedRecords} periodLabel={periodLabel} dateRange={dateRange} calendarData={calendarData} />

              {/* Chronological records table (earliest first) */}
              <div className="border border-border overflow-hidden">
                <div className="p-4 border-b border-border">
                  <h3 className="font-semibold">
                    Records ({sortedRecords.length})
                    <span className="text-sm text-muted-foreground font-normal ml-2">
                      earliest first
                    </span>
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <Table className="min-w-[700px]" containerClassName="max-h-[65vh]">
                    <TableHeader>
                      <TableRow className="bg-muted sticky top-0 z-10">
                        <TableHead>Date</TableHead>
                        <TableHead>Teacher</TableHead>
                        <TableHead>Clock In</TableHead>
                        <TableHead>Clock Out</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Verification</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {isLoading ? (
                        Array(4)
                          .fill(0)
                          .map((_, i) => (
                            <TableRow key={i}>
                              {Array(6)
                                .fill(0)
                                .map((_, j) => (
                                  <TableCell key={j}>
                                    <Skeleton className="h-4 w-24" />
                                  </TableCell>
                                ))}
                            </TableRow>
                          ))
                      ) : sortedRecords.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                            No records for this period
                          </TableCell>
                        </TableRow>
                      ) : (
                        sortedRecords.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                              {r.date}
                            </TableCell>
                            <TableCell className="font-medium">
                              {r.teacher_id ? (
                                <Link
                                  to={`/admin/teachers/${r.teacher_id}`}
                                  className="text-primary hover:underline"
                                >
                                  {r.teacher_name}
                                </Link>
                              ) : (
                                r.teacher_name
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">{r.clock_in_time || "—"}</TableCell>
                            <TableCell className="whitespace-nowrap">
                              {r.clock_out_time || (
                                <span className="text-muted-foreground text-xs">Not yet</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge className={`text-xs ${statusStyle[r.status]}`}>
                                {r.status === "on_time" ? "On Time" : "Late"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <span
                                className={`text-xs ${
                                  r.verification_method === "admin_approved"
                                    ? "text-amber-600 font-medium"
                                    : "text-muted-foreground"
                                }`}
                              >
                                {r.verification_method === "admin_approved"
                                  ? "Admin approved"
                                  : "Face verified"}
                              </span>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}