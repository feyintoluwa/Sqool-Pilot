import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParentContext } from "@/hooks/useParentContext";
import { useNotifications } from "@/hooks/useNotifications";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Award, MessageSquare, Trophy } from "lucide-react";
import PageHeader from "@/components/shared/PageHeader";
import EmptyState from "@/components/shared/EmptyState";
import StudentReportCardButton from "@/components/grades/StudentReportCardButton";

const getScoreColor = (score) => score >= 70 ? "bg-emerald-50 text-emerald-700" : score >= 50 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700";
const getGradeColor = (grade) => grade === "A" ? "text-emerald-600" : grade === "B" ? "text-blue-600" : grade === "C" ? "text-amber-600" : "text-red-500";

export default function ParentGrades() {
  const { linkedStudents, schoolId, loading } = useParentContext();
  const [selectedChild, setSelectedChild] = useState(null);
  const [termFilter, setTermFilter] = useState("term_1");
  const { markRead } = useNotifications();

  useEffect(() => { markRead("grade"); }, []);

  const activeChildId = selectedChild || linkedStudents[0]?.id || null;

  const { data: grades = [] } = useQuery({
    queryKey: ["grade-entries-parent", termFilter, activeChildId],
    queryFn: () => base44.entities.GradeEntry.filter({ student_id: activeChildId, term: termFilter, school_id: schoolId }),
    enabled: !!activeChildId && !!schoolId,
  });

  const childGrades = grades.filter((g) => g.report_published);

  const subjectMap = {};
  childGrades.forEach((g) => { if (!subjectMap[g.subject]) subjectMap[g.subject] = g; });

  const avgTotal = childGrades.length > 0 ? Math.round(childGrades.reduce((s, g) => s + (g.total || 0), 0) / childGrades.length) : 0;
  const bestSubject = childGrades.length > 0 ? childGrades.reduce((best, g) => (g.total || 0) > (best.total || 0) ? g : best, childGrades[0]) : null;

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 border-4 border-muted border-t-primary rounded-full animate-spin" />
    </div>
  );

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
      <PageHeader
        title="Grades"
        description="Your child's academic performance"
        actions={
          childGrades.length > 0 && (
            <StudentReportCardButton
              studentId={activeChildId}
              classId={linkedStudents.find((s) => s.id === activeChildId)?.class_id}
              schoolId={schoolId}
              term={termFilter}
              label="Download Report Card"
            />
          )
        }
      />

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

      <div className="flex items-center gap-3 mb-6">
        <Select value={termFilter} onValueChange={setTermFilter}>
          <SelectTrigger className="w-full sm:w-36 h-10 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="term_1">Term 1</SelectItem>
            <SelectItem value="term_2">Term 2</SelectItem>
            <SelectItem value="term_3">Term 3</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {childGrades.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <Card className="border-0 shadow-sm p-4 text-center">
            <p className={`text-3xl font-bold ${getScoreColor(avgTotal).split(" ")[1]}`}>{avgTotal}</p>
            <p className="text-sm text-muted-foreground mt-1">Average Score</p>
          </Card>
          <Card className="border-0 shadow-sm p-4 text-center">
            <p className="text-3xl font-bold text-primary">{childGrades.length}</p>
            <p className="text-sm text-muted-foreground mt-1">Subjects</p>
          </Card>
          {bestSubject && (
            <Card className="border-0 shadow-sm p-4 text-center">
              <div className="flex items-center justify-center gap-1 mb-1"><Trophy className="h-4 w-4 text-amber-500" /></div>
              <p className="text-sm font-semibold">{bestSubject.subject}</p>
              <p className="text-xs text-muted-foreground">Best Subject — {bestSubject.total}pts</p>
            </Card>
          )}
        </div>
      )}

      {Object.keys(subjectMap).length === 0 ? (
        <EmptyState icon={Award} title="No published grades" description="Grades will appear here once the school publishes your child's report card" />
      ) : (
        <div className="space-y-4">
          {Object.entries(subjectMap).map(([subject, g]) => (
            <Card key={subject} className="border-0 shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold">{subject}</h3>
                <div className="flex items-center gap-2">
                  <span className={`text-2xl font-black ${getGradeColor(g.grade)}`}>{g.grade || "—"}</span>
                  <Badge className={getScoreColor(g.total || 0)}>{g.total ?? "—"} pts</Badge>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 mb-3">
                {[["CA1 /20", g.ca1], ["CA2 /20", g.ca2], ["Exam /60", g.exam]].map(([label, val]) => (
                  <div key={label} className="bg-muted/50 rounded-lg p-3 text-center">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-lg font-bold mt-0.5">{val ?? "—"}</p>
                  </div>
                ))}
              </div>
              <div className="w-full bg-muted rounded-full h-2 mb-3">
                <div className={`h-2 rounded-full transition-all ${(g.total || 0) >= 70 ? "bg-emerald-500" : (g.total || 0) >= 50 ? "bg-amber-500" : "bg-red-500"}`}
                  style={{ width: `${g.total || 0}%` }} />
              </div>
              {g.teacher_comment && (
                <div className="flex items-start gap-2 mt-3 p-3 rounded-lg bg-muted/50">
                  <MessageSquare className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-muted-foreground mb-0.5">Teacher's Comment</p>
                    <p className="text-sm">{g.teacher_comment}</p>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}