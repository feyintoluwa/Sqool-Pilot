import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Save, Lock, MessageSquare } from "@/lib/icons";
import AppLoader from "@/components/shared/AppLoader";
import PageHeader from "@/components/shared/PageHeader";
import NoClassAssigned from "@/components/teacher/NoClassAssigned";
import AcademicSessionTermFilter from "@/components/grades/AcademicSessionTermFilter";
import { toast } from "sonner";

function computeTotal(entry, config) {
  const total = (entry.ca1 || 0) + (entry.ca2 || 0) + (entry.exam || 0);
  return Math.round(total * 10) / 10;
}

function getGrade(total, scale) {
  if (!scale) return "—";
  const found = scale.find((s) => total >= s.min && total <= s.max);
  return found?.grade || "—";
}

export default function TeacherGrades() {
  const { school, teacher, loading } = useSchoolContext();
  const [academicYearId, setAcademicYearId] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [subject, setSubject] = useState("");
  const [term, setTerm] = useState("term_1");
  const [entries, setEntries] = useState({});
  const [openComment, setOpenComment] = useState(null);
  const [saved, setSaved] = useState(false);
  const qc = useQueryClient();

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () => school ? base44.entities.Class.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  // Only load students in classes assigned to this teacher — prevents school-wide data exposure
  const myClassIds = teacher ? classes.filter((c) => c.teacher_id === teacher.id || (c.teacher_ids || []).includes(teacher.id)).map((c) => c.id) : [];

  const { data: students = [] } = useQuery({
    queryKey: ["students", "teacher-classes", myClassIds.join(",")],
    queryFn: () => myClassIds.length > 0 ? base44.entities.Student.filter({ class_id: { $in: myClassIds } }) : [],
    enabled: myClassIds.length > 0,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects", school?.id, selectedClass],
    queryFn: () => school && selectedClass ? base44.entities.Subject.filter({ school_id: school.id, class_id: selectedClass }) : [],
    enabled: !!school && !!selectedClass,
  });

  const { data: config = [] } = useQuery({
    queryKey: ["grading-config", school?.id],
    queryFn: () => school ? base44.entities.GradingConfig.filter({ school_id: school.id }) : [],
    enabled: !!school,
  });

  const { data: existingGrades = [] } = useQuery({
    queryKey: ["grade-entries", selectedClass, subject, term, academicYearId],
    queryFn: () => (selectedClass && subject && academicYearId) ? base44.entities.GradeEntry.filter({ class_id: selectedClass, subject, term, academic_year_id: academicYearId }) : [],
    enabled: !!(selectedClass && subject && academicYearId),
    // Always read the current lock state, so an admin's lock/unlock reaches the teacher right away
    staleTime: 0,
    refetchOnMount: "always",
  });

  const schoolConfig = config[0] || {};
  const myClasses = teacher ? classes.filter((c) => c.teacher_id === teacher.id || (c.teacher_ids || []).includes(teacher.id)) : [];
  const classStudents = students.filter((s) => s.class_id === selectedClass && s.status === "active");

  useEffect(() => {
    const map = {};
    classStudents.forEach((s) => {
      const existing = existingGrades.find((g) => g.student_id === s.id);
      map[s.id] = {
        ca1: existing?.ca1 ?? "",
        ca2: existing?.ca2 ?? "",
        exam: existing?.exam ?? "",
        teacher_comment: existing?.teacher_comment ?? "",
        is_locked: existing?.is_locked || false,
      };
    });
    setEntries(map);
  }, [existingGrades, selectedClass, students]);

  const isLocked = (studentId) => entries[studentId]?.is_locked;

  const updateField = (studentId, field, value) => {
    if (value === "") {
      setEntries((prev) => ({ ...prev, [studentId]: { ...prev[studentId], [field]: "" } }));
      return;
    }
    const num = parseFloat(value);
    if (isNaN(num)) return;
    const maxVal = field === "exam" ? 60 : 20;
    if (num > maxVal) return;
    setEntries((prev) => ({ ...prev, [studentId]: { ...prev[studentId], [field]: value } }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      for (const record of existingGrades) {
        if (!record.is_locked) await base44.entities.GradeEntry.delete(record.id);
      }
      const records = classStudents
        .filter((s) => !isLocked(s.id))
        .map((s) => {
          const e = entries[s.id] || {};
          const numEntry = { ca1: parseFloat(e.ca1) || 0, ca2: parseFloat(e.ca2) || 0, exam: parseFloat(e.exam) || 0 };
          const total = computeTotal(numEntry, schoolConfig);
          return {
            student_id: s.id,
            class_id: selectedClass,
            school_id: school.id,
            subject, term,
            academic_year_id: academicYearId,
            teacher_id: teacher?.id,
            ...numEntry,
            total,
            grade: getGrade(total, schoolConfig.grade_scale),
            teacher_comment: e.teacher_comment || "",
          };
        });

      // compute positions
      const sorted = [...records].sort((a, b) => b.total - a.total);
      sorted.forEach((r, i) => { r.position = i + 1; });

      if (records.length > 0) {
        const created = await base44.entities.GradeEntry.bulkCreate(records);
        // Auto-lock all newly created grade entries
        const ids = Array.isArray(created) ? created.map((r) => r.id) : [];
        if (ids.length > 0) {
          await Promise.all(ids.map((id) => base44.entities.GradeEntry.update(id, { is_locked: true })));
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["grade-entries"] });
      setSaved(true);
      toast.success("Grades saved, locked & positions calculated");
      setTimeout(() => setSaved(false), 3000);
    },
  });

  if (loading) return <AppLoader />;

  if (teacher && myClasses.length === 0) {
    return <NoClassAssigned title="Grades" description="Enter assessment scores for your students" />;
  }

  const weights = {
    ca1: schoolConfig.ca1_weight || 20,
    ca2: schoolConfig.ca2_weight || 20,
    exam: schoolConfig.exam_weight || 60,
  };

  return (
    <div>
      <PageHeader title="Grades" description="Enter assessment scores for your students" />

      <div className="flex flex-col sm:flex-row gap-3 mb-5 flex-wrap">
        <Select value={selectedClass} onValueChange={(v) => { setSelectedClass(v); setSubject(""); }}>
          <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue placeholder="Select class" /></SelectTrigger>
          <SelectContent>{myClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={subject} onValueChange={setSubject} disabled={!selectedClass}>
          <SelectTrigger className="w-full sm:w-48 h-10 rounded-xl"><SelectValue placeholder="Select subject" /></SelectTrigger>
          <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent>
        </Select>
        <AcademicSessionTermFilter
          schoolId={school?.id}
          academicYearId={academicYearId}
          onAcademicYearChange={setAcademicYearId}
          term={term}
          onTermChange={setTerm}
        />
      </div>

      {/* Component weights info */}
       {selectedClass && subject && (
         <div className="flex gap-2 mb-4 flex-wrap">
           {[["CA1", 20], ["CA2", 20], ["Exam", 60]].map(([label, w]) => (
             <Badge key={label} variant="secondary" className="text-xs">{label}: {w} marks</Badge>
           ))}
         </div>
       )}

      {selectedClass && subject && classStudents.length > 0 ? (
        <Card className="border shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              {/* Header */}
              <div className="grid grid-cols-[1fr_72px_72px_72px_64px_56px_36px] gap-1.5 px-4 py-3 bg-muted/50 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                <span>Student</span>
                <span className="text-center">CA1<br/><span className="font-normal normal-case">/20</span></span>
                <span className="text-center">CA2<br/><span className="font-normal normal-case">/20</span></span>
                <span className="text-center">Exam<br/><span className="font-normal normal-case">/60</span></span>
                <span className="text-center">Total</span>
                <span className="text-center">Grade</span>
                <span />
              </div>
              <div className="divide-y divide-border">
                {classStudents.map((s) => {
                  const e = entries[s.id] || {};
                  const numEntry = { ca1: parseFloat(e.ca1) || 0, ca2: parseFloat(e.ca2) || 0, midterm: parseFloat(e.midterm) || 0, exam: parseFloat(e.exam) || 0 };
                  const total = computeTotal(numEntry, schoolConfig);
                  const grade = getGrade(total, schoolConfig.grade_scale);
                  const locked = isLocked(s.id);
                  return (
                    <div key={s.id}>
                      <div className="grid grid-cols-[1fr_72px_72px_72px_64px_56px_36px] gap-1.5 px-4 py-3 items-center">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">{s.full_name?.charAt(0)}</div>
                          <span className="font-medium text-sm truncate">{s.full_name}</span>
                          {locked && <Lock className="h-3 w-3 text-muted-foreground shrink-0" />}
                        </div>
                        {["ca1", "ca2", "exam"].map((field) => {
                          const maxVal = field === "exam" ? 60 : 20;
                          return <Input key={field} type="number" min={0} max={maxVal} value={e[field] ?? ""} onChange={(ev) => updateField(s.id, field, ev.target.value)} placeholder="—" className="h-8 rounded-lg text-center px-1 text-sm" disabled={locked} />;
                        })}
                        <div className="text-center">
                          <span className={`text-sm font-bold font-mono ${total >= 70 ? "text-success" : total >= 50 ? "text-warning" : "text-destructive"}`}>{(e.ca1 || e.ca2 || e.exam) ? total : "—"}</span>
                        </div>
                        <div className="text-center">
                          <Badge className={total >= 70 ? "bg-success/10 text-success" : total >= 50 ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive"}>
                            {(e.ca1 || e.ca2 || e.exam) ? grade : "—"}
                          </Badge>
                        </div>
                        <button onClick={() => setOpenComment(openComment === s.id ? null : s.id)} className="text-muted-foreground hover:text-primary">
                          <MessageSquare className={`h-4 w-4 ${e.teacher_comment ? "text-primary" : ""}`} />
                        </button>
                      </div>
                      {openComment === s.id && (
                        <div className="px-4 pb-3">
                          <Textarea value={e.teacher_comment || ""} onChange={(ev) => updateField(s.id, "teacher_comment", ev.target.value)} placeholder="Teacher comment for report card..." className="rounded-xl resize-none text-sm" rows={2} disabled={locked} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="p-4 bg-muted/30 flex justify-end gap-2">
            {saved && (
              <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-success/10 text-success text-sm font-medium">
                <span>✓ Saved</span>
              </div>
            )}
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="rounded-xl w-full sm:w-auto">
              <Save className="h-4 w-4 mr-2" />{saveMutation.isPending ? "Saving..." : saved ? "Save changes" : "Save grades"}
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="border shadow-sm p-12 text-center text-muted-foreground">
          {!selectedClass ? "Select a class" : !subject ? "Select a subject" : "No active students in this class"}
        </Card>
      )}
    </div>
  );
}