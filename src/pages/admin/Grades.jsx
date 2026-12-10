import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Lock, Unlock, Send, Settings, ChevronDown, ChevronUp, AlertTriangle, Search, Eye, EyeOff, ArrowDown, Pencil } from "@/lib/icons";
import AppLoader from "@/components/shared/AppLoader";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import DataTable from "@/components/shared/DataTable";
import PageHeader from "@/components/shared/PageHeader";
import StudentReportCardButton from "@/components/grades/StudentReportCardButton";
import AcademicSessionTermFilter from "@/components/grades/AcademicSessionTermFilter";
import StudentGradeEditor from "@/components/grades/StudentGradeEditor";
import { toast } from "sonner";

const DEFAULT_SCALE = [
  { grade: "A", min: 70, max: 100, remark: "Excellent" },
  { grade: "B", min: 60, max: 69, remark: "Very Good" },
  { grade: "C", min: 50, max: 59, remark: "Good" },
  { grade: "D", min: 40, max: 49, remark: "Pass" },
  { grade: "F", min: 0, max: 39, remark: "Fail" },
];

export default function AdminGrades() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription } = useSubscription(school?.id);
  const [academicYearId, setAcademicYearId] = useState("");
  const [termFilter, setTermFilter] = useState("term_1");
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [view, setView] = useState("grades"); // grades | config
  const [showConfig, setShowConfig] = useState(false);
  const [showPublishDialog, setShowPublishDialog] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [editStudent, setEditStudent] = useState(null);
  const qc = useQueryClient();

  const { data: grades = [], isLoading } = useQuery({
    queryKey: ["grade-entries", school?.id, termFilter, selectedClass, academicYearId],
    queryFn: () => {
      if (!school) return [];
      const filter = { school_id: school.id, term: termFilter };
      if (academicYearId) filter.academic_year_id = academicYearId;
      if (selectedClass !== "all") filter.class_id = selectedClass;
      return base44.entities.GradeEntry.filter(filter);
    },
    enabled: !!school,
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () => school ? base44.entities.Student.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: config = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () => school ? base44.entities.GradingConfig.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: feeRecords = [] } = useQuery({
    queryKey: ["fee-records", school?.id, termFilter],
    queryFn: () => school ? base44.entities.FeeRecord.filter({ school_id: school.id, term: termFilter }) : [],
    enabled: !!school,
  });

  const schoolConfig = config[0] || { ca1_weight: 20, ca2_weight: 20, exam_weight: 60, attendance_window_end: "10:00", attendance_threshold: 75, grade_scale: DEFAULT_SCALE };
  const [configForm, setConfigForm] = useState(null);

  const openConfig = () => { setConfigForm({ ...schoolConfig }); setShowConfig(true); };

  const saveConfigMutation = useMutation({
    mutationFn: async (data) => {
      if (config[0]?.id) {
        await base44.entities.GradingConfig.update(config[0].id, data);
      } else {
        await base44.entities.GradingConfig.create({ ...data, school_id: school.id });
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["grading-config"] }); setShowConfig(false); toast.success("Settings saved"); },
  });

  // Lock / unlock in one bulk server call — locking record-by-record failed partway on large classes.
  const lockMutation = useMutation({
    mutationFn: async ({ locked }) => {
      const filter = { school_id: school.id, term: termFilter, is_locked: !locked };
      if (academicYearId) filter.academic_year_id = academicYearId;
      if (selectedClass !== "all") filter.class_id = selectedClass;
      if (selectedSubject !== "all") filter.subject = selectedSubject;
      let updated = 0;
      let hasMore = true;
      while (hasMore) {
        const result = await base44.entities.GradeEntry.updateMany(filter, { $set: { is_locked: locked } });
        updated += result?.updated || 0;
        hasMore = !!result?.has_more;
      }
      return updated;
    },
    onSuccess: (count, { locked }) => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      if (count === 0) {
        toast.info(locked ? "These grades are already locked." : "These grades are already open for editing.");
        return;
      }
      toast.success(locked
        ? `${count} grade record${count === 1 ? "" : "s"} locked. Teachers can no longer edit them.`
        : `${count} grade record${count === 1 ? "" : "s"} unlocked. Teachers can edit them again.`);
    },
    onError: () => toast.error("Could not change the grade lock. Please try again."),
  });

  // Get set of student IDs who have at least one paid fee record for this term
  const paidStudentIds = new Set(
    feeRecords.filter((r) => r.status === "paid").map((r) => r.student_id)
  );

  const publishMutation = useMutation({
    mutationFn: async ({ paidOnly }) => {
      const gradesToPublish = paidOnly
        ? grades.filter((g) => paidStudentIds.has(g.student_id))
        : grades;

      await Promise.all(gradesToPublish.map((g) => base44.entities.GradeEntry.update(g.id, { report_published: true })));

      // Collect unique students to notify (backend resolves linked parents too)
      const notified = new Set();
      const toNotify = [];
      for (const g of gradesToPublish) {
        const student = students.find((s) => s.id === g.student_id);
        if (student && !notified.has(student.id)) {
          notified.add(student.id);
          toNotify.push({
            student_id: student.id,
            full_name: student.full_name,
            parent_email: student.parent_email,
            parent_name: student.parent_name,
          });
        }
      }

      if (toNotify.length > 0) {
        await base44.functions.invoke("notifyReportCardPublished", {
          school_id: school.id,
          term: termFilter,
          school_name: school?.name,
          students: toNotify,
        });
      }
      return gradesToPublish.length;
    },
    onSuccess: (count) => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      setShowPublishDialog(false);
      toast.success(`${count} report card(s) published and parents notified`);
    },
  });

  const uniqueSubjects = [...new Set(grades.map((g) => g.subject).filter(Boolean))].sort();
  const filtered = selectedSubject === "all" ? grades : grades.filter((g) => g.subject === selectedSubject);
  const getStudentName = (id) => students.find((s) => s.id === id)?.full_name || "Unknown";

  // Per-student publish toggle — fetches ALL grades for the student this term, ignoring any active class/subject filter
  const studentPublishMutation = useMutation({
    mutationFn: async ({ studentId, publish, lock }) => {
      const filter = { school_id: school.id, student_id: studentId, term: termFilter };
      if (academicYearId) filter.academic_year_id = academicYearId;
      const studentGrades = await base44.entities.GradeEntry.filter(filter);
      if (studentGrades.length === 0) {
        toast.error("No grades found for this student in the selected term");
        return { studentId, publish, skipped: true };
      }
      await Promise.all(studentGrades.map((g) => base44.entities.GradeEntry.update(g.id, lock ? { report_published: publish, is_locked: true } : { report_published: publish })));
      if (publish) {
        const student = students.find((s) => s.id === studentId);
        if (student) {
          await base44.functions.invoke("notifyReportCardPublished", {
            school_id: school.id,
            term: termFilter,
            school_name: school?.name,
            students: [{
              student_id: student.id,
              full_name: student.full_name,
              parent_email: student.parent_email,
              parent_name: student.parent_name,
            }],
          });
        }
      }
      return { studentId, publish };
    },
    onSuccess: ({ publish, skipped }) => {
      if (skipped) return;
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      toast.success(publish ? "Report card published for student" : "Report card unpublished for student");
    },
  });

  // Unique students from current filtered grades for per-student search
  const uniqueStudentIds = [...new Set(grades.map((g) => g.student_id))];
  const searchedStudents = studentSearch.trim().length > 0
    ? uniqueStudentIds.filter((id) => {
        const name = getStudentName(id).toLowerCase();
        return name.includes(studentSearch.toLowerCase());
      })
    : [];
  const getClassName = (id) => classes.find((c) => c.id === id)?.name || "—";
  const publishSectionRef = useRef(null);
  const rootRef = useRef(null);
  const [showFab, setShowFab] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let scroller = root.parentElement;
    while (scroller && scroller !== document.body) {
      const style = getComputedStyle(scroller);
      if (/(auto|scroll)/.test(style.overflowY)) break;
      scroller = scroller.parentElement;
    }
    if (!scroller || scroller === document.body) scroller = window;

    const onScroll = () => {
      const top = scroller === window ? window.scrollY : scroller.scrollTop;
      const section = publishSectionRef.current;
      const sectionVisible = section && section.getBoundingClientRect().top < window.innerHeight * 0.85;
      setShowFab(top > 250 && !sectionVisible);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  const getScoreColor = (score) => score >= 70 ? "bg-emerald-50 text-emerald-700" : score >= 50 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700";

  const columns = [
    { key: "student", label: "Student", render: (row) => <span className="font-medium">{getStudentName(row.student_id)}</span> },
    { key: "class", label: "Class", render: (row) => <Badge variant="secondary">{getClassName(row.class_id)}</Badge> },
    { key: "subject", label: "Subject", sortable: true },
    { key: "ca1", label: "CA1 /20", numeric: true, sortable: true, render: (row) => <span className="text-sm">{row.ca1 ?? "—"}</span> },
    { key: "ca2", label: "CA2 /20", numeric: true, sortable: true, render: (row) => <span className="text-sm">{row.ca2 ?? "—"}</span> },
    { key: "exam", label: "Exam /60", numeric: true, sortable: true, render: (row) => <span className="text-sm">{row.exam ?? "—"}</span> },
    { key: "total", label: "Total", numeric: true, sortable: true, align: "center", render: (row) => <Badge className={getScoreColor(row.total)}>{row.total ?? "—"}</Badge> },
    { key: "grade", label: "Grade", align: "center", sortable: true, render: (row) => <span className="font-bold">{row.grade || "—"}</span> },
    { key: "pos", label: "Pos.", numeric: true, sortable: true, sortAccessor: (row) => row.position, render: (row) => row.position ? `#${row.position}` : "—" },
    { key: "status", label: "", render: (row) => (
      <div className="flex gap-1">
        {row.is_locked && <Badge className="bg-red-50 text-red-600"><Lock className="h-3 w-3 mr-1" />Locked</Badge>}
        {row.report_published && <Badge className="bg-emerald-50 text-emerald-600">Published</Badge>}
        {!row.is_locked && !row.report_published && <Badge className="bg-amber-50 text-amber-700">Unlocked</Badge>}
      </div>
    )},
  ];

  if (schoolLoading) return <AppLoader />;

  return (
    <div ref={rootRef}>
      <PageHeader title="Grades & Assessments" description="Manage grades, locking, and report card publishing"
        actions={
          <Button variant="outline" onClick={openConfig} className="rounded-xl"><Settings className="h-4 w-4 mr-2" />Grading Config</Button>
        }
      />

      {/* Grading Config Panel */}
      {showConfig && configForm && (
        <Card className="border shadow-sm p-6 mb-6">
          <h3 className="font-semibold mb-4">Grading Settings</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
            {[["CA1 Max Marks", "ca1_weight"], ["CA2 Max Marks", "ca2_weight"], ["Exam Max Marks", "exam_weight"]].map(([label, field]) => (
              <div key={field}>
                <Label className="text-xs">{label}</Label>
                <Input type="number" min={0} max={100} value={configForm[field] || 0} onChange={(e) => setConfigForm((f) => ({ ...f, [field]: parseInt(e.target.value) || 0 }))} className="mt-1 h-9 rounded-xl" />
              </div>
            ))}
          </div>
          <div className="mb-6">
            <Label className="text-xs">Low Attendance Threshold (%)</Label>
            <Input type="number" min={0} max={100} value={configForm.attendance_threshold || 75} onChange={(e) => setConfigForm((f) => ({ ...f, attendance_threshold: parseInt(e.target.value) || 75 }))} className="mt-1 h-9 rounded-xl sm:max-w-xs" />
          </div>
          <div className="flex gap-2">
            <Button onClick={() => saveConfigMutation.mutate(configForm)} disabled={saveConfigMutation.isPending} className="rounded-xl">{saveConfigMutation.isPending ? "Saving..." : "Save Config"}</Button>
            <Button variant="outline" onClick={() => setShowConfig(false)} className="rounded-xl">Cancel</Button>
          </div>
        </Card>
      )}

      {/* Filters & Actions */}
      <div className="flex flex-col gap-3 mb-5">
        <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
          <AcademicSessionTermFilter
            schoolId={school?.id}
            academicYearId={academicYearId}
            onAcademicYearChange={setAcademicYearId}
            term={termFilter}
            onTermChange={setTermFilter}
          />
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Classes</SelectItem>
              {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={selectedSubject} onValueChange={setSelectedSubject}>
            <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Subjects</SelectItem>
              {uniqueSubjects.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => lockMutation.mutate({ locked: true })} disabled={lockMutation.isPending || grades.length === 0} className="rounded-xl flex-1 sm:flex-none">
            <Lock className="h-4 w-4 mr-2" />Lock
          </Button>
          <Button variant="outline" onClick={() => lockMutation.mutate({ locked: false })} disabled={lockMutation.isPending || grades.length === 0} className="rounded-xl flex-1 sm:flex-none">
            <Unlock className="h-4 w-4 mr-2" />Unlock
          </Button>
          <Button onClick={() => setShowPublishDialog(true)} disabled={grades.length === 0} className="rounded-xl flex-1 sm:flex-none">
            <Send className="h-4 w-4 mr-2" />Publish & Notify
          </Button>
        </div>
      </div>

      <DataTable columns={columns} data={filtered} isLoading={isLoading} paginate emptyMessage="No grades recorded for this term" />

      {/* Per-Student Publish / Unpublish */}
      <Card ref={publishSectionRef} className="border shadow-sm p-5 mt-6">
        <h3 className="font-semibold mb-1">Publish / Unpublish by Student</h3>
        <p className="text-sm text-muted-foreground mb-4">Search for a student to publish or unpublish their report card individually.</p>
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9 h-10 rounded-xl"
            placeholder="Search student name..."
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
          />
        </div>
        {studentSearch.trim().length > 0 && (
          searchedStudents.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No students found matching "{studentSearch}"</p>
          ) : (
            <div className="space-y-2">
              {searchedStudents.map((studentId) => {
                const studentGrades = grades.filter((g) => g.student_id === studentId);
                const isPublished = studentGrades.some((g) => g.report_published);
                const isPending = studentPublishMutation.isPending && studentPublishMutation.variables?.studentId === studentId;
                const student = students.find((s) => s.id === studentId);
                const cls = classes.find((c) => c.id === student?.class_id);
                return (
                  <div key={studentId} className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/30">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">
                        {getStudentName(studentId).charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{getStudentName(studentId)}</p>
                        <p className="text-xs text-muted-foreground">{cls?.name || "—"} · {studentGrades.length} subject(s)</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                      <Badge className={isPublished ? "bg-emerald-50 text-emerald-700" : "bg-muted text-muted-foreground"}>
                        {isPublished ? "Published" : "Unpublished"}
                      </Badge>
                      <StudentReportCardButton
                        studentId={studentId}
                        classId={student?.class_id}
                        schoolId={school?.id}
                        term={termFilter}
                        label="Preview"
                        subscription={subscription}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-lg"
                        onClick={() => setEditStudent(student || { id: studentId, full_name: getStudentName(studentId) })}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1.5" />Edit grades
                      </Button>
                      <Button
                        size="sm"
                        variant={isPublished ? "outline" : "default"}
                        className="rounded-lg"
                        disabled={isPending}
                        onClick={() => studentPublishMutation.mutate({ studentId, publish: !isPublished })}
                      >
                        {isPending ? (
                          <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        ) : isPublished ? (
                          <><EyeOff className="h-3.5 w-3.5 mr-1.5" />Unpublish</>
                        ) : (
                          <><Eye className="h-3.5 w-3.5 mr-1.5" />Publish</>
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </Card>

      {/* Floating scroll-to-publish button — appears on scroll, hides near the section */}
      <button
        onClick={() => publishSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 transition-all duration-300 text-sm font-medium ${showFab ? "opacity-100 translate-y-0 pointer-events-auto" : "opacity-0 translate-y-4 pointer-events-none"}`}
        title="Jump to Publish / Unpublish"
      >
        <ArrowDown className="h-4 w-4" />
        Publish Students
      </button>

      {/* Publish Dialog */}
      <Dialog open={showPublishDialog} onOpenChange={setShowPublishDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Send className="h-5 w-5" />Publish Report Cards</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">Choose which students' report cards to publish for <strong>{termFilter.replace("_", " ").replace(/\b\w/g, c => c.toUpperCase())}</strong>:</p>
            <div className="space-y-3">
              <button
                onClick={() => publishMutation.mutate({ paidOnly: true })}
                disabled={publishMutation.isPending}
                className="w-full flex items-start gap-3 p-4 rounded-xl border-2 border-emerald-200 bg-emerald-50 hover:bg-emerald-100 transition-colors text-left"
              >
                <div className="h-5 w-5 rounded-full bg-emerald-500 flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-white text-xs font-bold">✓</span>
                </div>
                <div>
                  <p className="font-semibold text-emerald-800">Paid Students Only</p>
                  <p className="text-xs text-emerald-700 mt-0.5">Only publish for students who have at least one fee marked as <strong>Paid</strong> this term ({paidStudentIds.size} students)</p>
                </div>
              </button>
              <button
                onClick={() => publishMutation.mutate({ paidOnly: false })}
                disabled={publishMutation.isPending}
                className="w-full flex items-start gap-3 p-4 rounded-xl border-2 border-border bg-card hover:bg-muted transition-colors text-left"
              >
                <div className="h-5 w-5 rounded-full bg-muted-foreground flex items-center justify-center shrink-0 mt-0.5">
                  <span className="text-white text-xs font-bold">★</span>
                </div>
                <div>
                  <p className="font-semibold">All Students</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Publish report cards for all students regardless of fee payment status ({grades.length} grade entries)</p>
                </div>
              </button>
            </div>
            {publishMutation.isPending && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <AppLoader className="h-auto" />
                Publishing and notifying parents...
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPublishDialog(false)} disabled={publishMutation.isPending} className="rounded-xl">Cancel</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Correct grades for one student — unlock, edit, then republish */}
      <StudentGradeEditor
        open={!!editStudent}
        onClose={() => setEditStudent(null)}
        student={editStudent}
        school={school}
        term={termFilter}
        academicYearId={academicYearId}
        gradeScale={schoolConfig.grade_scale}
        subscription={subscription}
        onChanged={() => qc.invalidateQueries({ queryKey: ["grade-entries"] })}
        onRepublish={() => studentPublishMutation.mutateAsync({ studentId: editStudent.id, publish: true, lock: true })}
      />
    </div>
  );
}