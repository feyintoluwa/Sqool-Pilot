import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import { useNotifications } from "@/hooks/useNotifications";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Award, MessageSquare, Trophy } from "@/lib/icons";
import AppLoader from "@/components/shared/AppLoader";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import StudentReportCardButton from "@/components/grades/StudentReportCardButton";
import AcademicSessionTermFilter from "@/components/grades/AcademicSessionTermFilter";
import { useSubscription } from "@/hooks/useSubscription";
import { resolveStudentEnrolledSubjects, normalizeSubjectKey } from "@/lib/subjectEnrollment";

const getScoreColor = (score) => score >= 70 ? "bg-success/10 text-success" : score >= 50 ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive";
const getGradeColor = (grade) => grade === "A" ? "text-success" : grade === "B" ? "text-primary" : grade === "C" ? "text-warning" : "text-destructive";

export default function ParentGrades() {
  const { linkedStudents, schoolId, loading } = useParentContext();
  const { subscription, userRole } = useSubscription(schoolId);
  const [selectedChild, setSelectedChild] = useState(null);
  const [academicYearId, setAcademicYearId] = useState("");
  const [termFilter, setTermFilter] = useState("term_1");
  const { markRead } = useNotifications();

  useEffect(() => { markRead("grade"); }, []);

  const activeChildId = selectedChild || linkedStudents[0]?.id || null;
  const activeChildObj = linkedStudents.find((s) => s.id === activeChildId) || null;

  const { data: classes = [] } = useQuery({
    queryKey: ["parent-classes", schoolId],
    queryFn: () =>
      base44.entities.Class.filter({ school_id: schoolId }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!schoolId,
  });

  const { data: classSubjects = [] } = useQuery({
    queryKey: ["parent-class-subjects", schoolId, activeChildObj?.class_id],
    queryFn: () =>
      base44.entities.Subject.filter({
        school_id: schoolId,
        class_id: activeChildObj.class_id,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(schoolId && activeChildObj?.class_id),
  });

  const { data: childEnrollments = [] } = useQuery({
    queryKey: ["parent-subject-enrollments", schoolId, activeChildId, academicYearId, termFilter],
    queryFn: () =>
      base44.entities.StudentSubjectEnrollment.filter({
        school_id: schoolId,
        student_id: activeChildId,
        academic_year_id: academicYearId || "default",
        term: termFilter,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: Boolean(schoolId && activeChildId),
  });

  const { data: grades = [] } = useQuery({
    queryKey: ["grade-entries-parent", termFilter, activeChildId, academicYearId],
    queryFn: () =>
      base44.entities.GradeEntry.filter({
        student_id: activeChildId,
        term: termFilter,
        school_id: schoolId,
        academic_year_id: academicYearId,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: !!activeChildId && !!schoolId && !!academicYearId,
  });

  const { data: termComments } = useQuery({
    queryKey: ["student-term-comment-parent", activeChildId, termFilter, academicYearId],
    queryFn: () =>
      base44.entities.StudentTermComment.filter({
        student_id: activeChildId,
        term: termFilter,
        school_id: schoolId,
        academic_year_id: academicYearId,
      }).then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: !!activeChildId && !!schoolId && !!academicYearId,
  });
  const overallComment = (termComments?.[0]?.comment || "").trim();

  const activeChildClass = classes.find((c) => c.id === activeChildObj?.class_id) || null;
  const resolvedChildEnrollment = resolveStudentEnrolledSubjects({
    student: activeChildObj,
    cls: activeChildClass,
    classSubjects,
    enrollments: childEnrollments,
    academicYearId: academicYearId || "default",
    term: termFilter,
    freezeToExplicitSnapshot: true,
  });

  const allowedChildSubjectSet =
    resolvedChildEnrollment.subjects.length > 0
      ? new Set(resolvedChildEnrollment.subjects.map((s) => s.subject_key))
      : null;

  const childGrades = grades.filter(
    (g) =>
      g.report_published &&
      (!allowedChildSubjectSet || allowedChildSubjectSet.has(normalizeSubjectKey(g.subject)))
  );

  const subjectMap = {};
  childGrades.forEach((g) => { if (!subjectMap[g.subject]) subjectMap[g.subject] = g; });

  const avgTotal = childGrades.length > 0 ? Math.round(childGrades.reduce((s, g) => s + (g.total || 0), 0) / childGrades.length) : 0;
  const bestSubject = childGrades.length > 0 ? childGrades.reduce((best, g) => (g.total || 0) > (best.total || 0) ? g : best, childGrades[0]) : null;

  if (loading) return <AppLoader />;

  if (linkedStudents.length === 0) {
    return (
      <div>
        <PageHeader title="Grades" />
        <EmptyState icon={Award} title="No children linked" description="Ask the school admin to link your account." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Grades" description="Your child's academic performance" />

      {linkedStudents.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-5">
          {linkedStudents.map((c) => (
            <button key={c.id} onClick={() => setSelectedChild(c.id)}
              className={`px-3 sm:px-4 py-2 rounded-xl text-sm font-medium transition-colors ${activeChildId === c.id ? "bg-primary text-primary-foreground" : "bg-card border border-border hover:bg-muted"}`}>
              {c.full_name}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <AcademicSessionTermFilter
          schoolId={schoolId}
          academicYearId={academicYearId}
          onAcademicYearChange={setAcademicYearId}
          term={termFilter}
          onTermChange={setTermFilter}
        />
        {childGrades.length > 0 && (
          <StudentReportCardButton
            studentId={activeChildId}
            classId={linkedStudents.find((s) => s.id === activeChildId)?.class_id}
            schoolId={schoolId}
            term={termFilter}
            label="Download report card"
            subscription={subscription}
            userRole={userRole || "parent"}
          />
        )}
      </div>

      {childGrades.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <Card className="border shadow-sm p-4 text-center">
            <p className={`text-3xl font-bold font-mono ${getScoreColor(avgTotal).split(" ")[1]}`}>{avgTotal}</p>
            <p className="text-sm text-muted-foreground mt-1">Average score</p>
          </Card>
          <Card className="border shadow-sm p-4 text-center">
            <p className="text-3xl font-bold text-primary font-mono">{childGrades.length}</p>
            <p className="text-sm text-muted-foreground mt-1">Subjects</p>
          </Card>
          {bestSubject && (
            <Card className="border shadow-sm p-4 text-center">
              <div className="flex items-center justify-center gap-1 mb-1"><Trophy className="h-4 w-4 text-warning" /></div>
              <p className="text-sm font-semibold">{bestSubject.subject}</p>
              <p className="text-xs text-muted-foreground">Best subject — {bestSubject.total}pts</p>
            </Card>
          )}
        </div>
      )}

      {Object.keys(subjectMap).length === 0 ? (
        <EmptyState icon={Award} title="No published grades" description="Grades will appear here once the school publishes your child's report card" />
      ) : (
        <div className="space-y-4">
          {Object.entries(subjectMap).map(([subject, g]) => (
            <Card key={subject} className="border shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold">{subject}</h3>
                <div className="flex items-center gap-2">
                  <span className={`text-2xl font-black ${getGradeColor(g.grade)}`}>{g.grade || "—"}</span>
                  <Badge className={`font-mono ${getScoreColor(g.total || 0)}`}>{g.total ?? "—"} pts</Badge>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 mb-3">
                {[["CA1 /20", g.ca1], ["CA2 /20", g.ca2], ["Exam /60", g.exam]].map(([label, val]) => (
                  <div key={label} className="bg-muted/50 rounded-lg p-3 text-center">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-lg font-bold mt-0.5 font-mono">{val ?? "—"}</p>
                  </div>
                ))}
              </div>
              <div className="w-full bg-muted rounded-full h-2 mb-3">
                <div className={`h-2 rounded-full transition-all ${(g.total || 0) >= 70 ? "bg-success" : (g.total || 0) >= 50 ? "bg-warning" : "bg-destructive"}`}
                  style={{ width: `${g.total || 0}%` }} />
              </div>
            </Card>
          ))}
          {overallComment && (
            <Card className="border shadow-sm p-5">
              <div className="flex items-start gap-2">
                <MessageSquare className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-muted-foreground mb-0.5">Teacher's comment</p>
                  <p className="text-sm whitespace-pre-line">{overallComment}</p>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}